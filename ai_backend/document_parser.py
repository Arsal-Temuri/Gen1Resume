from __future__ import annotations

import base64
import io
import docx
import pdfplumber


class DocumentParseError(ValueError):
    """Raised when an uploaded PDF or DOCX cannot be parsed."""


def extract_text_from_pdf_base64(pdf_base64: str) -> str:
    """Extract readable text from a base64-encoded PDF using pdfplumber."""
    try:
        raw_bytes = base64.b64decode(pdf_base64, validate=True)
    except Exception as exc:
        raise DocumentParseError("Invalid base64 PDF payload.") from exc

    if not raw_bytes.startswith(b"%PDF-"):
        raise DocumentParseError("The uploaded file is not a valid PDF (missing %PDF- signature).")

    pages_text: list[str] = []
    try:
        with pdfplumber.open(io.BytesIO(raw_bytes)) as pdf:
            for page in pdf.pages:
                text = page.extract_text(layout=False) or ""
                if text.strip():
                    pages_text.append(text.strip())
    except Exception as exc:
        raise DocumentParseError(f"Failed to read PDF with pdfplumber: {exc}") from exc

    combined = "\n\n".join(pages_text).strip()
    if len(combined) < 20:
        raise DocumentParseError(
            "No extractable text was found in this PDF (it may be a scanned image). "
            "Please paste your resume text or upload a text-based PDF/DOCX."
        )
    return combined


def extract_text_from_docx_base64(docx_base64: str) -> str:
    """Extract readable text from a base64-encoded DOCX using python-docx."""
    try:
        raw_bytes = base64.b64decode(docx_base64, validate=True)
    except Exception as exc:
        raise DocumentParseError("Invalid base64 DOCX payload.") from exc

    if not raw_bytes.startswith(b"PK"):
        raise DocumentParseError("The uploaded file is not a valid .docx archive.")

    try:
        doc = docx.Document(io.BytesIO(raw_bytes))
    except Exception as exc:
        raise DocumentParseError(f"Failed to read DOCX with python-docx: {exc}") from exc

    lines: list[str] = []
    for para in doc.paragraphs:
        txt = para.text.strip()
        if txt:
            lines.append(txt)

    for table in doc.tables:
        for row in table.rows:
            cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if cells:
                lines.append(" | ".join(cells))

    combined = "\n".join(lines).strip()
    if len(combined) < 20:
        raise DocumentParseError("The uploaded DOCX file appears to be empty.")
    return combined
