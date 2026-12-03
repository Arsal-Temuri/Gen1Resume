# Gen1Resume — Deep Dive: Embeddings, Chunking & RAG Pipeline

This document covers every technical detail of how **embeddings**, **chunking**, **semantic job matching**, **RAG retrieval**, and **vector computation** work in Gen1Resume ([ai_backend/rag_matcher.py](file:///c:/Users/LENOVO/Downloads/Gen1Resume-main/Gen1Resume-main/ai_backend/rag_matcher.py)), along with the exact math, thresholds, and rationale for every model and design choice.

---

## 1. Embedding Model Specification

- **Model ID**: `sentence-transformers/all-MiniLM-L6-v2` (configurable via `EMBEDDING_MODEL` in `.env`)
- **Library**: `sentence-transformers` running on `torch` CPU (`device="cpu"`)
- **Architecture**: 6-layer MiniLM (distilled BERT-style bi-encoder trained on >1B sentence pairs with contrastive learning)
- **Embedding Dimension**: `384` floating-point values per vector
- **Max Input Sequence Length**: `256` word-piece tokens (resume bullets and JD requirements are typically 5–40 tokens, so truncation never occurs)
- **Disk & RAM Footprint**: ~90 MB model weights; ~250 MB RAM when loaded
- **Lifecycle**: Lazy-loaded once via `get_embedder()` on the first `/tailor` request (when `PRELOAD_MODELS=false`, the default) and cached in `_embedder` for subsequent requests.

---

## 2. Chunking Strategy: Atomic Fact-ID Chunking

Standard document RAG splits raw PDFs into fixed-size character/token windows (e.g., 500 characters with 50-character overlap). **Gen1Resume intentionally rejects fixed-size chunking** in favor of **atomic, human-approved Fact-ID chunking**.

### How Chunks Are Created
1. When a resume is imported (`.pdf` via `pdfplumber`, `.docx` via `python-docx`, or pasted text), `extract_resume_structured()` extracts structured sections.
2. `src/utils/factIds.ts` assigns each atomic unit a **deterministic Fact ID**:
   - `EXP-1-B1`, `EXP-1-B2` — individual experience bullets
   - `PRJ-1-B1`, `PRJ-1-B2` — individual project bullets
   - `EDU-1` — education record
   - `SKL-01`, `SKL-02` — individual skills
   - `CRD-01` — certifications, awards, or languages
3. Every chunk starts as `PENDING`. Only chunks marked `APPROVED` by the user are included in `approvedFactIndex` by `buildApprovedProfilePayload()` (with private `email` and `phone` stripped).
4. In `ai_backend/rag_matcher.py`, `extract_approved_fact_records()` flattens `approvedFactIndex` into uniform records:
   ```python
   {
       "factId": str(item.get("fact_id") or fact_id),
       "factType": str(item.get("section") or item.get("factType") or "").upper(),
       "parentId": str(item.get("parent_id") or item.get("parentId") or ""),
       "text": str(item.get("content") or item.get("text") or "").strip(),
   }
   ```

### Why Atomic Fact-ID Chunking Beats Fixed-Size Chunking
- **Zero Mid-Sentence Cuts**: Fixed-size windows split bullets across chunks and mix unrelated roles/dates together.
- **Exact Provenance**: Every retrieved chunk has a 1-to-1 `factId`. The generator LLM cites exact `source_fact_ids`, and the NLI verifier checks each generated claim against the exact source text of those IDs.
- **Access Control**: `PENDING` and `REJECTED` facts are excluded *before* embedding—making it impossible for unapproved data to be retrieved by RAG.

---

## 3. Vector Math & Hybrid Similarity Scoring

### L2-Normalized Cosine Similarity (`_cosine_sim_matrix`)
Given embedding matrix $A \in \mathbb{R}^{M \times 384}$ (requirements or query) and $B \in \mathbb{R}^{N \times 384}$ (approved facts):
1. Each row is L2-normalized (clamped at `1e-9` to prevent division by zero):
   $$\hat{a}_i = \frac{a_i}{\max(\|a_i\|_2, 10^{-9})}, \quad \hat{b}_j = \frac{b_j}{\max(\|b_j\|_2, 10^{-9})}$$
2. Cosine similarity for all pairs is computed in a single matrix multiplication:
   $$S = \hat{A} \hat{B}^\top \in [-1, 1]^{M \times N}$$

### Hybrid Lexical Bonus (`_tokenize_keywords`)
Dense embeddings capture semantics (e.g., *"built backend endpoints"* $\leftrightarrow$ *"REST API development"*), but short technical acronyms (`SQL`, `NLP`, `C++`, `AWS`, `Go`) can lose precision in 384-d space.

To solve this, `semantic_match_requirements()` extracts lowercase alphanumeric/symbol tokens (`[a-z0-9\+\#\.]{2,}`) and computes:
$$\text{overlap}_{i,j} = \frac{|\text{tokens}(req_i) \cap \text{tokens}(fact_j)|}{\max(|\text{tokens}(req_i)|, 1)}$$

Then blends semantic similarity and lexical overlap:
$$\text{blended}_{i,j} = 0.78 \times \text{cosine}_{i,j} + 0.22 \times \text{overlap}_{i,j}$$

---

## 4. Semantic Job Matching (`semantic_match_requirements`)

1. `extract_jd_requirements()` extracts 8–16 atomic requirements from the Job Description, each with a `category` and `importance` (`required` | `preferred`).
2. Each requirement is scored against all approved facts using the blended score above and sorted descending.
3. **Classification Thresholds** (applied to `best_blended`):
   - `best_blended >= 0.56` → **`matched`**
   - `0.36 <= best_blended < 0.56` → **`partially_matched`**
   - `best_blended < 0.36` → **`missing`** (`supporting_fact_ids = []`)
4. **Supporting Fact Attachment**:
   - For `matched`: attaches up to top `3` facts with `blended >= 0.34` (or at least the #1 best fact).
   - For `partially_matched`: attaches up to top `3` facts with `blended >= 0.28` (or at least the #1 best fact).
   - Attaches a transparent `rationale` string showing the exact semantic and blended scores plus cited Fact IDs.
5. **Downstream Deterministic Scoring** (`src/services/scoringService.ts`):
   - TypeScript recomputes the weighted Profile Match Score (`40%` Required Technical Skills, `25%` Relevant Responsibilities, `20%` Experience Alignment, `10%` Preferred Skills, `5%` Education & Domain) and verifies every cited `supporting_fact_id` is `APPROVED`.

---

## 5. RAG Evidence Retrieval (`retrieve_relevant_facts_rag`)

Before Pass 1 resume generation, `retrieve_relevant_facts_rag()` prunes large profiles so the LLM receives only high-signal, relevant evidence:

1. **Short-Circuit for Small Profiles**: If `len(records) <= top_k_per_section * 2` (default `24` facts), all approved facts are passed through without pruning.
2. **Focus-Boosted Query**:
   - Base query = `job_description`.
   - If `focusDirective` is provided (e.g., *"focus on my PyTorch NLP project"*), the query is constructed as:
     ```python
     query = f"{focus_directive.strip()}\n{focus_directive.strip()}\n{job_description}"
     ```
     Repeating `focusDirective` biases the query vector toward the user's explicit priority.
3. **Section-Aware Top-K Filtering**:
   - **`EDUCATION`**: Always kept (`100%` retained) so academic credentials are never dropped.
   - **`SKILL` / `SKILLS`**: Ranked by cosine similarity; top `20` kept.
   - **`EXPERIENCE` / `PROJECTS` / `CREDENTIALS`**: Ranked by cosine similarity; top `top_k_per_section` (`12`) kept per section.
4. Returns a pruned `approvedProfile` containing only the selected `approvedFactIndex` entries, which is then passed to `generate_grounded_resume()`.

---

## 6. Vector Storage: Why On-the-Fly NumPy Instead of a Vector DB

- **Current Implementation**: Embeddings are computed in-memory per `/tailor` request using `numpy` arrays (`O(N)` dot product). For a typical student/professional resume (20–100 facts), encoding + cosine similarity takes **< 50 ms** on CPU.
- **Why No Vector DB (ChromaDB / FAISS / Pinecone)**:
  1. **Scale**: A single user's Master Profile has dozens of facts, not millions of documents.
  2. **Zero Sync Bugs**: Facts are stored in browser `localStorage` and toggled between `PENDING` and `APPROVED` frequently; on-the-fly embedding guarantees the vector index is never stale.
  3. **Hardware Budget**: Saves extra background processes and RAM on an 8 GB laptop.

---

## 7. Tradeoff Summary: Why These Choices Beat Alternatives

| Decision | Chosen | Rejected Alternatives & Reasons |
| --- | --- | --- |
| **Embedding Model** | `all-MiniLM-L6-v2` (384-d, ~90 MB) | **`bge-large-en` / `e5-large` (1024-d, ~1.3 GB)**: Too heavy/slow for 8 GB CPU-only laptops; overkill for short resume bullets.<br>**Cloud Embeddings (OpenAI / Gemini)**: Sends profile facts over the network just for matching, hurting local-first privacy. |
| **Chunking** | Atomic Fact-ID chunks (`EXP-1-B1`, `SKL-01`) | **Fixed-size 500-char / sliding windows**: Splits bullets mid-sentence, mixes roles, and breaks Fact-ID provenance for NLI auditing. |
| **Scoring Formula** | `0.78 * cosine + 0.22 * token_overlap` | **Pure TF-IDF / BM25**: Misses paraphrases/synonyms.<br>**Pure Cosine**: Can under-score short exact tech acronyms (`SQL`, `NLP`, `C++`). |
| **Vector Store** | In-memory NumPy matrix multiply | **Chroma / FAISS / Pinecone**: Unnecessary overhead for < 200 facts and risks stale `PENDING`/`APPROVED` state. |
