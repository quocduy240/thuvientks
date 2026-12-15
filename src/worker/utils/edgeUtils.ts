/**
 * Pure Web Standard Edge utilities: cache helpers, crypto/HMAC, rate-limit, URL & upload sanitization.
 */

import type { Env, ExecutionContext, KVNamespace } from "../types";

const ISOLATE_RATE_LIMIT = new Map<string, { count: number; resetAt: number }>();

export const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".pdf",
  ".mp3",
  ".wav",
  ".m4a",
]);

export function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isSafeHttpsExternalUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:") return false;
    if (u.username || u.password) return false;
    if (u.port && u.port !== "443") return false;
    const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (
      !h ||
      h === "localhost" ||
      h.endsWith(".local") ||
      h.endsWith(".internal") ||
      h.endsWith(".localhost") ||
      h === "::1" ||
      h === "0.0.0.0" ||
      h.startsWith("127.") ||
      h.startsWith("10.") ||
      h.startsWith("192.168.") ||
      h.startsWith("169.254.") ||
      h.startsWith("100.64.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
      /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h) ||
      h.startsWith("fc") ||
      h.startsWith("fd") ||
      h.startsWith("fe80") ||
      h.startsWith("::ffff:") ||
      /^\d+$/.test(h) ||
      /^0x[0-9a-f]+$/i.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function jsonResponse(
  data: unknown,
  status: number,
  corsHeaders: Record<string, string>,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders,
      ...(extraHeaders || {}),
    },
  });
}

export async function sha256Hex(input: string | ArrayBuffer): Promise<string> {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function fnv1aHashHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function base64UrlToUint8Array(input: string): Uint8Array {
  const padded = input
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(input.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function decodeJwtPart<T>(part: string): T {
  const bytes = base64UrlToUint8Array(part);
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

export async function signHmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyHmacSha256Hex(
  secret: string,
  message: string,
  expectedHex: string,
): Promise<boolean> {
  const computed = await signHmacSha256Hex(secret, message);
  return timingSafeEqualStr(computed, expectedHex);
}

export function getDefaultEdgeCache(): Cache | null {
  try {
    const c = (caches as unknown as { default?: Cache })?.default;
    return c || null;
  } catch {
    return null;
  }
}

export async function matchEdgeCache(request: Request): Promise<Response | null> {
  const cache = getDefaultEdgeCache();
  if (!cache || request.method !== "GET") return null;
  try {
    const hit = await cache.match(new Request(request.url, { method: "GET" }));
    return hit || null;
  } catch {
    return null;
  }
}

export function putEdgeCache(
  ctx: ExecutionContext,
  request: Request,
  response: Response,
  cacheControl: string,
): void {
  const cache = getDefaultEdgeCache();
  if (!cache || request.method !== "GET" || !response.ok) return;
  try {
    const cloneHeaders = new Headers(response.headers);
    cloneHeaders.set("Cache-Control", cacheControl);
    const cacheable = new Response(response.clone().body, {
      status: response.status,
      headers: cloneHeaders,
    });
    ctx.waitUntil(
      cache.put(new Request(request.url, { method: "GET" }), cacheable).catch(() => undefined),
    );
  } catch {
    // Ignore non-cacheable runtime environments
  }
}

export function invalidateEdgeCaches(
  ctx: ExecutionContext,
  env: Env,
  requestOrigin: string,
  kvKeys: string[],
  edgePaths: string[] = [],
): void {
  const uniqueKv = Array.from(new Set(kvKeys.filter(Boolean)));
  const cache = getDefaultEdgeCache();
  const tasks: Promise<unknown>[] = uniqueKv.map((k) => env.KV.delete(k).catch(() => undefined));
  if (cache && edgePaths.length > 0) {
    for (const p of edgePaths) {
      const targetUrl = `${requestOrigin}${p}`;
      tasks.push(cache.delete(new Request(targetUrl, { method: "GET" })).catch(() => undefined));
    }
  }
  if (tasks.length > 0) {
    ctx.waitUntil(Promise.all(tasks));
  }
}

export function invalidateKvKeys(ctx: ExecutionContext, kv: KVNamespace, keys: string[]): void {
  const uniqueKeys = Array.from(new Set(keys.filter(Boolean)));
  if (uniqueKeys.length === 0) return;
  ctx.waitUntil(Promise.all(uniqueKeys.map((k) => kv.delete(k).catch(() => undefined))));
}

/**
 * Zero-KV-write sliding-window rate limiter per Worker isolate.
 */
export function checkRateLimit(key: string, limitPerMinute: number): boolean {
  const now = Date.now();
  if (ISOLATE_RATE_LIMIT.size > 2000) {
    for (const [k, entry] of ISOLATE_RATE_LIMIT.entries()) {
      if (entry.resetAt <= now) ISOLATE_RATE_LIMIT.delete(k);
    }
  }
  const existing = ISOLATE_RATE_LIMIT.get(key);
  if (!existing || existing.resetAt <= now) {
    ISOLATE_RATE_LIMIT.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (existing.count >= limitPerMinute) return false;
  existing.count += 1;
  return true;
}

export function getUploadExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  return idx >= 0 ? filename.slice(idx).toLowerCase() : "";
}

export function sanitizeUploadKey(rawName: string): string {
  const cleaned = rawName
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/\.{2,}/g, ".")
    .slice(0, 100);
  return cleaned || `asset-${Date.now()}.bin`;
}

export function inferContentType(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".m4a")) return "audio/mp4";
  return "application/octet-stream";
}

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
