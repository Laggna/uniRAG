# SSU Institutional AI Knowledge Assistant

Local-first **Retrieval-Augmented Generation (RAG)** chatbot that answers questions about university documents (fees, attendance, admissions, hostel rules…) with **source citations and confidence scores**. No cloud APIs — embeddings and the LLM run on the host machine.

> Final-year project, Faculty of Engineering & Technology, Sri Sri University, Cuttack.

## Features
- Semantic search (sentence-transformers `all-MiniLM-L6-v2`, 384-dim) + cosine similarity
- Grounded generation via Ollama `llama3.2:1b` (temperature 0.2), conversation memory (last 20 turns)
- Hallucination guard: similarity threshold (< 0.1 → no LLM call), strict prompt, "could not be verified" fallback
- Per-answer source panel, confidence bar, stop-generation button
- Admin dashboard: token-protected upload (PDF / DOCX / TXT / PPTX), delete, reindex
- Light / dark / system theme, persistent chat history

## Architecture
```mermaid
flowchart LR
  U[React + Vite UI] -->|/api| F[FastAPI]
  F --> R[RAG service]
  R --> V[(numpy vector store)]
  R --> E[sentence-transformers]
  R --> O[Ollama llama3.2:1b]
  A[Admin upload] --> P[Document processor: extract → chunk → embed] --> V
```

**Query path:** embed question → top-k cosine search → threshold check → build context prompt → Ollama → answer + sources + confidence.
**Confidence** = `min(0.92, top_score × 0.95)` — measures *retrieval* quality, not answer correctness.

## Run locally
Prereqs: Python 3.10+, Node 18+, [Ollama](https://ollama.com) with `ollama pull llama3.2:1b`.

```bash
# backend
cd backend
python -m venv venv && venv\\Scripts\\activate      # Windows
pip install -r requirements.txt python-pptx
cp ../.env.example .env                           # set ADMIN_TOKEN
python main.py                                    # http://localhost:8001

# frontend
cd frontend
npm install && npm run dev                        # http://localhost:3000
```
Seed sample documents: `python seed_ssu_all.py`. Admin UI: `/admin`.

## API
| Method | Route | Auth |
|---|---|---|
| POST | `/api/ask_question` | – |
| GET | `/api/documents` | – |
| POST | `/api/upload_document` | Bearer |
| DELETE | `/api/documents/{id}` | Bearer |
| POST | `/api/reindex_documents` | Bearer |
| GET | `/api/verify_admin` | Bearer |
| GET | `/api/health` | – |

## Known limitations / roadmap
numpy brute-force store (→ ChromaDB/pgvector) · 1B model (→ 8B) · no re-ranking (→ cross-encoder) · static bearer token (→ JWT + roles) · in-memory chat history (→ Postgres) · synchronous ingestion (→ Celery/Redis queue).

## Team
Laggna Mishra · Nikhil Raj · Pragnya Priyadarshini · Roshni Biswal — Guide: Dr. Tishya Manna
