/**
 * Firebase RS256 JWKS Verification, Admin Session Cookie & Request Auth Context.
 */

import type { AuthContext, Env, KVNamespace, VerifiedFirebaseUser } from "../types";
import {
  base64UrlToUint8Array,
  decodeJwtPart,
  signHmacSha256Hex,
  timingSafeEqualStr,
} from "../utils/edgeUtils";

export const ROOT_ADMIN_EMAIL = "toankhaisangadmin@gmail.com";
const ROOT_ADMIN_EMAILS = [
  "toankhaisangadmin@gmail.com",
  "toankhaisang@gmail.com",
] as const;

export function isRootAdminEmail(email?: string | null): boolean {
  const normalized = (email || "").trim().toLowerCase();
  return (ROOT_ADMIN_EMAILS as readonly string[]).includes(normalized);
}

const DEFAULT_FIREBASE_PROJECT_ID = "gen-lang-client-0581314937";
const FIREBASE_JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const JWKS_CACHE_KEY = "auth:firebase_jwks_v1";
const ADMIN_COOKIE_NAME = "tks_admin_session";
const ADMIN_SESSION_TTL_SEC = 8 * 3600;

interface JwkEntry {
  kid: string;
  kty: string;
  alg?: string;
  n: string;
  e: string;
}

function extractBearerToken(authHeader: string | null): string {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return "";
  return authHeader.slice(7).trim();
}

async function loadFirebaseJwks(kv: KVNamespace): Promise<JwkEntry[]> {
  try {
    const cached = await kv.get<{ keys: JwkEntry[] }>(JWKS_CACHE_KEY, "json");
    if (cached?.keys?.length) return cached.keys;
  } catch {
    // KV cache miss
  }
  const res = await fetch(FIREBASE_JWKS_URL);
  if (!res.ok) throw new Error("Không thể tải khóa công khai xác thực Google.");
  const data = (await res.json()) as { keys?: JwkEntry[] };
  const keys = data.keys || [];
  if (keys.length > 0) {
    await kv.put(JWKS_CACHE_KEY, JSON.stringify({ keys }), { expirationTtl: 3600 });
  }
  return keys;
}

async function verifyFirebaseBearerToken(
  token: string,
  projectId: string,
  kv: KVNamespace,
): Promise<VerifiedFirebaseUser | null> {
  if (!token) return null;
  const segments = token.split(".");
  if (segments.length !== 3) return null;

  try {
    const header = decodeJwtPart<{ kid?: string; alg?: string }>(segments[0]);
    const payload = decodeJwtPart<{
      sub?: string;
      aud?: string;
      iss?: string;
      exp?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
    }>(segments[1]);

    if (header.alg !== "RS256" || !header.kid) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.sub || !payload.exp || payload.exp <= nowSec) return null;
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;

    const keys = await loadFirebaseJwks(kv);
    const matchingKey = keys.find((k) => k.kid === header.kid);
    if (!matchingKey) return null;

    const cryptoKey = await crypto.subtle.importKey(
      "jwk",
      matchingKey as unknown as JsonWebKey,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );

    const signedBytes = new TextEncoder().encode(`${segments[0]}.${segments[1]}`);
    const signatureBytes = base64UrlToUint8Array(segments[2]);
    const isValid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      cryptoKey,
      signatureBytes.buffer as ArrayBuffer,
      signedBytes.buffer as ArrayBuffer,
    );
    if (!isValid) return null;

    return {
      uid: payload.sub,
      email: (payload.email || "").toLowerCase(),
      emailVerified: Boolean(payload.email_verified),
      name: payload.name || payload.email || "Thành viên Khai Sáng",
    };
  } catch {
    return null;
  }
}

function parseCookie(cookieHeader: string | null, name: string): string {
  if (!cookieHeader) return "";
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return "";
}

export async function createAdminSessionCookie(env: Env, request: Request): Promise<string> {
  const secret = (env.ADMIN_TOKEN || "").trim();
  const exp = Math.floor(Date.now() / 1000) + ADMIN_SESSION_TTL_SEC;
  const payload = `admin.${exp}`;
  const sig = await signHmacSha256Hex(secret, payload);
  const value = `${payload}.${sig.slice(0, 32)}`;
  const secureFlag = new URL(request.url).protocol === "https:" ? " Secure;" : "";
  return `${ADMIN_COOKIE_NAME}=${encodeURIComponent(value)}; HttpOnly;${secureFlag} SameSite=Strict; Path=/api; Max-Age=${ADMIN_SESSION_TTL_SEC}`;
}

export function clearAdminSessionCookie(request: Request): string {
  const secureFlag = new URL(request.url).protocol === "https:" ? " Secure;" : "";
  return `${ADMIN_COOKIE_NAME}=; HttpOnly;${secureFlag} SameSite=Strict; Path=/api; Max-Age=0`;
}

async function verifyAdminSessionCookie(request: Request, env: Env): Promise<boolean> {
  const secret = (env.ADMIN_TOKEN || "").trim();
  if (!secret) return false;
  const raw = parseCookie(request.headers.get("Cookie"), ADMIN_COOKIE_NAME);
  if (!raw) return false;
  const parts = raw.split(".");
  if (parts.length !== 3 || parts[0] !== "admin") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp <= Math.floor(Date.now() / 1000)) return false;
  const expected = (await signHmacSha256Hex(secret, `${parts[0]}.${parts[1]}`)).slice(0, 32);
  return timingSafeEqualStr(parts[2], expected);
}

export async function authenticateRequest(request: Request, env: Env): Promise<AuthContext> {
  const configuredAdminToken = (env.ADMIN_TOKEN || "").trim();
  const token = extractBearerToken(request.headers.get("Authorization"));

  if (token && configuredAdminToken.length > 0 && timingSafeEqualStr(token, configuredAdminToken)) {
    return {
      isAdminToken: true,
      firebaseUser: {
        uid: "edge-admin-token",
        email: ROOT_ADMIN_EMAIL,
        emailVerified: true,
        name: "Quản trị viên Edge",
      },
    };
  }

  if (await verifyAdminSessionCookie(request, env)) {
    return {
      isAdminToken: true,
      firebaseUser: {
        uid: "edge-admin-cookie",
        email: ROOT_ADMIN_EMAIL,
        emailVerified: true,
        name: "Quản trị viên Edge",
      },
    };
  }

  if (!token) return { isAdminToken: false, firebaseUser: null };
  const projectId = env.GOOGLE_FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
  const firebaseUser = await verifyFirebaseBearerToken(token, projectId, env.KV);
  return { isAdminToken: false, firebaseUser };
}

export async function isAdminAuthorized(env: Env, authCtx: AuthContext): Promise<boolean> {
  if (authCtx.isAdminToken) return true;
  const user = authCtx.firebaseUser;
  if (!user || !user.emailVerified) return false;
  if (isRootAdminEmail(user.email)) return true;
  const row = await env.DB.prepare("SELECT is_admin FROM users WHERE uid = ?")
    .bind(user.uid)
    .first<{ is_admin: number }>();
  return Boolean(row?.is_admin === 1);
}
