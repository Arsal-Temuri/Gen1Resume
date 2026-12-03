from __future__ import annotations

import os
import re
from typing import Any
from sentence_transformers import CrossEncoder

NLI_MODEL_NAME = os.getenv("NLI_MODEL", "cross-encoder/nli-deberta-v3-xsmall")

_nli_model: CrossEncoder | None = None


def get_nli_model() -> CrossEncoder:
    global _nli_model
    if _nli_model is None:
        _nli_model = CrossEncoder(NLI_MODEL_NAME, device="cpu")
    return _nli_model


def _normalize_num_token(token: str) -> str:
    return token.lower().replace(",", "").strip()


def extract_numeric_tokens(text: str) -> list[str]:
    """Extract percentages, counts, multipliers, currency amounts, and years."""
    raw = re.findall(r"(?:[$€£]?\d[\d,]*(?:\.\d+)?%?[kmbxKMBX]?)", text)
    tokens: list[str] = []
    for tok in raw:
        norm = _normalize_num_token(tok)
        if norm and norm not in tokens:
            tokens.append(norm)
    return tokens


def _get_fact_text(fact_entry: dict[str, Any]) -> str:
    return str(fact_entry.get("content") or fact_entry.get("text") or "").strip()


def check_deterministic_rules(
    claim_text: str,
    source_fact_ids: list[str],
    approved_fact_index: dict[str, dict[str, Any]],
) -> tuple[bool, list[str], str]:
    """
    Rule-based verification:
    1. All cited source_fact_ids must exist in approvedFactIndex.
    2. Every numeric metric/year in the generated claim must be grounded in the cited facts.
    """
    valid_ids = [fid for fid in source_fact_ids if fid in approved_fact_index]
    if not valid_ids:
        return False, [], "No valid approved source_fact_ids cited."

    source_texts = [_get_fact_text(approved_fact_index[fid]) for fid in valid_ids]
    combined_source = " ".join(source_texts)

    claim_nums = extract_numeric_tokens(claim_text)
    source_nums = set(extract_numeric_tokens(combined_source))
    # Also allow matching bare digits if e.g. "30%" vs "30"
    source_bare = {re.sub(r"[^0-9.]", "", s) for s in source_nums if re.sub(r"[^0-9.]", "", s)}

    unverified_nums: list[str] = []
    for num in claim_nums:
        bare = re.sub(r"[^0-9.]", "", num)
        if num not in source_nums and (not bare or bare not in source_bare):
            unverified_nums.append(num)

    if unverified_nums:
        return (
            False,
            valid_ids,
            f"Rule check failed: unverified numeric/metric value(s) {', '.join(unverified_nums)} not found in cited facts.",
        )

    return True, valid_ids, ""


def _softmax(logits: Any) -> list[float]:
    import math

    vals = [float(x) for x in logits]
    m = max(vals)
    exps = [math.exp(v - m) for v in vals]
    s = sum(exps)
    return [e / s for e in exps]


def _nli_label_probs(model: CrossEncoder, premise: str, hypothesis: str) -> dict[str, float]:
    scores = model.predict([(premise, hypothesis)], apply_softmax=False)
    logits = scores[0]
    probs = _softmax(logits)

    id2label = getattr(getattr(model, "model", None), "config", None)
    label_map = getattr(id2label, "id2label", None) or {0: "contradiction", 1: "entailment", 2: "neutral"}

    result = {"contradiction": 0.0, "entailment": 0.0, "neutral": 0.0}
    for idx, prob in enumerate(probs):
        lbl = str(label_map.get(idx, "")).lower()
        if "contradict" in lbl:
            result["contradiction"] = prob
        elif "entail" in lbl:
            result["entailment"] = prob
        elif "neutral" in lbl:
            result["neutral"] = prob
    return result


def audit_claims_with_rules_and_nli(
    claims: list[dict[str, Any]],
    approved_fact_index: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """
    Pass 2 Factual Verification:
    Combines deterministic numeric/citation rule checks with DeBERTa NLI cross-encoder.
    """
    if not claims:
        return {
            "audit_results": [],
            "overall_audit_summary": {
                "total_claims": 0,
                "verified_count": 0,
                "paraphrased_count": 0,
                "unsupported_count": 0,
            },
        }

    nli = get_nli_model()
    audit_results: list[dict[str, Any]] = []
    verified_count = 0
    paraphrased_count = 0
    unsupported_count = 0

    for claim in claims:
        bullet_id = str(claim.get("bullet_id") or "")
        text = str(claim.get("text") or "").strip()
        cited_ids = [str(fid) for fid in (claim.get("source_fact_ids") or [])]

        rules_ok, valid_ids, rule_reason = check_deterministic_rules(text, cited_ids, approved_fact_index)
        if not rules_ok:
            unsupported_count += 1
            audit_results.append(
                {
                    "bullet_id": bullet_id,
                    "status": "UNSUPPORTED",
                    "source_fact_ids": valid_ids,
                    "auditor_note": rule_reason,
                }
            )
            continue

        premise = " ".join(_get_fact_text(approved_fact_index[fid]) for fid in valid_ids)
        probs = _nli_label_probs(nli, premise=premise, hypothesis=text)

        ent = probs["entailment"]
        con = probs["contradiction"]
        neu = probs["neutral"]

        if con >= 0.45 and con >= ent:
            status = "UNSUPPORTED"
            unsupported_count += 1
            note = f"NLI detected contradiction/exaggeration (contradiction={con:.2f}, entailment={ent:.2f})."
        elif ent >= 0.45 or ent >= neu:
            status = "VERIFIED"
            verified_count += 1
            note = f"Supported by {', '.join(valid_ids)} (NLI entailment={ent:.2f})."
        else:
            status = "PARAPHRASED"
            paraphrased_count += 1
            note = f"Faithful rewording of {', '.join(valid_ids)} (NLI neutral={neu:.2f}, entailment={ent:.2f})."

        audit_results.append(
            {
                "bullet_id": bullet_id,
                "status": status,
                "source_fact_ids": valid_ids,
                "auditor_note": note,
            }
        )

    return {
        "audit_results": audit_results,
        "overall_audit_summary": {
            "total_claims": len(audit_results),
            "verified_count": verified_count,
            "paraphrased_count": paraphrased_count,
            "unsupported_count": unsupported_count,
        },
    }
