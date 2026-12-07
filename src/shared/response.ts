import type { Context } from "hono";
import type { ApiEnvelope } from "./types";

export function okResponse<T>(
  c: Context,
  data: T,
  meta?: Record<string, unknown>,
  status: 200 | 201 = 200,
): Response {
  const payload: ApiEnvelope<T> = meta ? { ok: true, data, meta } : { ok: true, data };
  return c.json(payload, status);
}

export function errorResponse(
  c: Context,
  error: string,
  status: 400 | 401 | 403 | 404 | 413 | 500 = 400,
  meta?: Record<string, unknown>,
): Response {
  const payload: ApiEnvelope<never> = meta ? { ok: false, error, meta } : { ok: false, error };
  return c.json(payload, status);
}
