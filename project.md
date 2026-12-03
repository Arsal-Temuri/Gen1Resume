# Gen1Resume — Project Overview & Presentation Guide

**Course:** Generative AI (Section B) — FAST-NUCES Islamabad  
**Instructor:** Dr. Shahela Saif  
**Team:** Arsal Temuri (`23i-0016`) | Maryam Farooq (`23i-3005`)  
**Project Title:** Gen1Resume — Fact-Grounded, NLI-Verified Resume Tailoring

---

## 1. Full Project Summary (Accurate to Current Implementation)

### Problem Statement
Students and early-career applicants apply to diverse roles (e.g., Backend Engineering vs. NLP/Data Science) and cannot send the same generic CV everywhere. Using general-purpose chatbots like ChatGPT to rewrite CVs introduces four major issues:
1. **Repeated manual effort**: Re-uploading CVs and re-explaining background for every job.
2. **Hallucinations & exaggeration**: LLMs invent metrics (e.g., *"increased revenue by 30%"*), tools, or leadership claims not in the user's real history.
3. **Opaque job fit**: Applicants cannot see *which* job requirements they genuinely satisfy vs. what is missing.
4. **Privacy exposure**: Raw personal contact info (email, phone) is routinely sent to external cloud chat interfaces.

### What Gen1Resume Does (One Sentence)
> **Gen1Resume is a local-first AI resume tailoring platform that turns a human-approved Master Profile into a strictly 1-page, ATS-ready CV where every generated claim is retrieved via semantic RAG and verified against source facts using deterministic rules and Natural Language Inference (NLI).**

### Implemented Hybrid GenAI Architecture
The system preserves a responsive **React 19 + Vite + Tailwind CSS v4** frontend while running a **Python FastAPI + NLP/NLI** AI backend (`ai_backend/`) behind an **Express** gateway (`server.ts`):

1. **Local Document Parsing (`ai_backend/document_parser.py`)**:
   - Extracts text locally from `.pdf` (`pdfplumber`) and `.docx` (`python-docx`) resumes without sending binary files to external APIs.
2. **Master Profile Vault & Human-in-the-Loop Gate (`src/utils/factIds.ts`)**:
   - Every extracted item is assigned a deterministic Fact ID (`EXP-1-B1`, `PRJ-1-B1`, `EDU-1`, `SKL-01`, `CRD-01`) and starts as `PENDING`.
   - Only `APPROVED` facts can enter tailoring. Private contact fields (`email`, `phone`) are stripped before AI calls and hydrated locally in the browser.
3. **Semantic Job Matching & RAG Retrieval (`ai_backend/rag_matcher.py`)**:
   - Uses `sentence-transformers/all-MiniLM-L6-v2` embeddings (cosine similarity + keyword overlap) to match extracted JD requirements against approved facts (`matched`, `partially_matched`, `missing`) and compute a weighted Profile Match Score (`40% / 25% / 20% / 10% / 5%` in `src/services/scoringService.ts`).
   - Retrieves top-K relevant approved facts (plus optional `focusDirective` boost) before generation (RAG).
4. **Fact-Grounded Generation (`ai_backend/llm_client.py`)**:
   - Supports `AI_PROVIDER=hybrid` (Gemini 2.5 Flash structured JSON generation) and `AI_PROVIDER=local` (100% offline Ollama `qwen2.5:1.5b`).
   - Every generated bullet/skill/credential must cite `source_fact_ids`.
5. **Two-Layer Factual Verification (`ai_backend/verifier.py` + `src/utils/validators.ts`)**:
   - **Deterministic Rule Checks**: Extracts numbers, percentages, currency, and years from each generated claim and flags any unverified metric not present in the cited facts, plus verifies all cited Fact IDs exist and are `APPROVED`.
   - **NLI Cross-Encoder**: `cross-encoder/nli-deberta-v3-xsmall` scores `(premise = cited approved fact, hypothesis = generated claim)` to classify each claim as `VERIFIED`, `PARAPHRASED`, or `UNSUPPORTED`.
6. **1-Page ATS Export & Version History**:
   - Exports genuine 1-page vector PDFs (`jspdf`), OpenXML `.docx` (`docx`), plain text, and HTML, with immutable version snapshots and side-by-side diffing.

### Verification & Automated Tests
- **TypeScript (`npm run lint`)**: `0` errors.
- **Node Unit Tests (`npx tsx --test ...`)**: `18/18` passing (security, Fact IDs, weighted scoring, audit reconciliation, 1-page PDF layout, `.docx` export, undo/redo, version diff).
- **Python AI Tests (`pytest ai_backend -v`)**: `7/7` passing (DOCX parsing, rule checks, DeBERTa NLI audit, `all-MiniLM-L6-v2` semantic matching & RAG, frontend payload schema).
- **Evaluation Benchmark (`ai_backend/evaluate.py`)**: Compares an ungrounded baseline LLM prompt against Gen1Resume's RAG + Rule/NLI pipeline on unsupported claim rate, latency, and traced memory.

---

## 2. Copy-Paste Prompt for Claude / Any AI Slide Maker

Copy everything inside the block below and paste it into Claude (or Gamma / Beautiful.ai / SlidesAI / ChatGPT) to generate your presentation deck:

```text
Create a clean, academic-yet-modern presentation deck for a university Generative AI course project called **Gen1Resume** (Team: Arsal Temuri 23i-0016, Maryam Farooq 23i-3005 | Instructor: Dr. Shahela Saif | FAST-NUCES Islamabad).

Follow this EXACT slide structure and content guidelines. Keep text concise, scannable, and visual (use tables, diagrams, and callout boxes rather than walls of text).

---

### Slide 1 (1 slide): Problem Statement & Introduction
- Title: **Gen1Resume: Fact-Grounded AI Resume Tailoring**
- Subtitle: Eliminating LLM Hallucinations in Job-Specific CV Generation
- Content:
  - Students apply to varied roles (e.g., Backend Engineer vs. NLP Intern) and struggle to tailor CVs for each job description.
  - Using generic chatbots (ChatGPT) creates 4 core problems:
    1. **Hallucinated Experience**: LLMs invent metrics ("increased revenue by 30%"), tools, or leadership claims.
    2. **Repeated Manual Work**: Re-uploading CVs and re-explaining history for every application.
    3. **Opaque Job Fit**: No clear breakdown of matched vs. missing job requirements.
    4. **Privacy Risk**: Uploading personal phone/email/history to third-party chat tools.

---

### Slide 2 (1 slide): Comparison Table — Closing the Gap
- Title: **Why Existing Tools Fall Short**
- Include a clean 4-column comparison table:
  - Columns: `Capability` | `Generic Chatbots (ChatGPT)` | `Commercial Builders (Teal / Rezi)` | `Gen1Resume (Ours)`
  - Rows:
    - **Fact-ID Grounding & Lineage**: None | None | **Deterministic Fact IDs (`EXP-1-B1`)**
    - **Hallucination Detection**: None (blind trust) | None / minimal | **Python Rule Checks + DeBERTa NLI**
    - **Semantic Job Matching**: Manual prompting | Keyword matching | **SentenceTransformer Embeddings + Weighted Score**
    - **Data & Privacy**: Cloud chat history | Cloud SaaS database | **Local-first (`localStorage`), PII stripped**
    - **Cost / Accessibility**: Subscription for best models | Paid tiers | **Free / Open-source hybrid & local modes**

---

### Slide 3 (1 slide): What It Does + User Scenario
- Title: **What Gen1Resume Does**
- One-sentence summary callout:
  *"Gen1Resume is a local-first AI resume platform that turns a human-approved Master Profile into a 1-page, ATS-ready CV where every claim is retrieved via semantic RAG and verified using deterministic rules and Natural Language Inference (NLI)."*
- User Scenario (4-step visual flow):
  1. **Upload Once**: Arsal uploads his `.pdf`/`.docx` CV -> parsed locally into `PENDING` Fact IDs -> he edits & clicks **Approve**.
  2. **Paste Job Description**: Pastes an *NLP & Backend Intern* JD (+ optional focus: *"highlight my PyTorch project"*).
  3. **Match, Tailor & Audit**: Sees a **78% Match Score** (matched vs. missing skills), reviews the 1-page tailored CV in **Audit Mode** with green/amber/red claim badges.
  4. **Export**: Downloads a clean 1-page vector `.pdf` or `.docx` and saves the version snapshot.

---

### Slide 4–5 (1–2 slides): GenAI Techniques, Alternatives, Data Plan & Metrics
- Title: **Core GenAI Techniques & Why They Beat Alternatives**
- **3-Part Pipeline**:
  1. **Semantic Matching + RAG (`all-MiniLM-L6-v2`)**: Embeds approved facts and JD requirements; retrieves top-K relevant facts before generation. *Why it beats single-prompt stuffing*: catches differently worded skills (e.g., "REST APIs" <-> "FastAPI backend"), reduces prompt noise, and lowers latency.
  2. **Structured JSON Generation (Gemini 2.5 Flash in Hybrid / Ollama `qwen2.5:1.5b` in Local)**: Forces every bullet/skill to cite `source_fact_ids`. *Why it beats free-form generation*: enforces schema + provenance at generation time.
  3. **Deterministic Rules + NLI (`nli-deberta-v3-xsmall`)**: Checks numeric/metric consistency + scores `(premise=source fact, hypothesis=claim)` for entailment vs. contradiction. *Why it beats LLM-only self-checking*: fast (~100 ms/claim on CPU), reproducible, and catches subtle number/metric hallucinations.
- **Data Plan & Evaluation Metrics**:
  - **Data Plan**: Local-first Master Profile Vault (`localStorage`), built-in sample CS graduate profile, plus real student CVs and job descriptions (PII stripped).
  - **Quantitative Metrics** (`ai_backend/evaluate.py` + `18` Node + `7` Python automated tests):
    - **Factual Accuracy**: Unsupported claim rate (Baseline ungrounded LLM vs. Gen1Resume).
    - **Job Relevance**: Weighted Profile Match Score (`40% Required Tech / 25% Responsibilities / 20% Experience / 10% Preferred / 5% Education`).
    - **Document Quality**: Strict 1-page vector PDF fit + OpenXML `.docx` ATS parseability.
    - **Efficiency**: End-to-end latency & memory footprint (~500 MB local AI RAM in Hybrid mode on an 8 GB CPU-only laptop).

---

### Slide 6–7 (1–2 slides): AI-Specific System Requirements & Architecture
- Title: **System Architecture & AI Requirements**
- Architecture Diagram (left-to-right flow):
  `React 19 + Vite UI (Port 3000)` -> `Express Gateway (server.ts)` -> `Python FastAPI AI Service (Port 8000)` ->
  - `pdfplumber / python-docx` (Local Document Parsing)
  - `all-MiniLM-L6-v2` (Semantic Matching + Top-K RAG)
  - `Hybrid LLM (Gemini 2.5 Flash) / Local LLM (Ollama qwen2.5:1.5b)` (Structured JSON Tailoring)
  - `Python Rule Checks + DeBERTa-v3-xsmall NLI` (Pass 2 Factual Audit)
- AI-Specific System Requirements:
  - **Hardware-Conscious Design**: Optimized for an **8 GB RAM, Intel Core i7 7th-Gen CPU-only** laptop (`torch` CPU wheel, lazy model loading, ~500 MB RAM in Hybrid mode, ~1.6 GB in 100% Local Ollama mode).
  - **Privacy & Security**: `email` and `phone` never sent to external LLMs; `%PDF-` magic-byte checks; rate limiting; `localStorage` persistence.
  - **Configurability**: Single `.env` flag (`AI_PROVIDER=hybrid | local | gemini`).

---

### Slide 8–9 (1–2 slides): What Happens When the AI Is Wrong? (Failure Handling)
- Title: **Graceful Failure & Guardrails When the AI Is Wrong**
- Show concrete failure cases and how the system catches/recovers from them:
  1. **AI Invents a Metric or Skill** (e.g., *"Built Python dashboard"* -> *"Increased revenue by 30%"*):
     - **Python Rule Check** detects `30%` is absent from cited facts -> immediately marks claim **`UNSUPPORTED`**.
  2. **AI Exaggerates Scope / Contradicts Fact**:
     - **DeBERTa NLI Cross-Encoder** outputs high `contradiction` score -> flags **`UNSUPPORTED`** with NLI probabilities in the auditor note.
  3. **AI Cites a Nonexistent or Unapproved (`PENDING`) Fact ID**:
     - **Client-side Deterministic Validator** (`src/utils/validators.ts`) overrides AI output, demotes claim to **`UNSUPPORTED`**, and demotes ungrounded JD matches to `missing`.
  4. **AI Extraction Makes an Error**:
     - Every extracted fact starts as **`PENDING`**—nothing enters tailoring until the human edits & approves it.
  5. **User Intervention in Audit Mode**:
     - Users inspect source Fact ID lineage, edit bullets inline (with 30-step Undo/Redo), or remove flagged claims before exporting.

---

### Slide 10 (Final Slide — 4–5 Min Live Prototype Demo Script)
- Title: **Live Prototype Walkthrough (4–5 Minutes)**
- Include a 4-step demo checklist for the presenter:
  - **0:00–1:00 — Master Profile Vault**: Upload a PDF/DOCX resume (or load sample profile), show `PENDING` -> `APPROVED` human-in-the-loop gate and deterministic Fact IDs.
  - **1:00–2:15 — Job Matching & RAG Tailoring**: Paste a real Job Description + focus instruction, run tailoring, show the weighted **Profile Match Score** (`matched` vs. `missing` skills).
  - **2:15–3:30 — Audit Mode & Error Catching**: Open **Audit Mode**, click a claim to inspect its source Fact ID lineage + NLI entailment score; edit a bullet to add a fake metric (`"30%"`) and show it get flagged `UNSUPPORTED`.
  - **3:30–4:30 — 1-Page ATS Export & Version Diff**: Switch to **Clean ATS Preview**, verify the 1-page fit indicator, export `.pdf` / `.docx`, and show **Version History** side-by-side diffing.
```
++