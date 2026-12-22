# SocialPilot AI

> Autonomous AI-powered social media automation SaaS built with **React + Node.js/Express + Prisma + Redis/BullMQ + Python FastAPI + LangGraph**.

![CI](https://img.shields.io/badge/CI-GitHub%20Actions-blue)
![Stack](https://img.shields.io/badge/Stack-React%20%7C%20Express%20%7C%20FastAPI%20%7C%20LangGraph-6366f1)
![Database](https://img.shields.io/badge/Database-PostgreSQL%2016%20%2B%20Redis%207-10b981)

SocialPilot AI turns social media operations into a reliable, auditable pipeline: **Research → Strategy → Draft → Self-Review → Human Approval → Schedule → Idempotent Publish → Honest Analytics**.

---

## System Architecture

```mermaid
flowchart TD
    User["User (Browser)"] -->|"HTTPS / REST + JWT"| Client["React + Vite Frontend (Tailwind, Recharts, Zod)"]
    Client -->|"REST API (/api/*)"| Server["Node.js + Express Backend (Auth, CRUD, OAuth)"]
    Server -->|"Prisma ORM"| Postgres[("PostgreSQL 16 (App Data + Checkpoints)")]
    Server -->|"Schedule Delayed Jobs"| Redis[("Redis 7 (BullMQ)")]
    Server -->|"Internal HTTP + X-Internal-API-Key"| AIService["Python FastAPI AI Service (Pydantic)"]
    Redis -->|"Pull Due Jobs"| Worker["BullMQ Worker (Node.js)"]
    Worker -->|"Atomic Lock & Logs"| Postgres
    Worker -->|"Official APIs / Mock Adapter"| Platforms["Instagram, Facebook, LinkedIn, X"]
    AIService --> LangGraph["LangGraph Workflow (Interrupts + Checkpoints)"]
    LangGraph -->|"Persist Thread State"| Postgres
    LangGraph -->|"Structured JSON"| LLM["LLM Provider (Mock / OpenAI / Gemini / Anthropic)"]
```

## Key Engineering Highlights

- **Human-in-the-loop by design:** LangGraph `interrupt()` + persistent checkpoints pause every workflow until a human clicks **Approve**, **Reject**, or **Regenerate** — backend & worker strictly block unapproved posts.
- **3-layer duplicate-publish protection:** Deterministic BullMQ `jobId` + atomic PostgreSQL `updateMany` claim lock + unique `idempotencyKey` on `publishing_logs`.
- **Multi-tenant security:** Workspace-scoped RBAC (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`), non-member `404` isolation, bcrypt password hashing, AES-256-GCM OAuth token encryption, and `X-Internal-API-Key` protecting the AI microservice.
- **Honest data integrity:** Every publishing log and analytics metric carries `source: MOCK | LIVE_API`. Live platform adapters explicitly refuse to fake success without approved official API credentials.
- **Automated testing & CI:** **34 automated tests** across Pytest (FastAPI + LangGraph), Vitest + Supertest (Express + worker), and Vitest + React Testing Library (React UI), all wired into GitHub Actions.

## Documentation

- [System Architecture](docs/architecture.md)
- [Database Design & ERD](docs/database.md)
- [API Reference](docs/api.md)
- [Official OAuth & Platform API Setup](docs/oauth-setup.md)
- [Production Deployment Guide](docs/deployment.md)

## Repository Structure

```text
socialpilot-ai/
├── .github/workflows/ci.yml   # Parallel CI jobs for server, client & ai-service
├── docker-compose.yml         # Full 6-service local/container stack
├── docs/                      # Architecture, ERD, API, OAuth & deployment guides
├── client/                    # React + Vite + Tailwind + Recharts frontend
├── server/                    # Express API, Prisma ORM, BullMQ queue & worker
└── ai-service/                # FastAPI + Pydantic + LangGraph AI service
```

## Quick Start

### Option 1: Docker Compose (Recommended when Docker is installed)

```bash
cp .env.example .env
docker compose up --build -d
```

- Frontend: `http://localhost:8080`
- Express API: `http://localhost:5000/api/health/ready`

### Option 2: Run Services Locally

1. **PostgreSQL & Redis:** Ensure PostgreSQL 16 (`socialpilot_ai` DB) and Redis 7 are running.
2. **Express Backend (`server/`):**
   ```bash
   cd server
   cp .env.example .env
   npm install
   npx prisma migrate dev --name init
   npm run prisma:seed
   npm run dev        # API on :5000
   npm run worker     # BullMQ worker (separate terminal)
   ```
3. **FastAPI AI Service (`ai-service/`):**
   ```bash
   cd ai-service
   cp .env.example .env
   python3 -m venv .venv && source .venv/bin/activate
   pip install -e ".[dev]"
   uvicorn app.main:app --reload --port 8001
   ```
4. **React Frontend (`client/`):**
   ```bash
   cd client
   cp .env.example .env
   npm install
   npm run dev        # UI on :5173
   ```

Demo seeded credentials (local dev only): `demo@socialpilot.dev` / `DemoPass123!`

## Running Tests & Linting

```bash
# Express Server + Worker (21 tests)
cd server && npm test

# React Client (3 tests + production build)
cd client && npm test && npm run build

# Python AI Service (10 tests + Ruff)
cd ai-service && .venv/bin/ruff check . && .venv/bin/pytest -v
```

## Project Roadmap (All 20 Phases Complete!)

- [x] Phase 1: Requirements and system architecture
- [x] Phase 2: GitHub repository and project setup
- [x] Phase 3: PostgreSQL database and Prisma schema
- [x] Phase 4: Express backend setup
- [x] Phase 5: JWT authentication and workspaces
- [x] Phase 6: React frontend setup
- [x] Phase 7: Dashboard UI
- [x] Phase 8: Content management APIs & editor
- [x] Phase 9: Python FastAPI AI service
- [x] Phase 10: Structured LLM integration
- [x] Phase 11: LangGraph multi-agent workflow
- [x] Phase 12: Human-in-the-loop approval queue
- [x] Phase 13: Redis + BullMQ content calendar scheduling
- [x] Phase 14: Social media OAuth integrations
- [x] Phase 15: Automated publishing worker
- [x] Phase 16: Analytics dashboard
- [x] Phase 17: Testing and security audit
- [x] Phase 18: Dockerization
- [x] Phase 19: Deployment & CI
- [x] Phase 20: Documentation and portfolio polish

## Screenshots Checklist (Add before sharing on GitHub)

- [ ] `docs/screenshots/landing.png` — Landing page (light & dark mode)
- [ ] `docs/screenshots/dashboard.png` — Live KPI dashboard
- [ ] `docs/screenshots/generator.png` — AI Content Generator output
- [ ] `docs/screenshots/approvals.png` — Human-in-the-loop Approval Queue
- [ ] `docs/screenshots/calendar.png` — Content Calendar queue
- [ ] `docs/screenshots/analytics.png` — Recharts platform breakdown

## Future Improvements

- Complete live OAuth 2.0 callback endpoints & token refresh schedulers after Meta/LinkedIn/X app approvals.
- Upgrade JWT storage to `HttpOnly; Secure; SameSite` cookies with Redis `jti` revocation blocklist.
- Add route-level code splitting (`React.lazy`) to shrink the initial frontend bundle below 500 kB.
- Add real-time workflow progress streaming over Server-Sent Events (SSE).
