import type { MiddlewareHandler } from "hono";
import { errorResponse } from "./response";

export interface Cv7991AuthBindings {
  ADMIN_TOKEN?: string;
}

export function verifyBearerAdminToken(
  authHeader: string | undefined | null,
  expectedToken: string | undefined | null,
): boolean {
  const expected = (expectedToken || "").trim();
  if (!expected) return false;
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const provided = authHeader.slice(7).trim();
  if (provided.length !== expected.length || provided.length === 0) return false;

  let mismatch = 0;
  for (let i = 0; i < provided.length; i++) {
    mismatch |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return mismatch === 0;
}

export const requireCv7991Admin: MiddlewareHandler<{
  Bindings: Cv7991AuthBindings;
}> = async (c, next) => {
  const authHeader = c.req.header("Authorization");
  const expected = c.env?.ADMIN_TOKEN;
  if (!expected || !expected.trim()) {
    return errorResponse(
      c,
      "Máy chủ chưa cấu hình ADMIN_TOKEN cho thao tác quản trị.",
      401,
    );
  }
  if (!verifyBearerAdminToken(authHeader, expected)) {
    return errorResponse(
      c,
      "Unauthorized: Yêu cầu header Authorization: Bearer <ADMIN_TOKEN> hợp lệ.",
      401,
    );
  }
  await next();
};
