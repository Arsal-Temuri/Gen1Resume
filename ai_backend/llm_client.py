from __future__ import annotations

import json
import os
import re
from typing import Any
import httpx


def _strip_json_fences(raw: str) -> str:
    text = raw.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    return text.strip()


def _parse_json_strict(raw: str) -> Any:
    cleaned = _strip_json_fences(raw)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        # Try extracting first JSON object {...}
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end > start:
            return json.loads(cleaned[start : end + 1])
        raise


class LlmClientError(RuntimeError):
    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


async def _call_gemini_json(system_prompt: str, user_prompt: str) -> Any:
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key or api_key == "MY_GEMINI_API_KEY":
        raise LlmClientError(
            "GEMINI_API_KEY is not configured in .env. Set GEMINI_API_KEY for hybrid mode or switch AI_PROVIDER=local for Ollama.",
            status_code=503,
        )

    model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
        },
    }

    async with httpx.AsyncClient(timeout=75.0) as client:
        resp = await client.post(url, json=payload)

    if resp.status_code == 429:
        raise LlmClientError("Gemini API rate limit reached. Please wait a moment and retry.", 429)
    if resp.status_code in (401, 403):
        raise LlmClientError("Gemini API authentication failed. Check GEMINI_API_KEY in .env.", 403)
    if resp.status_code >= 400:
        raise LlmClientError(f"Gemini API error ({resp.status_code}): {resp.text[:300]}", 502)

    data = resp.json()
    try:
        text = data["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError, TypeError) as exc:
        raise LlmClientError("Gemini returned an unexpected response structure.", 502) from exc

    return _parse_json_strict(text)


async def _call_ollama_json(system_prompt: str, user_prompt: str) -> Any:
    base_url = (os.getenv("OLLAMA_BASE_URL") or "http://127.0.0.1:11434").rstrip("/")
    model = os.getenv("OLLAMA_MODEL", "qwen2.5:1.5b")
    url = f"{base_url}/api/chat"
    payload = {
        "model": model,
        "stream": False,
        "format": "json",
        "options": {"temperature": 0.1},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }

    try:
        async with httpx.AsyncClient(timeout=180.0) as client:
            resp = await client.post(url, json=payload)
    except httpx.ConnectError as exc:
        raise LlmClientError(
            f"Cannot connect to Ollama at {base_url}. Make sure Ollama is running (`ollama serve`) and model `{model}` is pulled.",
            503,
        ) from exc

    if resp.status_code >= 400:
        raise LlmClientError(f"Ollama error ({resp.status_code}): {resp.text[:300]}", 502)

    data = resp.json()
    content = (data.get("message") or {}).get("content") or ""
    return _parse_json_strict(content)


async def generate_json(system_prompt: str, user_prompt: str) -> Any:
    provider = (os.getenv("AI_PROVIDER") or "hybrid").strip().lower()
    if provider == "local":
        return await _call_ollama_json(system_prompt, user_prompt)
    return await _call_gemini_json(system_prompt, user_prompt)


async def extract_resume_structured(resume_text: str) -> dict[str, Any]:
    system_prompt = (
        "You are a precise resume parser. Extract structured career facts from the resume text. "
        "Return ONLY valid JSON matching the exact schema. Never invent facts, dates, metrics, or skills."
    )
    user_prompt = f"""Extract the resume into this exact JSON structure:
{{
  "header": {{
    "fullName": "", "professionalTitle": "", "email": "", "phone": "",
    "location": "", "linkedinUrl": "", "githubUrl": "", "portfolioUrl": ""
  }},
  "education": [{{
    "institution": "", "degree": "", "fieldOfStudy": "", "startDate": "",
    "graduationDate": "", "gpa": "", "relevantCoursework": [], "academicAchievements": []
  }}],
  "experience": [{{
    "company": "", "jobTitle": "", "employmentType": "", "location": "",
    "startDate": "", "endDate": "", "bullets": [""]
  }}],
  "projects": [{{
    "projectName": "", "description": "", "technologies": [""], "projectUrl": "", "bullets": [""]
  }}],
  "skills": [{{
    "name": "", "category": "LANGUAGES|FRAMEWORKS|TOOLS|DATABASES|CLOUD|CONCEPTS|OTHER"
  }}],
  "credentials": [{{
    "category": "CERTIFICATION|AWARD|LANGUAGE", "title": "", "issuer": "", "date": "", "detail": ""
  }}]
}}

RESUME TEXT:
{resume_text}"""
    return await generate_json(system_prompt, user_prompt)


async def extract_jd_requirements(job_description: str) -> list[dict[str, Any]]:
    system_prompt = (
        "Extract atomic job requirements from the job description. Return ONLY valid JSON."
    )
    user_prompt = f"""Extract 8 to 16 key atomic requirements from this job description as JSON:
{{
  "requirements": [
    {{
      "name": "concise skill or requirement",
      "category": "required_technical_skills|relevant_responsibilities|experience_alignment|preferred_skills|education_and_domain",
      "importance": "required|preferred"
    }}
  ]
}}

JOB DESCRIPTION:
{job_description}"""
    res = await generate_json(system_prompt, user_prompt)
    reqs = res.get("requirements") if isinstance(res, dict) else []
    return reqs if isinstance(reqs, list) else []


async def generate_grounded_resume(
    rag_profile: dict[str, Any],
    job_description: str,
    target_role: str,
    company_name: str,
    focus_directive: str,
) -> dict[str, Any]:
    system_prompt = (
        "You are Gen1Resume, a strictly fact-grounded resume tailor. "
        "You MUST ONLY use facts present in APPROVED_PROFILE_JSON. "
        "Every generated summary statement, bullet, skill, and credential MUST cite valid Fact IDs "
        "from APPROVED_PROFILE_JSON.approvedFactIndex in `source_fact_ids` / `source_fact_id`. "
        "Never invent numbers, percentages, tools, companies, or achievements. "
        "Keep content concise to fit on 1 US Letter page. Return ONLY valid JSON."
    )

    user_prompt = f"""Target Role: {target_role or 'Target Role'}
Company: {company_name or 'Target Company'}
Focus Directive: {focus_directive or 'None'}

JOB DESCRIPTION:
{job_description}

APPROVED_PROFILE_JSON (RAG-retrieved approved facts):
{json.dumps(rag_profile, ensure_ascii=False)}

Return ONLY JSON matching this exact structure:
{{
  "resume": {{
    "summary_statements": [{{"bullet_id": "SUM-1", "text": "", "source_fact_ids": ["EXP-1-B1"]}}],
    "skills": [{{"category": "Languages", "items": [{{"name": "Python", "source_fact_id": "SKL-01"}}]}}],
    "experience": [{{
      "entry_id": "EXP-1", "source_parent_id": "EXP-1", "source_fact_id": "EXP-1",
      "company": "", "job_title": "", "employment_type": "", "location": "",
      "start_date": "", "end_date": "",
      "bullets": [{{"bullet_id": "EXP-1-B1", "text": "", "source_fact_ids": ["EXP-1-B1"]}}]
    }}],
    "projects": [{{
      "entry_id": "PRJ-1", "source_parent_id": "PRJ-1", "source_fact_id": "PRJ-1",
      "project_name": "", "technologies": [""], "project_url": "",
      "bullets": [{{"bullet_id": "PRJ-1-B1", "text": "", "source_fact_ids": ["PRJ-1-B1"]}}]
    }}],
    "education": [{{
      "entry_id": "EDU-1", "source_parent_id": "EDU-1", "source_fact_id": "EDU-1",
      "institution": "", "degree": "", "field_of_study": "", "start_date": "",
      "graduation_date": "", "gpa": "",
      "highlights": [{{"bullet_id": "EDU-1-H1", "text": "", "source_fact_ids": ["EDU-1"]}}]
    }}],
    "credentials": [{{
      "item_id": "CRD-01", "category": "CERTIFICATION", "title": "", "issuer": "",
      "date": "", "detail": "", "source_fact_id": "CRD-01"
    }}]
  }},
  "generation_metadata": {{
    "target_role": "{target_role or ''}",
    "company_name": "{company_name or ''}",
    "focus_directive": "{focus_directive or ''}"
  }}
}}"""
    return await generate_json(system_prompt, user_prompt)
