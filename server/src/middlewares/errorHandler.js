import { ZodError } from "zod";
import { logger } from "../config/logger.js";
import { AppError, NotFoundError } from "../utils/errors.js";

function sendError(res, req, { statusCode, code, message, details = null }) {
  const error = { code, message };
  if (details !== null && details !== undefined) {
    error.details = details;
  }
  return res.status(statusCode).json({
    error,
    request_id: req.requestId ?? null,
  });
}

export function notFoundHandler(req, _res, next) {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found.`, "not_found"));
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error({ err, requestId: req.requestId }, err.message);
    }
    return sendError(res, req, {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      details: err.details,
    });
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
      code: issue.code,
    }));
    return sendError(res, req, {
      statusCode: 422,
      code: "validation_error",
      message: "Request validation failed.",
      details,
    });
  }

  // Known Prisma error codes mapped cleanly without exposing SQL/schema details
  if (err?.code === "P2002") {
    return sendError(res, req, {
      statusCode: 409,
      code: "unique_constraint_violation",
      message: "A record with this value already exists.",
    });
  }
  if (err?.code === "P2025") {
    return sendError(res, req, {
      statusCode: 404,
      code: "not_found",
      message: "Requested record was not found.",
    });
  }

  // Malformed JSON body error from express.json()
  if (err?.type === "entity.parse.failed") {
    return sendError(res, req, {
      statusCode: 400,
      code: "invalid_json",
      message: "Malformed JSON request body.",
    });
  }

  // Unexpected errors: log full stack internally, return generic message externally
  logger.error({ err, requestId: req.requestId }, "Unhandled server error");
  return sendError(res, req, {
    statusCode: 500,
    code: "internal_error",
    message: "An internal server error occurred.",
  });
}
