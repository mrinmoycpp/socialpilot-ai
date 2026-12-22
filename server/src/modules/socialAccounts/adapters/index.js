import crypto from "node:crypto";

export class PublishAdapterError extends Error {
  constructor(message, { retryable = false, statusCode = null } = {}) {
    super(message);
    this.name = "PublishAdapterError";
    this.retryable = retryable;
    this.statusCode = statusCode;
  }
}

/**
 * Mock adapter used strictly when PUBLISHING_MODE=mock or account.isMock=true.
 * Always marks source="MOCK" so dev outputs are never mistaken for live posts.
 */
export function createMockAdapter(platform) {
  return {
    platform,
    isMock: true,
    async publish({ caption, idempotencyKey }) {
      if (!caption?.trim()) {
        throw new PublishAdapterError("Caption cannot be empty.", { retryable: false });
      }
      if (caption.includes("[SIMULATE_TRANSIENT_ERROR]")) {
        throw new PublishAdapterError("Simulated temporary platform rate limit.", {
          retryable: true,
          statusCode: 429,
        });
      }
      if (caption.includes("[SIMULATE_PERMANENT_ERROR]")) {
        throw new PublishAdapterError("Simulated revoked OAuth token.", {
          retryable: false,
          statusCode: 401,
        });
      }
      const hash = crypto
        .createHash("sha256")
        .update(`${platform}:${idempotencyKey}`)
        .digest("hex")
        .slice(0, 14);
      return {
        externalPostId: `mock_${platform.toLowerCase()}_${hash}`,
        externalPostUrl: `https://mock.socialpilot.dev/${platform.toLowerCase()}/${hash}`,
        source: "MOCK",
        responseCode: 201,
      };
    },
  };
}

/**
 * Live official API adapters refuse to fabricate success when real OAuth
 * credentials or approved platform scopes are missing.
 */
function createLiveAdapterStub(platform, requirements) {
  return {
    platform,
    isMock: false,
    async publish() {
      throw new PublishAdapterError(
        `Live ${platform} publishing requires official API credentials and app approval (${requirements}). See docs/oauth-setup.md.`,
        { retryable: false, statusCode: 501 }
      );
    },
  };
}

const LIVE_ADAPTERS = {
  INSTAGRAM: createLiveAdapterStub(
    "INSTAGRAM",
    "Meta App Review, instagram_content_publish scope, Business/Creator account linked to Facebook Page"
  ),
  FACEBOOK: createLiveAdapterStub(
    "FACEBOOK",
    "Meta App Review, pages_manage_posts & pages_read_engagement scopes"
  ),
  LINKEDIN: createLiveAdapterStub(
    "LINKEDIN",
    "LinkedIn Developer App with 'Share on LinkedIn' product (w_member_social)"
  ),
  X: createLiveAdapterStub(
    "X",
    "X Developer Portal OAuth 2.0 App with tweet.write scope and active API tier"
  ),
};

export function getPlatformAdapter(platform, { isMock = true, publishingMode = "mock" } = {}) {
  if (publishingMode === "mock" || isMock) {
    return createMockAdapter(platform);
  }
  const adapter = LIVE_ADAPTERS[platform];
  if (!adapter) {
    throw new PublishAdapterError(`Unsupported platform: ${platform}`, { retryable: false });
  }
  return adapter;
}
