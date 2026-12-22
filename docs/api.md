# API Reference — SocialPilot AI

All public routes are served by the **Express backend** under `/api`. Protected routes require `Authorization: Bearer <jwt>`.

## Standard Error Envelope

```json
{
  "error": {
    "code": "validation_error",
    "message": "Request validation failed.",
    "details": [{ "field": "email", "message": "Please provide a valid email address." }]
  },
  "request_id": "550e8400-e29b-41d4-a716-446655440000"
}
```

## Public Express API (`/api`)

### Health
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health/live` | Public | Process liveness check |
| `GET` | `/api/health/ready` | Public | PostgreSQL readiness check (`503` when degraded) |

### Authentication
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Register user + auto-create default `OWNER` workspace |
| `POST` | `/api/auth/login` | Public | Authenticate and return JWT + workspaces |
| `POST` | `/api/auth/logout` | Public | Stateless logout (client clears JWT) |
| `GET` | `/api/auth/me` | Bearer | Current user profile & workspace memberships |

### Content & AI Generation
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/content/generate` | Write | Generate structured AI draft (`PENDING_APPROVAL`, `source: "AI"`) |
| `GET` | `/api/content?workspaceId=&status=&platform=` | Member | Paginated list of workspace posts |
| `POST` | `/api/content` | Write | Create manual draft (creates version 1) |
| `GET` | `/api/content/:id` | Member | Retrieve post with version & approval history |
| `PUT` | `/api/content/:id` | Write | Update editable post (creates new `HUMAN_EDIT` version) |
| `DELETE` | `/api/content/:id` | Write | Delete post (blocked when `PUBLISHING`/`PUBLISHED`) |

### Human-in-the-Loop Approvals
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/content/:id/approve` | Write | Approve post & resume paused LangGraph workflow |
| `POST` | `/api/content/:id/reject` | Write | Reject post with feedback (logged to `approval_history`) |
| `POST` | `/api/content/:id/regenerate` | Write | Re-run generation via LangGraph resume or AI client |

### Scheduling (Redis + BullMQ)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/schedule?workspaceId=&status=` | Member | List scheduled posts |
| `POST` | `/api/schedule` | Write | Schedule an `APPROVED` post for a future UTC time |
| `PUT` | `/api/schedule/:id` | Write | Reschedule and replace BullMQ delayed job |
| `DELETE` | `/api/schedule/:id` | Write | Cancel job and restore post to `APPROVED` |

### Social Accounts
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/social-accounts?workspaceId=` | Member | List connected accounts (tokens never returned) |
| `POST` | `/api/social-accounts/connect` | Owner/Admin | Connect account (tokens encrypted with AES-256-GCM) |
| `DELETE` | `/api/social-accounts/:id` | Owner/Admin | Disconnect social account |

### Analytics
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/analytics/overview?workspaceId=` | Member | KPIs, approval rate, failures, separated `liveApi` vs `mock` metrics |
| `GET` | `/api/analytics/platforms?workspaceId=` | Member | Platform-wise post & engagement breakdown |

## Internal FastAPI AI Service (`/internal/v1`)

Callable **only** by the Express backend using `X-Internal-API-Key`:

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health/live` | Liveness probe |
| `GET` | `/health/ready` | Readiness & configured provider |
| `GET` | `/internal/v1/status` | Authenticated service status |
| `POST` | `/internal/v1/content/generate` | Structured Pydantic-validated LLM generation |
| `POST` | `/internal/v1/workflows/start` | Start LangGraph workflow (pauses at `human_approval` interrupt) |
| `GET` | `/internal/v1/workflows/{thread_id}` | Inspect checkpointed workflow state |
| `POST` | `/internal/v1/workflows/{thread_id}/resume` | Resume workflow via `Command(resume=...)` |
