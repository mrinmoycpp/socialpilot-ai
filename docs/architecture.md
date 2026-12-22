# SocialPilot AI — System Architecture

## Service Boundaries

1. **`client/` (React + Vite + Tailwind CSS)**
   - Single-page application for end users.
   - Communicates exclusively with `server/` via REST + JWT.
   - Never accesses PostgreSQL, Redis, LLM keys, or `ai-service/` directly.

2. **`server/` (Node.js + Express + Prisma + BullMQ)**
   - Owns authentication, RBAC, workspace isolation, content lifecycle, OAuth 2.0 integrations, analytics aggregation, and job scheduling.
   - Hosts both the HTTP API (`src/server.js`) and the background publishing worker (`src/workers/publishWorker.js`).
   - Acts as an authenticated gateway to `ai-service/`.

3. **`ai-service/` (Python + FastAPI + LangGraph + Pydantic)**
   - Internal-only microservice invoked by `server/` with `X-Internal-API-Key`.
   - Generates structured social media content and orchestrates multi-step LangGraph workflows (`research -> strategy -> generate -> review -> human_approval interrupt`).
   - Persists graph checkpoints in PostgreSQL so interrupted workflows survive restarts.

4. **Infrastructure**
   - **PostgreSQL 16:** Relational system of record (app tables + LangGraph checkpoints).
   - **Redis:** Backing store for BullMQ delayed jobs, retries, and rate-limit state.

## Diagram

```mermaid
flowchart TD
    User["User (Browser)"] -->|"HTTPS / REST + JWT"| Client["React + Vite Frontend"]
    Client -->|"REST API (/api/*)"| Server["Node.js + Express Backend"]
    Server -->|"Prisma ORM"| Postgres[("PostgreSQL 16")]
    Server -->|"Schedule Delayed Jobs"| Redis[("Redis")]
    Server -->|"Internal HTTP + X-Internal-API-Key"| AIService["FastAPI AI Service"]
    Redis -->|"Pull Due Jobs"| Worker["BullMQ Worker"]
    Worker -->|"Atomic Lock & Log"| Postgres
    Worker -->|"Official APIs / Mock Adapter"| Platforms["Instagram, Facebook, LinkedIn, X"]
    AIService --> LangGraph["LangGraph Workflow"]
    LangGraph -->|"Save/Resume Checkpoints"| Postgres
    LangGraph -->|"Structured Output"| LLM["LLM Provider"]
```
