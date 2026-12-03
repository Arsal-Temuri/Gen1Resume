from __future__ import annotations

import os
import re
from typing import Any
import numpy as np
from sentence_transformers import SentenceTransformer

EMBEDDING_MODEL_NAME = os.getenv("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2")

_embedder: SentenceTransformer | None = None


def get_embedder() -> SentenceTransformer:
    global _embedder
    if _embedder is None:
        _embedder = SentenceTransformer(EMBEDDING_MODEL_NAME, device="cpu")
    return _embedder


def _tokenize_keywords(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9\+\#\.]{2,}", text.lower()))


def _cosine_sim_matrix(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    a_norm = a / np.clip(np.linalg.norm(a, axis=1, keepdims=True), 1e-9, None)
    b_norm = b / np.clip(np.linalg.norm(b, axis=1, keepdims=True), 1e-9, None)
    return a_norm @ b_norm.T


def extract_approved_fact_records(approved_profile: dict[str, Any]) -> list[dict[str, str]]:
    """Flatten approvedFactIndex into ordered records for embedding & RAG."""
    fact_index = approved_profile.get("approvedFactIndex") or {}
    records: list[dict[str, str]] = []
    for fact_id, item in fact_index.items():
        if not isinstance(item, dict):
            continue
        text = str(item.get("content") or item.get("text") or "").strip()
        if not text:
            continue
        records.append(
            {
                "factId": str(item.get("fact_id") or fact_id),
                "factType": str(item.get("section") or item.get("factType") or "").upper(),
                "parentId": str(item.get("parent_id") or item.get("parentId") or ""),
                "text": text,
            }
        )
    return records


def semantic_match_requirements(
    raw_requirements: list[dict[str, Any]],
    approved_profile: dict[str, Any],
) -> dict[str, list[dict[str, Any]]]:
    """
    Match extracted JD requirements against approved profile facts using
    SentenceTransformer cosine similarity + lexical token overlap.
    """
    records = extract_approved_fact_records(approved_profile)
    matched: list[dict[str, Any]] = []
    partially_matched: list[dict[str, Any]] = []
    missing: list[dict[str, Any]] = []

    if not raw_requirements:
        return {"matched": matched, "partially_matched": partially_matched, "missing": missing}

    if not records:
        for req in raw_requirements:
            missing.append(
                {
                    "name": str(req.get("name") or "").strip(),
                    "category": req.get("category", "required_technical_skills"),
                    "importance": req.get("importance", "required"),
                    "status": "missing",
                    "supporting_fact_ids": [],
                    "rationale": "No approved facts available in Master Profile.",
                }
            )
        return {"matched": matched, "partially_matched": partially_matched, "missing": missing}

    embedder = get_embedder()
    req_texts = [str(r.get("name") or "").strip() for r in raw_requirements]
    fact_texts = [f["text"] for f in records]

    req_vecs = embedder.encode(req_texts, convert_to_numpy=True, show_progress_bar=False)
    fact_vecs = embedder.encode(fact_texts, convert_to_numpy=True, show_progress_bar=False)
    sim_matrix = _cosine_sim_matrix(req_vecs, fact_vecs)

    fact_tokens = [_tokenize_keywords(ft) for ft in fact_texts]

    for idx, req in enumerate(raw_requirements):
        req_name = req_texts[idx]
        if not req_name:
            continue
        req_toks = _tokenize_keywords(req_name)
        sims = sim_matrix[idx]

        # Combine semantic cosine similarity with exact keyword overlap bonus
        combined_scores: list[tuple[float, float, int]] = []
        for f_idx, sem_score in enumerate(sims):
            overlap = 0.0
            if req_toks:
                shared = req_toks & fact_tokens[f_idx]
                overlap = len(shared) / max(len(req_toks), 1)
            blended = float(sem_score) * 0.78 + overlap * 0.22
            combined_scores.append((blended, float(sem_score), f_idx))

        combined_scores.sort(key=lambda x: x[0], reverse=True)
        best_blended, best_sem, _ = combined_scores[0]

        if best_blended >= 0.56:
            status = "matched"
        elif best_blended >= 0.36:
            status = "partially_matched"
        else:
            status = "missing"

        supporting_ids: list[str] = []
        if status != "missing":
            threshold = 0.34 if status == "matched" else 0.28
            for blended, _, f_idx in combined_scores[:3]:
                if blended >= threshold:
                    supporting_ids.append(records[f_idx]["factId"])
            if not supporting_ids:
                supporting_ids = [records[combined_scores[0][2]]["factId"]]

        entry = {
            "name": req_name,
            "category": req.get("category", "required_technical_skills"),
            "importance": req.get("importance", "required"),
            "status": status,
            "supporting_fact_ids": supporting_ids,
            "rationale": (
                f"Semantic similarity {best_sem:.2f} (blended {best_blended:.2f})"
                + (f" via {', '.join(supporting_ids)}" if supporting_ids else " — no matching approved fact.")
            ),
        }

        if status == "matched":
            matched.append(entry)
        elif status == "partially_matched":
            partially_matched.append(entry)
        else:
            missing.append(entry)

    return {"matched": matched, "partially_matched": partially_matched, "missing": missing}


def retrieve_relevant_facts_rag(
    job_description: str,
    focus_directive: str,
    approved_profile: dict[str, Any],
    top_k_per_section: int = 12,
) -> dict[str, Any]:
    """
    RAG retrieval step: rank approved facts against (JD + focusDirective) and return
    a pruned, high-relevance view of the approved profile for grounded LLM generation.
    """
    records = extract_approved_fact_records(approved_profile)
    if len(records) <= top_k_per_section * 2:
        return approved_profile

    embedder = get_embedder()
    query = job_description.strip()
    if focus_directive.strip():
        query = f"{focus_directive.strip()}\n{focus_directive.strip()}\n{query}"

    q_vec = embedder.encode([query], convert_to_numpy=True, show_progress_bar=False)
    f_vecs = embedder.encode([r["text"] for r in records], convert_to_numpy=True, show_progress_bar=False)
    sims = _cosine_sim_matrix(q_vec, f_vecs)[0]

    score_by_id = {records[i]["factId"]: float(sims[i]) for i in range(len(records))}

    # Always keep education and top-scored skills/experience/projects
    selected_ids: set[str] = set()
    by_type: dict[str, list[tuple[float, str]]] = {}
    for rec in records:
        ftype = rec["factType"]
        fid = rec["factId"]
        if ftype == "EDUCATION":
            selected_ids.add(fid)
        else:
            by_type.setdefault(ftype, []).append((score_by_id.get(fid, 0.0), fid))

    for ftype, items in by_type.items():
        items.sort(key=lambda x: x[0], reverse=True)
        limit = 20 if ftype in ("SKILL", "SKILLS") else top_k_per_section
        for _, fid in items[:limit]:
            selected_ids.add(fid)

    filtered_index = {
        fid: val
        for fid, val in (approved_profile.get("approvedFactIndex") or {}).items()
        if fid in selected_ids
    }

    pruned = dict(approved_profile)
    pruned["approvedFactIndex"] = filtered_index
    return pruned
