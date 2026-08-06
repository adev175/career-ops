<!--
ANONYMIZED DEMO CV — not a real person, not a real employment record.

Shaped after a realistic AI/ML engineer targeting Tokyo so the Mercari crawl
demo has something meaningful to rank against. Name, contact details, exact
address, employer, and all client/product names are redacted or generalized.
The technical substance is what the demo needs; none of it identifies anyone.

Your real CV belongs at cv.md in the repo root, which is gitignored.
-->

# Demo Candidate — AI/ML Engineer

📍 Greater Tokyo area, Japan · ✉️ demo.candidate@example.invalid

---

## Summary

AI/ML Engineer at a Japanese IT services company, building and shipping production
LLM systems for enterprise clients in a regulated domain. Focus areas:
retrieval-augmented generation at production quality (hybrid search, reranking,
citation grounding, eval harnesses), speech/audio ML pipelines, and agentic
assistants embedded in existing SaaS products. Bilingual delivery environment —
documentation and client communication in Japanese, engineering in English.

**Experience:** ~4 years total, ~3 years focused on AI/ML.

---

## Core Stack

| Area | Tools |
|---|---|
| Language / API | Python, FastAPI, Pydantic, uv, Celery |
| LLM / RAG | LangChain, sentence-transformers, cross-encoder reranking, RAGAS, DeepEval, Anthropic Claude, OpenAI |
| Vector / Data | Qdrant, LanceDB, PostgreSQL (window functions, CTEs), Redis |
| Speech / Audio | faster-whisper, pyannote (speaker diarization), Whisper STT, glossary injection |
| Infra / Deploy | Podman, on-prem deployment, WSL2, Tailscale, AWS Bedrock / S3 Vectors |
| Frontend (working knowledge) | React |

---

## Selected Work

*Client and product names are withheld; the engineering is described as delivered.*

### Agentic RAG assistant embedded in a commercial SaaS product (in production)
- Built and shipped a RAG Q&A chatbot inside an existing enterprise SaaS product.
- Answers grounded in product manuals with page-level source citations.
- Extended toward agentic capabilities: booking flows, resource scheduling, image
  viewing, and clickable answers that auto-navigate the host UI.
- Chat surface exposes tool calls and reasoning duration transparently.

### Production RAG pipeline & evaluation tooling
- Hybrid retrieval (dense + sparse) with cross-encoder reranking to lift top-10 precision.
- Chunking tuned at ~500 tokens with overlap; query expansion for recall; metadata
  filtering for scoped search.
- Citation grounding to suppress hallucination.
- Eval harness of 50+ golden test cases using RAGAS / DeepEval, including a custom
  loader for Japanese Excel exports with merged multi-row cells.

### Computer-vision system for a Japanese enterprise client
- Age prediction from imagery, multi-class classification, and treatment simulation.
- Two-branch classification pipeline with inpainting to handle missing features.
- Authored the AI risk register and bilingual meeting minutes (JA for client,
  native language for the internal team).

### Speech-to-structured-record assistant
- Converts spoken professional consultations into structured records.
- Stack: FastAPI + Celery + React + PostgreSQL + Redis; Whisper for STT, Claude for generation.
- On-premises deployment (no cloud) via Podman image save/load, driven by data-residency
  constraints.

---

## Languages

- Native-level: one Asian language other than Japanese
- **Japanese** — business level (JLPT N2, N1 track)
- **English** — working proficiency (technical documentation and code)

## Certifications (in progress)

- AWS AIF-C01 → AIP-C01 · NVIDIA NCA-GENL (planned)
