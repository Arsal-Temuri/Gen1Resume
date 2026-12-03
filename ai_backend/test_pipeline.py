from __future__ import annotations

import base64
import io
import docx

from ai_backend.document_parser import DocumentParseError, extract_text_from_docx_base64
from ai_backend.rag_matcher import retrieve_relevant_facts_rag, semantic_match_requirements
from ai_backend.verifier import audit_claims_with_rules_and_nli, check_deterministic_rules


def _make_sample_profile() -> dict:
    return {
        "approvedFactIndex": {
            "EXP-1-B1": {
                "factId": "EXP-1-B1",
                "factType": "EXPERIENCE_BULLET",
                "parentId": "EXP-1",
                "text": "Built a Python and FastAPI dashboard for a university project to visualize student attendance.",
            },
            "PRJ-1-B1": {
                "factId": "PRJ-1-B1",
                "factType": "PROJECT_BULLET",
                "parentId": "PRJ-1",
                "text": "Trained a BERT text classifier in PyTorch achieving 89% accuracy on 5,000 news articles.",
            },
            "SKL-01": {
                "factId": "SKL-01",
                "factType": "SKILL",
                "parentId": "SKL-01",
                "text": "Python",
            },
            "SKL-02": {
                "factId": "SKL-02",
                "factType": "SKILL",
                "parentId": "SKL-02",
                "text": "PyTorch",
            },
        }
    }


def test_docx_extraction_works():
    doc = docx.Document()
    doc.add_paragraph("Arsal Temuri - Software Engineering Student")
    doc.add_paragraph("Built a Python dashboard using FastAPI and PostgreSQL.")
    buf = io.BytesIO()
    doc.save(buf)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")

    text = extract_text_from_docx_base64(b64)
    assert "Arsal Temuri" in text
    assert "FastAPI" in text


def test_docx_rejects_invalid_bytes():
    bad_b64 = base64.b64encode(b"not a docx").decode("ascii")
    try:
        extract_text_from_docx_base64(bad_b64)
        assert False, "Expected DocumentParseError"
    except DocumentParseError:
        pass


def test_rule_check_catches_hallucinated_percentage():
    profile = _make_sample_profile()
    ok, _, reason = check_deterministic_rules(
        claim_text="Led a team and increased revenue by 30% using Python dashboard.",
        source_fact_ids=["EXP-1-B1"],
        approved_fact_index=profile["approvedFactIndex"],
    )
    assert not ok
    assert "30%" in reason


def test_rule_check_allows_grounded_metrics():
    profile = _make_sample_profile()
    ok, valid_ids, _ = check_deterministic_rules(
        claim_text="Developed a PyTorch BERT classifier reaching 89% accuracy across 5,000 articles.",
        source_fact_ids=["PRJ-1-B1"],
        approved_fact_index=profile["approvedFactIndex"],
    )
    assert ok
    assert valid_ids == ["PRJ-1-B1"]


def test_nli_and_rules_audit_pipeline():
    profile = _make_sample_profile()
    claims = [
        {
            "bullet_id": "C1",
            "section": "experience",
            "text": "Created a Python and FastAPI dashboard for visualizing university student attendance.",
            "source_fact_ids": ["EXP-1-B1"],
        },
        {
            "bullet_id": "C2",
            "section": "experience",
            "text": "Increased company revenue by 45% by leading a 12-person engineering team.",
            "source_fact_ids": ["EXP-1-B1"],
        },
    ]
    res = audit_claims_with_rules_and_nli(claims, profile["approvedFactIndex"])
    statuses = {r["bullet_id"]: r["status"] for r in res["audit_results"]}
    assert statuses["C1"] in ("VERIFIED", "PARAPHRASED")
    assert statuses["C2"] == "UNSUPPORTED"
    assert res["overall_audit_summary"]["unsupported_count"] == 1


def test_semantic_matcher_and_rag():
    profile = _make_sample_profile()
    reqs = [
        {"name": "Python programming", "category": "required_technical_skills", "importance": "required"},
        {"name": "Kubernetes cluster administration", "category": "preferred_skills", "importance": "preferred"},
    ]
    matched = semantic_match_requirements(reqs, profile)
    matched_names = [m["name"] for m in matched["matched"] + matched["partially_matched"]]
    missing_names = [m["name"] for m in matched["missing"]]
    assert "Python programming" in matched_names
    assert "Kubernetes cluster administration" in missing_names

    pruned = retrieve_relevant_facts_rag("Looking for PyTorch NLP engineer", "focus on NLP", profile, top_k_per_section=1)
    assert "approvedFactIndex" in pruned


def test_frontend_content_schema_matching_and_audit():
    frontend_profile = {
        "approvedFactIndex": {
            "EXP-1-B1": {
                "fact_id": "EXP-1-B1",
                "section": "experience",
                "parent_id": "EXP-1",
                "content": "Built a Python and FastAPI REST API for tracking student attendance.",
            },
            "SKL-01": {
                "fact_id": "SKL-01",
                "section": "skills",
                "parent_id": "SKL-01",
                "content": "Python",
            },
        }
    }
    reqs = [{"name": "Python and FastAPI backend development", "category": "required_technical_skills", "importance": "required"}]
    matched = semantic_match_requirements(reqs, frontend_profile)
    assert len(matched["matched"]) + len(matched["partially_matched"]) == 1
    assert len(matched["missing"]) == 0

    audit = audit_claims_with_rules_and_nli(
        [{"bullet_id": "B1", "section": "experience", "text": "Developed a FastAPI REST API in Python.", "source_fact_ids": ["EXP-1-B1"]}],
        frontend_profile["approvedFactIndex"],
    )
    assert audit["overall_audit_summary"]["unsupported_count"] == 0
