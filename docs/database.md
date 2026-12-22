# Database Design — SocialPilot AI

PostgreSQL 16 managed by **Prisma ORM** ([schema.prisma](../server/prisma/schema.prisma)).

## Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ workspace_members : joins
    workspaces ||--o{ workspace_members : has
    workspaces ||--o{ brands : owns
    workspaces ||--o{ social_accounts : connects
    workspaces ||--o{ content_posts : contains
    workspaces ||--o{ agent_executions : tracks
    brands ||--o{ content_posts : categorizes
    content_posts ||--o{ content_versions : versions
    content_posts ||--o{ approval_history : logs
    content_posts ||--o{ scheduled_posts : schedules
    social_accounts ||--o{ scheduled_posts : publishes_to
    content_posts ||--o{ publishing_logs : audits
    scheduled_posts ||--o{ publishing_logs : records
    content_posts ||--o{ analytics : measures
    content_posts ||--o{ agent_executions : generated_by
```

## Table Reference

| Table | Purpose | Key Constraints & Indexes |
|---|---|---|
| `users` | Authenticated platform accounts | PK `id (uuid)`, unique `email` |
| `workspaces` | Multi-tenant SaaS isolation boundary | PK `id`, unique `slug`, FK `created_by_id -> users` |
| `workspace_members` | Role-based membership (`OWNER`, `ADMIN`, `EDITOR`, `VIEWER`) | Unique `(workspace_id, user_id)`, index `user_id` |
| `brands` | Brand voice, audience & tone presets per workspace | Unique `(workspace_id, name)` |
| `social_accounts` | Connected OAuth accounts with **encrypted** tokens at rest & `is_mock` flag | Unique `(workspace_id, platform, external_account_id)` |
| `content_posts` | Main post entity, structured AI fields, current status & published external ID | Indexes `(workspace_id, status)`, `(workspace_id, platform)` |
| `content_versions` | Immutable revision history (`AI`, `HUMAN_EDIT`, `REGENERATED`) | Unique `(post_id, version_number)` |
| `approval_history` | Audit trail of submit, edit, approve, reject & regenerate actions | Index `(post_id, created_at)` |
| `scheduled_posts` | Future publishing queue linked to BullMQ `bullmq_job_id` & timezone | Unique `bullmq_job_id`, index `(status, scheduled_for)` |
| `publishing_logs` | Attempt-by-attempt publish results with `idempotency_key` & `source` (`MOCK`/`LIVE_API`) | Unique `idempotency_key`, index `(post_id, attempted_at)` |
| `analytics` | Platform metrics clearly labeled `MOCK` vs `LIVE_API` | Indexes `(post_id, collected_at)`, `(platform, source)` |
| `agent_executions` | Tracks LangGraph workflow runs, `thread_id` (checkpoint link), revision count & token usage | Unique `thread_id`, index `(workspace_id, status)` |

## Why This Schema Prevents Common Bugs

1. **No duplicate publishing:** `scheduled_posts.bullmq_job_id` and `publishing_logs.idempotency_key` enforce uniqueness in PostgreSQL, backed by atomic status transitions in the worker.
2. **Auditability:** Edits and AI regenerations append rows to `content_versions` and `approval_history` instead of silently overwriting history.
3. **Honest analytics:** `source` (`MOCK` | `LIVE_API`) on `publishing_logs` and `analytics` ensures seeded/mock metrics are never confused with official platform API data.
4. **Timezone safety:** All timestamps use PostgreSQL `TIMESTAMPTZ` (stored in UTC), while `scheduled_posts.timezone` preserves the user's chosen IANA timezone (e.g., `Asia/Kolkata`).
