# Official Social Media API & OAuth 2.0 Setup

SocialPilot AI **never scrapes** social media platforms and **never simulates live publishing success**. When running locally without approved developer credentials, keep `PUBLISHING_MODE=mock` and connect accounts flagged `isMock: true`.

## Platform Access Requirements

| Platform | Official API | Required Scopes | Verification / Caveats |
|---|---|---|---|
| **Instagram** | Instagram Graph API (via Meta) | `instagram_basic`, `instagram_content_publish`, `pages_show_list` | Requires a **Business or Creator** IG account linked to a Facebook Page, plus **Meta App Review** for public users. |
| **Facebook** | Facebook Graph API (Meta) | `pages_manage_posts`, `pages_read_engagement` | Publishes to **Pages** (not personal profiles). Requires **Meta App Review** and Business Verification for production. |
| **LinkedIn** | LinkedIn REST Posts API | `openid`, `profile`, `w_member_social` | Enable **"Share on LinkedIn"** product in LinkedIn Developer Portal. Company Page posting requires **Marketing Developer Platform** approval. |
| **X (Twitter)** | X API v2 | `tweet.read`, `tweet.write`, `users.read`, `offline.access` | Posting requires an active **X Developer Portal** API tier with OAuth 2.0 PKCE enabled. Rate limits apply strictly per app/user. |

## Security Rules

1. Every OAuth access/refresh token is encrypted with **AES-256-GCM** using `TOKEN_ENCRYPTION_KEY` before being saved to PostgreSQL.
2. API responses use explicit Prisma `select` projections so `accessTokenEncrypted` and `refreshTokenEncrypted` are **never** returned to the browser.
3. Generate a production encryption key:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
