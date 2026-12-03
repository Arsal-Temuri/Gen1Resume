from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field


class ExtractRequest(BaseModel):
    mode: Literal["text", "pdf", "docx"]
    resumeText: str | None = None
    pdfBase64: str | None = None
    docxBase64: str | None = None
    fileName: str | None = None


class ApprovedFactItem(BaseModel):
    factId: str
    factType: str
    text: str
    parentId: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class ApprovedProfilePayload(BaseModel):
    header: dict[str, Any] = Field(default_factory=dict)
    education: list[dict[str, Any]] = Field(default_factory=list)
    experience: list[dict[str, Any]] = Field(default_factory=list)
    projects: list[dict[str, Any]] = Field(default_factory=list)
    skills: list[dict[str, Any]] = Field(default_factory=list)
    credentials: list[dict[str, Any]] = Field(default_factory=list)
    approvedFactIndex: dict[str, dict[str, Any]] = Field(default_factory=dict)


class Pass1TailorRequest(BaseModel):
    approvedProfile: ApprovedProfilePayload
    jobDescription: str
    targetRole: str = ""
    companyName: str = ""
    focusDirective: str = ""


class AuditableClaim(BaseModel):
    bullet_id: str
    section: str
    context: str = ""
    text: str
    source_fact_ids: list[str] = Field(default_factory=list)


class Pass2AuditRequest(BaseModel):
    claims: list[AuditableClaim]
    approvedProfile: ApprovedProfilePayload
    resumeContext: dict[str, Any] = Field(default_factory=dict)
