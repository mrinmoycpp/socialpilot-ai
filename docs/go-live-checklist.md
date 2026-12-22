# Go-Live Checklist — Running SocialPilot AI on a Public Website

SocialPilot AI includes everything needed to deploy publicly via **Render** (zero server management) or **any Linux VPS + domain with automatic HTTPS**.

## Option A: One-Click Cloud Hosting (Render Blueprint)

1. Push `socialpilot-ai/` to a GitHub repository.
2. Open [Render](https://render.com) → **New → Blueprint** → select your repo (`render.yaml`).
3. Fill in the prompted secrets:
   - `TOKEN_ENCRYPTION_KEY`: generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
   - `CLIENT_ORIGIN`: your static frontend URL (e.g. `https://socialpilot-client.onrender.com`)
   - `VITE_API_BASE_URL`: your API URL + `/api` (e.g. `https://socialpilot-server.onrender.com/api`)
   - Optional: set `LLM_PROVIDER=openai` (or `gemini`/`anthropic`) + its API key.
4. Render automatically runs `prisma migrate deploy` (applying `prisma/migrations/0001_init/migration.sql`) and starts PostgreSQL, Redis, `ai-service` (private), `server`, `worker`, and `client`.

## Option B: Single VPS with Automatic HTTPS (Caddy + Docker)

1. Point your domain's DNS `A` record (e.g. `app.yourdomain.com`) to your VPS IP.
2. On the VPS (Ubuntu 24.04 with Docker installed):
   ```bash
   git clone https://github.com/<you>/socialpilot-ai.git && cd socialpilot-ai
   cp .env.example .env
   ```
3. Set strong production values in `.env`:
   - `DOMAIN=app.yourdomain.com`
   - `POSTGRES_USER`, `POSTGRES_PASSWORD`
   - `JWT_SECRET`, `INTERNAL_API_KEY`, `TOKEN_ENCRYPTION_KEY` (64 hex chars)
   - `LLM_PROVIDER` + matching API key *(or leave `mock` while testing)*
4. Launch:
   ```bash
   docker compose -f docker-compose.prod.yml up --build -d
   ```
   Caddy automatically provisions and renews **Let's Encrypt TLS** on port 443. Only ports `80` and `443` are exposed publicly — Postgres, Redis, FastAPI, Express, and Worker stay strictly private!

## External Requirements Only You Can Supply

- **Domain / Hosting Account:** A Render/Vercel/VPS account (and optional custom domain).
- **Live AI API Key:** Set `LLM_PROVIDER` + key for real LLM output (otherwise the app clearly labels outputs `MOCK`).
- **Official Social Platform App Approvals:** Keep `PUBLISHING_MODE=mock` until you complete Meta / LinkedIn / X developer app review and wire your OAuth client IDs/secrets (see `docs/oauth-setup.md`).
