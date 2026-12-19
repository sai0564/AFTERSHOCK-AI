# AFTERSHOCK AI — Enterprise Operational Memory & Recovery Intelligence

Built for **Hack With Hyderabad 4.0**.

AFTERSHOCK AI is a multi-agent incident commander with persistent operational memory powered by **Hindsight**, **Groq** tool-calling/vision inference, a **FastAPI** modular monolith backend with a controlled infrastructure simulation, and a **Next.js** command center featuring **voice**, **camera capture**, and **file/log evidence** workflows.

## Architecture

- **Backend (`backend/app/`)**: FastAPI + Pydantic + SQLite + controlled infrastructure simulation + 7 specialized callable agents + Incident Commander Orchestrator + SSE live stream.
  - `agents/intake.py` — Incident Intake Agent (text, voice transcript, logs, screenshots/camera via Groq Vision)
  - `agents/evidence.py` — Evidence Analysis Agent (separates observed facts from assumptions & missing evidence)
  - `agents/dependency.py` — Dependency Investigation Agent (graph traversal & blast radius)
  - `agents/memory_agent.py` — Operational Memory Agent (**Hindsight** recall & reflect)
  - `agents/root_cause.py` — Root Cause Investigation Agent (ranked hypotheses with confidence & uncertainty)
  - `agents/recovery.py` — Recovery Intelligence Agent (safe remediation avoiding previously failed fixes, human-gated)
  - `agents/learning.py` — Learning & Postmortem Agent (postmortem generation + **Hindsight** retain)
  - `agents/orchestrator.py` — Incident Commander Orchestrator (parallel stage execution, chat Q&A, SSE events)
- **Frontend (`frontend/src/`)**: Next.js 15 + TypeScript + Tailwind CSS + `@xyflow/react` + `recharts`.

## Quick Start

1. Copy `.env.example` to `.env` and add your `GROQ_API_KEY` (or enter it in the UI **Configure** dialog).
2. Start the backend:
   ```powershell
   .\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload
   ```
3. Start the frontend:
   ```powershell
   cd frontend
   npm run dev
   ```
4. Open http://localhost:3000.
