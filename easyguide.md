# Gen1Resume — Super Easy Guide (Explained Simply!)

Imagine you are applying for two different part-time jobs or internships:
1. One is for a **Game / App Coding** team.
2. One is for a **Data & Charts** team.

If you ask a normal AI chatbot (like ChatGPT) to rewrite your resume for you, it sometimes **makes things up** to sound impressive—like saying *"I led a team of 10 people and boosted sales by 30%"* when you really just built a school project by yourself!

**Gen1Resume** solves this problem. Think of it like a **strict, honest resume assistant** that is only allowed to use **verified building blocks** from your real life—and has a **fact-checker** double-check every single sentence before you download it.

---

## The Whole System in One Picture

```mermaid
flowchart TD
    User["1. You in Your Browser<br/>(React App on Port 3000)"] -->|"Uploads PDF / DOCX / Text"| Gatekeeper["2. Express Bridge<br/>(server.ts)"]
    Gatekeeper -->|"Sends to Python Brain"| Parser["3. File Reader<br/>(pdfplumber / python-docx)"]
    Parser -->|"Breaks resume into Fact Cards"| Vault["4. Your Fact Vault<br/>(You click Approve on real facts)"]
    Vault -->|"You paste a Job Description"| Matcher["5. Smart Finder / RAG<br/>(all-MiniLM-L6-v2)"]
    Matcher -->|"Picks best matching Fact Cards"| Writer["6. Resume Writer AI<br/>(Gemini or Local Ollama)"]
    Writer -->|"Drafts 1-page CV with Fact IDs"| Checker["7. Two-Step Fact Checker<br/>(Number Rules + DeBERTa NLI)"]
    Checker -->|"Green / Yellow / Red Badges"| User
    User -->|"Downloads 1-page PDF or Word"| Export["8. Clean Resume File"]
```

---

## How It Works: Step by Step (Like a Kitchen!)

Think of Gen1Resume like a **restaurant kitchen** where nobody is allowed to lie about the ingredients:

### Step 1: Reading Your Old Resume (The Prep Cook)
- You upload your `.pdf` or `.docx` resume (or paste text).
- Our Python file reader (`pdfplumber` for PDF, `python-docx` for Word) reads the words right on your computer.
- It turns your resume into small **Fact Cards**, each with its own ID tag—like `EXP-1-B1` (Experience) or `SKL-01` (Skill).

### Step 2: You Are the Boss (The Approval Gate)
- Every new Fact Card starts as **Pending** (waiting for you).
- You check them, fix any typos, and click **Approve**.
- **Rule #1**: If you don't approve a card, the AI is **never allowed** to use it.
- **Privacy bonus**: Your phone number and email stay safely in your browser and are **never sent** to the AI.

### Step 3: Finding the Best Matching Facts (The Smart Librarian — Embeddings & RAG)
- You paste a **Job Description** (what the company is looking for).
- Our local AI model (`all-MiniLM-L6-v2`) turns every job requirement and every approved Fact Card into a list of numbers (called an **embedding**).
- Why numbers? Because numbers let the computer measure **meaning**, not just exact words! For example, it knows *"built a web API"* and *"backend server programming"* mean almost the same thing.
- It gives you a **Match Score** (like `75%`) showing which skills you have and which ones are missing.
- Then **RAG** (which stands for *Retrieval-Augmented Generation*—a fancy way of saying *"look up the best notes before writing"*) grabs only the most relevant Fact Cards for that job.

### Step 4: Writing the 1-Page Resume (The Writer)
- The Writer AI (`Gemini 2.5 Flash` in hybrid mode, or `Ollama qwen2.5:1.5b` if 100% offline) takes **only** those selected Fact Cards and rewrites them neatly to fit on **1 page**.
- Every single bullet point it writes must carry a **citation tag** pointing back to the Fact Card ID it came from (like `[EXP-1-B1]`).

### Step 5: Catching Lies (The Strict Fact Checker — Rules + NLI)
Even good AI writers can slip up. So **after** the Writer finishes, a completely separate **Fact Checker** inspects every sentence:
1. **Number & ID Rule Check (Python Rules)**:
   - Did the AI write `"30%"` or `"2025"` when that number wasn't in your Fact Card? **Caught immediately!**
   - Did the AI cite a fake Fact ID? **Caught immediately!**
2. **Meaning Check (`DeBERTa` NLI Model)**:
   - **NLI** (*Natural Language Inference*) reads your original Fact Card and the AI's new sentence side by side and asks: *"Does the original fact actually prove this sentence is true?"*
   - It gives every sentence a clear badge:
     - **Verified (Green)**: 100% backed by your facts.
     - **Paraphrased (Yellow)**: Reworded nicely without changing the truth.
     - **Unsupported (Red)**: The AI exaggerated or added something not in your Fact Card—so you can edit or delete it!

### Step 6: Downloading Your Resume
- Once everything looks good, you click export to get a clean, **1-page PDF** or **Microsoft Word (`.docx`)** file—ready to send to employers!

---

## Quick Glossary (Big Words Made Simple)

| Big Word | Simple Meaning |
| --- | --- |
| **Master Profile Vault** | Your personal box of approved Fact Cards stored safely in your browser. |
| **Embeddings** | Turning sentences into number lists so the computer can tell when two different sentences mean the same thing. |
| **RAG** | Looking up only the most useful Fact Cards *before* asking the AI to write. |
| **NLI (Natural Language Inference)** | A smaller, fast AI judge that checks if Sentence B is actually true based on Sentence A. |
| **Hybrid Mode** | Heavy lifting (reading files, RAG matching, rule & NLI fact-checking) runs on your laptop (~500 MB RAM), while only the writing step uses the fast cloud API. |
| **Local Mode** | Everything runs 100% on your laptop using Ollama—no internet or API key needed. |
