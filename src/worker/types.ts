/**
 * Cloudflare Edge Binding & Auth Context Types (Pure Web Standard, zero Node deps).
 */

export interface D1Result<T = unknown> {
  results: T[];
  success: boolean;
  meta: Record<string, unknown>;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(colName?: string): Promise<T | null>;
  run<T = unknown>(): Promise<D1Result<T>>;
  all<T = unknown>(): Promise<D1Result<T>>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}

export interface KVNamespace {
  get(key: string, type?: "text"): Promise<string | null>;
  get<T = unknown>(key: string, type: "json"): Promise<T | null>;
  put(
    key: string,
    value: string | ArrayBuffer | ArrayBufferView,
    options?: { expirationTtl?: number },
  ): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface R2ObjectBody {
  key: string;
  size: number;
  etag: string;
  httpEtag: string;
  httpMetadata?: { contentType?: string };
  body: ReadableStream<Uint8Array>;
  writeHttpMetadata?: (headers: Headers) => void;
}

export interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  head(key: string): Promise<{ key: string; size: number } | null>;
  put(
    key: string,
    value: ReadableStream<Uint8Array> | ArrayBuffer | ArrayBufferView | string,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
  delete(keys: string | string[]): Promise<void>;
}

export interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
  props?: unknown;
}

export interface Fetcher {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

export interface MermaidServiceBinding {
  renderDiagram(input: {
    mermaidCode: string;
    format: "png" | "svg";
    theme?: string;
  }): Promise<{ bytes: ArrayBuffer | Uint8Array; contentType?: string }>;
}

export interface VectorizeIndexBinding {
  query(
    vector: number[],
    options?: {
      topK?: number;
      filter?: Record<string, unknown>;
      returnMetadata?: boolean | "all" | "indexed";
    },
  ): Promise<{ matches: Array<{ id: string; score: number; metadata?: Record<string, unknown> }> }>;
}

export interface DurableObjectStubBinding {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

export interface DurableObjectNamespaceBinding {
  idFromName(name: string): unknown;
  get(id: unknown): DurableObjectStubBinding;
}

export interface QueueProducerBinding {
  send(body: unknown, options?: unknown): Promise<void>;
}

export interface TenantThemeContext {
  tenantId: string;
  hostname: string;
  brandName: string;
  primaryColor: string;
  logoUrl: string | null;
  isCustomDomain: boolean;
}

export interface Env {
  DB: D1Database;
  KV: KVNamespace;
  R2: R2Bucket;
  ASSETS?: Fetcher;
  MERMAID_SERVICE?: MermaidServiceBinding;
  QUESTION_INDEX?: VectorizeIndexBinding;
  ARENA_ROOM?: DurableObjectNamespaceBinding;
  VIDEO_RENDER_QUEUE?: QueueProducerBinding;
  TENANT_HOST_MAP?: KVNamespace;
  ADMIN_TOKEN?: string;
  GEMINI_API_KEY?: string;
  PAYMENT_WEBHOOK_SECRET?: string;
  EMBED_SIGNING_SECRET?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  CLOUDFLARE_TURNSTILE_SECRET_KEY?: string;
  GOOGLE_FIREBASE_PROJECT_ID?: string;
  ALLOWED_ORIGINS?: string;
  R2_PUBLIC_BASE_URL?: string;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

export interface AuthContext {
  isAdminToken: boolean;
  firebaseUser: VerifiedFirebaseUser | null;
}

export interface WorkerHonoVariables {
  cors: Record<string, string>;
  authCtx: AuthContext;
  tenant: TenantThemeContext;
}

