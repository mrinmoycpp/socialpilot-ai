import axios from "axios";
import { env } from "../config/env.js";
import { ServiceUnavailableError } from "../utils/errors.js";

/**
 * Internal HTTP client for Express -> FastAPI AI Service communication.
 * Authenticates via X-Internal-API-Key and propagates X-Request-ID for tracing.
 */
export const aiHttpClient = axios.create({
  baseURL: env.AI_SERVICE_URL,
  timeout: 60_000,
  headers: {
    "Content-Type": "application/json",
    "X-Internal-API-Key": env.INTERNAL_API_KEY,
  },
});

export function createAiServiceClient(httpClient = aiHttpClient) {
  return {
    async getStatus(requestId = undefined) {
      try {
        const { data } = await httpClient.get("/internal/v1/status", {
          headers: requestId ? { "X-Request-ID": requestId } : undefined,
        });
        return data;
      } catch (err) {
        throw new ServiceUnavailableError(
          "AI service is currently unavailable.",
          "ai_service_unavailable"
        );
      }
    },

    async generateContent(payload, requestId = undefined) {
      try {
        const { data } = await httpClient.post("/internal/v1/content/generate", payload, {
          headers: requestId ? { "X-Request-ID": requestId } : undefined,
        });
        return data;
      } catch (err) {
        if (err.response?.status === 422) {
          throw err;
        }
        throw new ServiceUnavailableError(
          "AI content generation service is currently unavailable.",
          "ai_service_unavailable"
        );
      }
    },

    async startWorkflow(payload, requestId = undefined) {
      try {
        const { data } = await httpClient.post("/internal/v1/workflows/start", payload, {
          headers: requestId ? { "X-Request-ID": requestId } : undefined,
        });
        return data;
      } catch (err) {
        throw new ServiceUnavailableError(
          "AI workflow service is currently unavailable.",
          "ai_service_unavailable"
        );
      }
    },

    async resumeWorkflow(threadId, payload, requestId = undefined) {
      try {
        const { data } = await httpClient.post(
          `/internal/v1/workflows/${encodeURIComponent(threadId)}/resume`,
          payload,
          {
            headers: requestId ? { "X-Request-ID": requestId } : undefined,
          }
        );
        return data;
      } catch (err) {
        throw new ServiceUnavailableError(
          "AI workflow resume failed.",
          "ai_service_unavailable"
        );
      }
    },
  };
}

export const aiServiceClient = createAiServiceClient();
