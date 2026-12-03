# Gen1Resume — Complete Technical Reference & Implementation Guide

This guide documents **every part of Gen1Resume**—how the React frontend, Express gateway, Python AI/NLP backend, deterministic validators, exports, and tests work together. Use it whenever you need to understand, debug, modify, or explain any component of the system (including during your project demo or viva).

---

## 1. High-Level Architecture

Gen1Resume uses a **3-layer local-first architecture** designed to run smoothly on an **8 GB RAM, CPU-only** laptop:

```text
┌────────────────────────────────────────────────────────────────────┐
│ 1. Browser UI (React 19 + Vite 8 + Tailwind CSS v4)                │
│    • Master Profile Vault, Tailoring Studio, Audit Mode, History   │
│    • Local persistence in browser localStorage                     │
│    • Client-side 1-page PDF (jsPDF) & OpenXML .docx exports        │
│    • Deterministic scoring, Fact ID checks & audit reconciliation  │
└───────────────────────────────┬────────────────────────────────────┘
                                │ JSON over /api/gemini/* (Port 3000)
                                ▼
┌────────────────────────────────────────────────────────────────────┐
│ 2. Express Gateway (server.ts, Port 3000)                          │
│    • Serves Vite dev server (or dist/ in production)               │
│    • Security headers, 5-min sliding-window rate limiter           │
│    • Auto-spawns Python FastAPI backend when AI_PROVIDER != gemini │
│    • Proxies /api/gemini/{extract,tailor,audit} to Port 8000       │
└───────────────────────────────┬────────────────────────────────────┘
                                │ HTTP JSON (127.0.0.1:8000)
                                ▼
┌────────────────────────────────────────────────────────────────────┐
│ 3. Python GenAI & NLP Backend (ai_backend/, Port 8000)             │
│    • document_parser.py : pdfplumber (PDF) & python-docx (DOCX)    │
│    • rag_matcher.py     : all-MiniLM-L6-v2 semantic match + RAG    │
│    • llm_client.py      : Gemini 2.5 Flash (hybrid) / Ollama (local)│
│    • verifier.py        : Python Rule Checks + DeBERTa-v3-xsmall NLI│
└────────────────────────────────────────────────────────────────────┘
```

---

## 2. Configuration & AI Provider Modes (`.env`)

All runtime configuration lives in `.env` (loaded with `override: true` in both `server.ts` and `ai_backend/main.py` so `.env` always takes precedence over stale shell variables).

| Variable | Default | Purpose |
| --- | --- | --- |
| `AI_PROVIDER` | `hybrid` | Controls where AI runs: **`hybrid`** (local parsing + local RAG + local Rules/NLI + Gemini generation), **`local`** (100% offline using Ollama instead of Gemini), or **`gemini`** (original Node-only cloud fallback in `server/gemini.ts`). |
| `LOCAL_AI_URL` | `http://127.0.0.1:8000` | Address of the Python FastAPI service. |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11434` | Ollama server URL when `AI_PROVIDER=local`. |
| `OLLAMA_MODEL` | `qwen2.5:1.5b` | Lightweight quantized model for 8 GB RAM CPU laptops when `AI_PROVIDER=local`. |
| `GEMINI_API_KEY` | *(your key)* | Google Gemini API key used in `hybrid` and `gemini` modes. Never sent to the browser. |
| `PRELOAD_MODELS` | `false` *(code default)* | When `false`, `all-MiniLM-L6-v2` and `nli-deberta-v3-xsmall` lazy-load on the first `/tailor` or `/audit` call so port `8000` binds in ~1 second. |
| `PORT` | `3000` | Express + Vite server port. |
| `APP_URL` | `http://localhost:3000` | Application URL. |

---

## 3. How Startup Works (`server.ts`)

When you run **`npm run dev`**:
1. `tsx server.ts` starts.
2. `ensureLocalAiBackendRunning()` checks if `AI_PROVIDER !== 'gemini'` and pings `http://127.0.0.1:8000/health`.
3. If port `8000` is not already running, `server.ts` automatically spawns:
   `ai_backend/.venv/Scripts/python.exe -m uvicorn ai_backend.main:app --host 127.0.0.1 --port 8000`
   and registers `exit` / `SIGINT` / `SIGTERM` handlers to shut down the Python process when you stop `npm run dev`.
4. Express mounts security headers (`applySecurityHeaders`), JSON body parsing (`16mb` limit), rate limiting (`30` requests per `5` minutes per IP on `/api/gemini`), and Vite dev middleware on **http://localhost:3000**.

You can also run the Python service standalone with `npm run ai:serve` if you want to inspect its logs separately.

---

## 4. End-to-End Data & AI Pipelines

### Pipeline A: Resume Import & Fact Extraction (`/api/gemini/extract`)
1. **Frontend** (`src/components/profile/ProfileIntakePanel.tsx` & `src/services/extractionService.ts`):
   - Accepts `.pdf`, `.docx` (up to `10 MB`), or pasted raw text (`20`–`80,000` chars).
   - Files are base64-encoded in the browser (`readResumeFileAsBase64`) and posted to `POST /api/gemini/extract`.
2. **Express Gateway** (`server.ts`):
   - Validates payload size and `%PDF-` magic bytes (`isValidPdfBase64MagicBytes`) for PDFs, then forwards to FastAPI `POST /extract`.
3. **Python Parser & Extractor** (`ai_backend/document_parser.py` + `ai_backend/llm_client.py`):
   - **PDF**: `extract_text_from_pdf_base64()` uses `pdfplumber` to extract text page by page. If no text layer exists (scanned PDF), it returns a clear error asking for text-based PDF/DOCX or pasted text.
   - **DOCX**: `extract_text_from_docx_base64()` validates the `PK` ZIP signature and extracts paragraphs and table rows via `python-docx`.
   - **Structured Extraction**: `extract_resume_structured()` prompts the LLM (`gemini-2.5-flash` in `hybrid`, Ollama in `local`) to return JSON matching `ExtractedResumeData`.
4. **Human-in-the-Loop Gate** (`src/utils/factIds.ts`):
   - Client validator (`validateExtractedResumeData`) checks the JSON structure.
   - Every extracted item gets a deterministic Fact ID (`EXP-1-B1`, `PRJ-1-B1`, `EDU-1`, `SKL-01`, `CRD-01`) and **always starts as `PENDING`**. Nothing can enter tailoring until the user reviews and marks facts `APPROVED`.

---

### Pipeline B: Semantic Matching, RAG & Grounded Tailoring (`/api/gemini/tailor`)
1. **Privacy-Minimized Payload** (`buildApprovedProfilePayload` in `src/utils/factIds.ts`):
   - Collects **only** `APPROVED` facts into `approvedFactIndex`, keyed by `fact_id` with `{ fact_id, section, parent_id, content }`.
   - **PII Stripping**: Excludes `email` and `phone` from `approvedFactIndex` so personal contact details never leave the browser for AI calls (they are hydrated locally into the final resume header by `buildApprovedResumeHeader` in `src/services/tailoringService.ts`).
2. **JD Requirement Extraction** (`extract_jd_requirements` in `ai_backend/llm_client.py`):
   - Extracts 8–16 atomic requirements from the pasted Job Description, each tagged with one of 5 categories (`required_technical_skills`, `relevant_responsibilities`, `experience_alignment`, `preferred_skills`, `education_and_domain`) and `required` vs `preferred`.
3. **Semantic Job Matching** (`semantic_match_requirements` in `ai_backend/rag_matcher.py`):
   - Loads `sentence-transformers/all-MiniLM-L6-v2` (CPU).
   - Embeds all JD requirements and all approved facts in `approvedFactIndex` (reading `content`, with fallback to `text`).
   - Computes cosine similarity + a `22%` lexical token-overlap bonus (`blended = 0.78 * cosine + 0.22 * overlap`) so exact tech acronyms (`SQL`, `NLP`, `PyTorch`) match accurately:
     - `blended >= 0.56` -> `matched`
     - `blended >= 0.36` -> `partially_matched`
     - `< 0.36` -> `missing` (with `supporting_fact_ids = []`)
4. **RAG Evidence Retrieval** (`retrieve_relevant_facts_rag` in `ai_backend/rag_matcher.py`):
   - Embeds the Job Description (with extra weight on `focusDirective` if provided, e.g., *"focus on my NLP project"*).
   - Keeps all `EDUCATION` facts and retrieves the top-K highest-similarity `EXPERIENCE`, `PROJECT`, and `SKILL` facts so the LLM prompt stays focused and fast.
5. **Grounded Resume Generation** (`generate_grounded_resume` in `ai_backend/llm_client.py`):
   - Generates tailored summary, skills, experience, projects, education, and credentials strictly from the RAG-retrieved approved facts, requiring every bullet/item to cite `source_fact_ids`.
6. **Deterministic Weighted Match Score** (`calculateDeterministicMatchScore` in `src/services/scoringService.ts`):
   - Runs in TypeScript on the client:
     - Weights: **40%** Required Technical Skills, **25%** Relevant Responsibilities, **20%** Experience Alignment, **10%** Preferred Skills, **5%** Education & Domain (proportionally normalized if a category has 0 requirements).
     - `matched` = `100%` credit, `partially_matched` = `45%` credit, `missing` = `0%`.
     - **Safety Guard**: If any requirement cites a nonexistent or non-`APPROVED` Fact ID, `scoringService.ts` automatically demotes it to `missing`.

---

### Pipeline C: Two-Layer Factual Verification (`/api/gemini/audit`)
After Pass 1 generates the resume, `src/services/auditService.ts` extracts every auditable claim (summary statements, experience bullets, project bullets, education highlights) and sends them to `POST /api/gemini/audit`:

1. **Layer 1 — Deterministic Rule Checks** (`check_deterministic_rules` in `ai_backend/verifier.py`):
   - Verifies that `source_fact_ids` is non-empty and all IDs exist in `approvedFactIndex`.
   - `extract_numeric_tokens()` extracts percentages (`30%`), currency (`$50k`), multipliers (`5x`), counts (`5,000`), and years (`2025`) from the generated claim.
   - If **any** numeric value in the claim is missing from the cited source facts, the claim is **immediately flagged `UNSUPPORTED`** (e.g., *"Rule check failed: unverified numeric/metric value(s) 30% not found in cited facts"*).
2. **Layer 2 — Local NLI Cross-Encoder** (`audit_claims_with_rules_and_nli` in `ai_backend/verifier.py`):
   - Loads `cross-encoder/nli-deberta-v3-xsmall` (CPU).
   - Evaluates `(premise = concatenated text of cited approved facts, hypothesis = generated claim)` and computes softmax probabilities for `contradiction`, `entailment`, and `neutral`:
     - `contradiction >= 0.45` (and `>= entailment`) -> **`UNSUPPORTED`**
     - `entailment >= 0.45` (or `>= neutral`) -> **`VERIFIED`**
     - Otherwise (faithful compression/rewording without contradiction) -> **`PARAPHRASED`**
3. **Layer 3 — Client-Side Reconciliation** (`src/utils/validators.ts`):
   - Double-checks every returned `source_fact_ids` against the local `APPROVED` profile snapshot and recomputes `verified_count`, `paraphrased_count`, and `unsupported_count` deterministically.

---

## 5. Key Files & Responsibilities Reference

### Backend (`server.ts` & `ai_backend/`)
| File | What It Does |
| --- | --- |
| [server.ts](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/server.ts) | Express gateway on port `3000`; auto-spawns `ai_backend`; routes `/api/gemini/*` based on `AI_PROVIDER`. |
| [server/security.ts](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/server/security.ts) | Security headers, sliding-window rate limiter, `%PDF-` magic-byte check, abort controller helper. |
| [server/gemini.ts](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/server/gemini.ts) | Original cloud-only Gemini implementation (used only if `AI_PROVIDER=gemini`). |
| [ai_backend/main.py](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/ai_backend/main.py) | FastAPI app on port `8000` exposing `/health`, `/extract`, `/tailor`, `/audit`. |
| [ai_backend/schemas.py](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/ai_backend/schemas.py) | Pydantic request models matching `src/types/gemini.ts`. |
| [ai_backend/document_parser.py](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/ai_backend/document_parser.py) | `pdfplumber` PDF text extraction and `python-docx` DOCX text extraction. |
| [ai_backend/rag_matcher.py](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/ai_backend/rag_matcher.py) | `all-MiniLM-L6-v2` semantic JD matching + top-K RAG fact retrieval. |
| [ai_backend/llm_client.py](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/ai_backend/llm_client.py) | Unified JSON generation client supporting `hybrid` (Gemini) and `local` (Ollama). |
| [ai_backend/verifier.py](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/ai_backend/verifier.py) | Deterministic numeric/ID rule checks + `nli-deberta-v3-xsmall` NLI verification. |
| [ai_backend/evaluate.py](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/ai_backend/evaluate.py) | Section 8 benchmark comparing ungrounded baseline LLM vs. Gen1Resume. |

### Frontend (`src/`)
| File / Folder | What It Does |
| --- | --- |
| [src/App.tsx](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/src/App.tsx) | Root app navigation (`Dashboard`, `MasterProfile`, `TailoringStudio`, `VersionHistory`) and error boundary. |
| [src/services/geminiService.ts](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/src/services/geminiService.ts) | Frontend HTTP client calling `/api/gemini/{extract,tailor,audit}` and running `validators.ts`. |
| [src/services/tailoringService.ts](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/src/services/tailoringService.ts) | Orchestrates Pass 1 tailoring + Pass 2 audit + deterministic scoring + local PII header hydration. |
| [src/services/scoringService.ts](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/src/services/scoringService.ts) | Weighted 40/25/20/10/5% Profile Match Score calculator. |
| [src/utils/factIds.ts](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/src/utils/factIds.ts) | Deterministic Fact ID assignment, merge/replace vault logic, and `buildApprovedProfilePayload()`. |
| [src/utils/validators.ts](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/src/utils/validators.ts) | Schema validation, audit reconciliation, and HTML/URL sanitization. |
| [src/utils/pdfResumeGenerator.ts](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/src/utils/pdfResumeGenerator.ts) | `jsPDF` 1-page vector ATS PDF generator and `measureOnePageResumeFit()` layout checker. |
| [src/utils/docxResumeGenerator.ts](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/src/utils/docxResumeGenerator.ts) | OpenXML `.docx` generator using the `docx` package. |
| [src/utils/undoHistory.ts](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/src/utils/undoHistory.ts) | 30-step immutable Undo/Redo stack for inline editing in Audit Mode. |
| [src/utils/versionDiff.ts](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/src/utils/versionDiff.ts) | Side-by-side comparison engine for saved resume snapshots. |

---

## 6. Daily Commands & Testing

| Task | Command |
| --- | --- |
| **Start full app (Frontend + Python AI)** | `npm run dev` (opens http://localhost:3000 and auto-starts port `8000`) |
| **TypeScript type-check** | `npm run lint` |
| **Run all 18 Node/TS unit tests** | `npx tsx --test server/security.test.ts src/utils/factIds.test.ts src/services/scoringService.test.ts src/utils/validators.test.ts src/utils/pdfResumeGenerator.test.ts src/utils/docxResumeGenerator.test.ts src/utils/undoHistory.test.ts src/utils/versionDiff.test.ts` |
| **Run all 7 Python AI/NLP tests** | `npm run ai:test` |
| **Run Section 8 Evaluation Benchmark** | `ai_backend\.venv\Scripts\python -m ai_backend.evaluate` |
| **Production build & start** | `npm run build` then `NODE_ENV=production npx tsx server.ts` |

---

## 7. Switching Between Hybrid & 100% Offline Local Mode

- **Hybrid Mode (Default, ~500 MB local RAM, 2–4s per call)**:
  Set `AI_PROVIDER="hybrid"` and your `GEMINI_API_KEY` in `.env`. Embeddings, RAG, document parsing, rule checks, and NLI all run locally on your laptop; only JSON text generation calls Gemini.
- **100% Offline Local Mode (~1.6 GB local RAM, no API key)**:
  1. Install [Ollama for Windows](https://ollama.com/download) and run `ollama pull qwen2.5:1.5b`.
  2. Set `AI_PROVIDER="local"` in `.env` and restart `npm run dev`.

---

## 8. Troubleshooting & Common Viva Q&A

- **Why did `npm install` need `--legacy-peer-deps`?**  
  `package.json` specifies `esbuild@^0.25.0` while `vite@8` lists an optional peer dependency on `esbuild@^0.27.0 || ^0.28.0`. Passing `--legacy-peer-deps` resolves this cleanly.
- **Why does the first `/tailor` or `/audit` request take ~15–25 seconds?**  
  `all-MiniLM-L6-v2` and `nli-deberta-v3-xsmall` are lazy-loaded on first use so the server boots in ~1 second. Subsequent requests run in a few seconds.
- **Why does `AI_PROVIDER` still use rules + NLI even in `hybrid` mode?**  
  Because generation and verification are separated: the LLM generates candidate text with Fact ID citations, while your local Python rule checker + DeBERTa NLI model independently audit every claim afterward.
- **Where is user data stored?**  
  Locally in browser `localStorage` (`gen1resume:v1:profile` and `gen1resume:v1:versions`). There is no external database.
