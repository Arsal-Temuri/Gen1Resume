from __future__ import annotations

import os
from contextlib import asynccontextmanager
from typing import Any
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException

from .document_parser import (
    DocumentParseError,
    extract_text_from_docx_base64,
    extract_text_from_pdf_base64,
)
from .llm_client import (
    LlmClientError,
    extract_jd_requirements,
    extract_resume_structured,
    generate_grounded_resume,
)
from .rag_matcher import (
    EMBEDDING_MODEL_NAME,
    get_embedder,
    retrieve_relevant_facts_rag,
    semantic_match_requirements,
)
from .schemas import ExtractRequest, Pass1TailorRequest, Pass2AuditRequest
from .verifier import NLI_MODEL_NAME, audit_claims_with_rules_and_nli, get_nli_model

load_dotenv(override=True)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Lazy-load NLP/NLI models on first /tailor or /audit call by default so startup is instant on 8 GB laptops.
    if os.getenv("PRELOAD_MODELS", "false").lower() == "true":
        get_embedder()
        get_nli_model()
    yield


app = FastAPI(title="Gen1Resume Local AI Backend", version="1.0.0", lifespan=lifespan)


@app.get("/health")
async def health() -> dict[str, Any]:
    return {
        "ok": True,
        "provider": os.getenv("AI_PROVIDER", "hybrid"),
        "embedding_model": EMBEDDING_MODEL_NAME,
        "nli_model": NLI_MODEL_NAME,
        "ollama_model": os.getenv("OLLAMA_MODEL", "qwen2.5:1.5b"),
    }


@app.post("/extract")
async def extract_endpoint(req: ExtractRequest) -> dict[str, Any]:
    try:
        if req.mode == "text":
            text = (req.resumeText or "").strip()
            if len(text) < 20:
                raise HTTPException(status_code=400, detail="Please provide at least 20 characters of resume text.")
        elif req.mode == "pdf":
            if not req.pdfBase64:
                raise HTTPException(status_code=400, detail="PDF payload is empty.")
            text = extract_text_from_pdf_base64(req.pdfBase64)
        elif req.mode == "docx":
            if not req.docxBase64:
                raise HTTPException(status_code=400, detail="DOCX payload is empty.")
            text = extract_text_from_docx_base64(req.docxBase64)
        else:
            raise HTTPException(status_code=400, detail="Unsupported extraction mode.")

        extracted = await extract_resume_structured(text)
        return {"data": extracted}
    except DocumentParseError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LlmClientError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@app.post("/tailor")
async def tailor_endpoint(req: Pass1TailorRequest) -> dict[str, Any]:
    try:
        approved_dict = req.approvedProfile.model_dump()
        if not approved_dict.get("approvedFactIndex"):
            raise HTTPException(status_code=400, detail="At least one approved career fact is required.")

        # 1. Extract atomic JD requirements
        raw_reqs = await extract_jd_requirements(req.jobDescription)

        # 2. Semantic matching via SentenceTransformers (all-MiniLM-L6-v2)
        req_analysis = semantic_match_requirements(raw_reqs, approved_dict)

        # 3. RAG evidence retrieval for focused generation
        rag_profile = retrieve_relevant_facts_rag(
            job_description=req.jobDescription,
            focus_directive=req.focusDirective,
            approved_profile=approved_dict,
        )

        # 4. Grounded LLM generation
        generated = await generate_grounded_resume(
            rag_profile=rag_profile,
            job_description=req.jobDescription,
            target_role=req.targetRole,
            company_name=req.companyName,
            focus_directive=req.focusDirective,
        )

        # Attach deterministic semantic requirements_analysis
        generated["requirements_analysis"] = req_analysis
        if "generation_metadata" not in generated:
            generated["generation_metadata"] = {
                "target_role": req.targetRole,
                "company_name": req.companyName,
                "focus_directive": req.focusDirective,
            }

        return {"data": generated}
    except LlmClientError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@app.post("/audit")
async def audit_endpoint(req: Pass2AuditRequest) -> dict[str, Any]:
    approved_index = req.approvedProfile.approvedFactIndex or {}
    claims = [c.model_dump() for c in req.claims]
    result = audit_claims_with_rules_and_nli(claims, approved_index)
    return {"data": result}
