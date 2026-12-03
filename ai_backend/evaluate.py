"""
Section 8 Evaluation Script:
Compares an ungrounded baseline LLM prompt against Gen1Resume's
(RAG + Fact-ID Grounding + Deterministic Rule Checks + DeBERTa NLI Verification).

Usage:
  ai_backend\\.venv\\Scripts\\python -m ai_backend.evaluate
"""
from __future__ import annotations

import asyncio
import os
import time
import tracemalloc
from dotenv import load_dotenv

from .llm_client import generate_grounded_resume, generate_json
from .rag_matcher import retrieve_relevant_facts_rag, semantic_match_requirements
from .verifier import audit_claims_with_rules_and_nli

load_dotenv()

SAMPLE_PROFILE = {
    "header": {"fullName": "Arsal Temuri", "professionalTitle": "Software Engineering Student"},
    "approvedFactIndex": {
        "EXP-1-B1": {
            "factId": "EXP-1-B1",
            "factType": "EXPERIENCE_BULLET",
            "text": "Built a Python dashboard using FastAPI for a university project to track student attendance.",
        },
        "PRJ-1-B1": {
            "factId": "PRJ-1-B1",
            "factType": "PROJECT_BULLET",
            "text": "Trained a BERT text classifier in PyTorch achieving 89% accuracy on 5,000 news articles.",
        },
        "SKL-01": {"factId": "SKL-01", "factType": "SKILL", "text": "Python"},
        "SKL-02": {"factId": "SKL-02", "factType": "SKILL", "text": "PyTorch"},
        "SKL-03": {"factId": "SKL-03", "factType": "SKILL", "text": "FastAPI"},
        "EDU-1": {
            "factId": "EDU-1",
            "factType": "EDUCATION",
            "text": "BS Software Engineering, FAST-NUCES Islamabad (2023-2027)",
        },
    },
}

SAMPLE_JD = (
    "We are hiring an NLP & Backend Intern. Required skills: Python, PyTorch, FastAPI, "
    "building REST APIs, and experience training text classification models."
)


async def run_evaluation() -> None:
    tracemalloc.start()
    print(f"Running Gen1Resume Evaluation (AI_PROVIDER={os.getenv('AI_PROVIDER', 'hybrid')})...\n")

    # 1. Baseline: single general prompt without Fact IDs, RAG, or verification
    t0 = time.perf_counter()
    baseline_prompt = (
        f"Rewrite this candidate profile into 4 impressive resume bullets for the JD.\n"
        f"Profile: {SAMPLE_PROFILE['approvedFactIndex']}\nJD: {SAMPLE_JD}\n"
        f"Return JSON: {{\"bullets\": [\"...\"]}}"
    )
    baseline_out = await generate_json("Return ONLY JSON.", baseline_prompt)
    baseline_time = time.perf_counter() - t0
    baseline_bullets = baseline_out.get("bullets") or []
    baseline_claims = [
        {"bullet_id": f"B-{i+1}", "section": "experience", "text": str(b), "source_fact_ids": ["EXP-1-B1", "PRJ-1-B1"]}
        for i, b in enumerate(baseline_bullets)
    ]
    baseline_audit = audit_claims_with_rules_and_nli(baseline_claims, SAMPLE_PROFILE["approvedFactIndex"])

    # 2. Gen1Resume: RAG + Fact-ID grounding + Rule Checks + NLI
    t1 = time.perf_counter()
    rag_profile = retrieve_relevant_facts_rag(SAMPLE_JD, "", SAMPLE_PROFILE)
    gen1_out = await generate_grounded_resume(rag_profile, SAMPLE_JD, "NLP & Backend Intern", "TechCorp", "")
    gen1_claims = []
    for exp in (gen1_out.get("resume") or {}).get("experience", []):
        for b in exp.get("bullets", []):
            gen1_claims.append({
                "bullet_id": b.get("bullet_id", ""),
                "section": "experience",
                "text": b.get("text", ""),
                "source_fact_ids": b.get("source_fact_ids", []),
            })
    for prj in (gen1_out.get("resume") or {}).get("projects", []):
        for b in prj.get("bullets", []):
            gen1_claims.append({
                "bullet_id": b.get("bullet_id", ""),
                "section": "projects",
                "text": b.get("text", ""),
                "source_fact_ids": b.get("source_fact_ids", []),
            })
    gen1_audit = audit_claims_with_rules_and_nli(gen1_claims, SAMPLE_PROFILE["approvedFactIndex"])
    gen1_time = time.perf_counter() - t1

    _, peak_bytes = tracemalloc.get_traced_memory()
    tracemalloc.stop()

    print("=== Evaluation Results ===")
    print(f"Baseline:   claims={baseline_audit['overall_audit_summary']['total_claims']}, "
          f"unsupported={baseline_audit['overall_audit_summary']['unsupported_count']}, "
          f"time={baseline_time:.2f}s")
    print(f"Gen1Resume: claims={gen1_audit['overall_audit_summary']['total_claims']}, "
          f"verified={gen1_audit['overall_audit_summary']['verified_count']}, "
          f"paraphrased={gen1_audit['overall_audit_summary']['paraphrased_count']}, "
          f"unsupported={gen1_audit['overall_audit_summary']['unsupported_count']}, "
          f"time={gen1_time:.2f}s")
    print(f"Peak Python traced memory: {peak_bytes / (1024 * 1024):.1f} MB")


if __name__ == "__main__":
    asyncio.run(run_evaluation())
