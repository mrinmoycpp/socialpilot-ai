# Deploy SocialPilot AI on Render (Gemini + Mock Publishing)

This guide matches your pre-configured [render.yaml](../render.yaml) Blueprint.

## Step 1: Push to GitHub

```bash
cd "socialpilot-ai"
git add .
git commit -m "chore: configure Render Blueprint with Gemini and Postgres checkpointer"
git remote add origin https://github.com/<your-username>/socialpilot-ai.git
git push -u origin main
```

## Step 2: Generate Your AES-256 Encryption Key

Run this once locally and copy the 64-character hex output:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Step 3: Import the Blueprint in Render

1. Sign in to [Render](https://render.com) → **New** → **Blueprint**.
2. Connect your `socialpilot-ai` GitHub repository.
3. Render detects `render.yaml` and creates:
   - `socialpilot-postgres` (PostgreSQL 16)
   - `socialpilot-redis` (Redis key-value store)
   - `socialpilot-ai-service` (private FastAPI + LangGraph + PostgreSQL checkpoints)
   - `socialpilot-server` (Express API; auto-runs `prisma migrate deploy`)
   - `socialpilot-worker` (BullMQ background publisher in `mock` mode)
   - `socialpilot-client` (static React + Vite site)
4. When Render prompts for `sync: false` variables, enter:
   - `GEMINI_API_KEY`: your Google AI Studio key *(never commit this to Git)*
   - `TOKEN_ENCRYPTION_KEY`: the 64-hex-char string from Step 2
   - `CLIENT_ORIGIN`: `https://socialpilot-client.onrender.com` *(exact URL shown by Render for your static site, no trailing slash)*
   - `VITE_API_BASE_URL`: `https://socialpilot-server.onrender.com/api` *(exact server URL + `/api`)*
5. Click **Apply** and wait for all services to turn green. *(If `socialpilot-client` built before you knew the final server URL, update `VITE_API_BASE_URL` and trigger **Manual Deploy → Deploy latest commit**.)*

## Step 4: Post-Deploy Smoke Test (5 Checks)

1. Open `https://<your-server>.onrender.com/api/health/ready` → expect `200 OK` with both `"database": {"status": "ok"}` and `"redis": {"status": "ok"}`.
2. Open `https://<your-client>.onrender.com` → register a new account.
3. Go to **AI Generator** → generate a LinkedIn draft → verify badge shows **`LIVE (gemini)`** (not `MOCK`).
4. Go to **Approval Queue** → **Approve** the draft.
5. Go to **Connected Accounts** → connect a mock LinkedIn account → go to **Calendar** → schedule the approved post **2 minutes in the future** → wait 2 minutes and verify **Dashboard** shows `Published Posts: 1`!

## Notes

- **Security:** `socialpilot-ai-service` is a Render `pserv` (private service) — unreachable from the public internet.
- **Checkpoints:** `ai-service/Dockerfile` installs `.[postgres]` so LangGraph `interrupt()` approvals persist across restarts in PostgreSQL.
- **Switching Gemini models:** Update `GEMINI_MODEL` in Render Dashboard without editing code.
- **Scaling later:** When scaling `socialpilot-server` beyond 1 web instance, swap `express-rate-limit` to a Redis store (`rate-limit-redis`).
