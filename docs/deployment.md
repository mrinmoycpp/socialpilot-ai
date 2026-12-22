# Deployment Guide — SocialPilot AI

## Production Topology

Deploy each component independently while keeping `ai-service`, `postgres`, and `redis` **private** (not exposed to the public internet):

| Component | Recommended Managed Option | Notes |
|---|---|---|
| `client/` | Vercel / Netlify / Cloudflare Pages | Set build env `VITE_API_BASE_URL=https://api.yourdomain.com/api`. |
| `server/` | Railway / Render / Fly.io / AWS ECS | Expose HTTPS only. Runs `npx prisma migrate deploy` on boot or release step. |
| `worker/` | Same image as `server/` | Command: `node src/workers/publishWorker.js`. No public HTTP port needed. |
| `ai-service/` | Private service on same VPC/project | Reachable only by `server/` via private DNS + `X-Internal-API-Key`. |
| PostgreSQL 16 | Managed Postgres (Neon / Supabase / RDS / Render) | Enable automated daily backups and TLS (`?sslmode=require`). |
| Redis 7 | Managed Redis (Upstash / Redis Cloud / Render) | Enable persistence (`AOF`) so BullMQ delayed jobs survive restarts. |

## Generating Production Secrets

```bash
# JWT_SECRET (64 hex chars)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# TOKEN_ENCRYPTION_KEY (64 hex chars = 32 bytes for AES-256-GCM)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# INTERNAL_API_KEY (shared between server and ai-service)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Required Production Environment Variables

- **`server`:** `NODE_ENV=production`, `DATABASE_URL`, `REDIS_URL`, `CLIENT_ORIGIN=https://app.yourdomain.com`, `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY`, `AI_SERVICE_URL` (private URL), `INTERNAL_API_KEY`, `PUBLISHING_MODE=mock` *(switch to `live` only after official OAuth approvals)*.
- **`worker`:** `NODE_ENV=production`, `DATABASE_URL`, `REDIS_URL`, `TOKEN_ENCRYPTION_KEY`, `PUBLISHING_MODE`.
- **`ai-service`:** `APP_ENV=production`, `INTERNAL_API_KEY`, `DATABASE_URL`, `USE_POSTGRES_CHECKPOINTER=true`, `LLM_PROVIDER=openai|gemini|anthropic`, plus the matching provider API key.
- **`client`:** `VITE_API_BASE_URL=https://api.yourdomain.com/api` *(never place secrets here!)*.

## Database Migrations & Checkpoints

1. Run Prisma migrations as a release/startup step (never `migrate dev` in production):
   ```bash
   npx prisma migrate deploy
   ```
2. Install PostgreSQL checkpoint extras in `ai-service` when enabling `USE_POSTGRES_CHECKPOINTER=true`:
   ```bash
   pip install -e ".[postgres]"
   ```

## Monitoring & Operations Checklist

- Configure uptime checks against `GET /api/health/live` and `GET /api/health/ready`.
- Ship structured JSON logs from Pino (`server`/`worker`) and FastAPI (`ai-service`) to your log aggregator (Datadog, Grafana Loki, Better Stack, or cloud logs).
- Alert on elevated `5xx` responses, failed BullMQ jobs, and `publishing_logs.status = 'FAILED'`.
- Run `npm audit --omit=dev` periodically and rotate secrets if exposed.
