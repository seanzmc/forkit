const DEFAULT_PRODUCTION_ORIGIN = "https://forkit-server-production.up.railway.app";

export interface PublicOrigin {
  origin: string;
  host: string;
}

function parseStrictOrigin(raw: string): PublicOrigin | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    if (url.pathname !== "/" || url.search || url.hash) return null;
    return { origin: url.origin, host: url.host };
  } catch {
    return null;
  }
}

// Canonical public origin for HTML templates and metadata (og:image, Expo
// preview deep links). Never derived from untrusted Host / X-Forwarded-*
// request headers.
export function resolvePublicOrigin(
  env: Record<string, string | undefined> = process.env,
  port = parseInt(env.PORT || "5000", 10)
): PublicOrigin {
  const configured = (env.PUBLIC_BASE_URL || "").trim().replace(/\/+$/, "");
  if (configured) {
    const parsed = parseStrictOrigin(configured);
    if (parsed) return parsed;
    console.warn("Ignoring invalid PUBLIC_BASE_URL; falling back to default origin");
  }

  if (env.NODE_ENV === "production") {
    return parseStrictOrigin(DEFAULT_PRODUCTION_ORIGIN)!;
  }

  const replitDomain = (env.REPLIT_DEV_DOMAIN || "").trim();
  if (replitDomain) {
    const parsed = parseStrictOrigin(`https://${replitDomain}`);
    if (parsed) return parsed;
  }

  const safePort = Number.isInteger(port) && port > 0 && port <= 65535 ? port : 5000;
  return { origin: `http://localhost:${safePort}`, host: `localhost:${safePort}` };
}

/**
 * Resolves the allowlist of browser origins permitted for CORS and WebSocket
 * connections from `publicOrigin`, `ALLOWED_ORIGINS`, and `REPLIT_*` env vars.
 */
export function resolveAllowedOrigins(
  env: Record<string, string | undefined> = process.env,
  publicOrigin?: PublicOrigin
): Set<string> {
  const origins = new Set<string>();
  if (publicOrigin?.origin) {
    const parsed = parseStrictOrigin(publicOrigin.origin);
    if (parsed) origins.add(parsed.origin);
  }

  if (env.ALLOWED_ORIGINS) {
    for (const entry of env.ALLOWED_ORIGINS.split(",")) {
      const trimmed = entry.trim().replace(/\/+$/, "");
      if (!trimmed) continue;
      const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const parsed = parseStrictOrigin(candidate);
      if (parsed) origins.add(parsed.origin);
    }
  }

  const replitDev = (env.REPLIT_DEV_DOMAIN || "").trim();
  if (replitDev) {
    const parsed = parseStrictOrigin(`https://${replitDev}`);
    if (parsed) origins.add(parsed.origin);
  }

  if (env.REPLIT_DOMAINS) {
    for (const domain of env.REPLIT_DOMAINS.split(",")) {
      const trimmed = domain.trim();
      if (!trimmed) continue;
      const parsed = parseStrictOrigin(`https://${trimmed}`);
      if (parsed) origins.add(parsed.origin);
    }
  }

  return origins;
}

/**
 * Checks whether `origin` is a strict local HTTP development origin
 * (`http://localhost`, `http://127.0.0.1`, or `http://[::1]`).
 */
export function isLocalDevOrigin(origin: string): boolean {
  const parsed = parseStrictOrigin(origin);
  if (!parsed || parsed.origin !== origin) return false;
  const url = new URL(parsed.origin);
  return (
    url.protocol === "http:" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]")
  );
}

/**
 * Checks whether a browser HTTP `Origin` header is allowed under the current
 * environment policy. Localhost dev origins are permitted only outside production.
 */
export function isAllowedBrowserOrigin(
  origin: string | undefined,
  allowedOrigins: ReadonlySet<string>,
  env: Record<string, string | undefined> = process.env
): boolean {
  if (!origin) return false;
  const parsed = parseStrictOrigin(origin);
  if (!parsed || parsed.origin !== origin) return false;
  if (allowedOrigins.has(parsed.origin)) return true;
  if (env.NODE_ENV !== "production" && isLocalDevOrigin(parsed.origin)) return true;
  return false;
}

/**
 * Checks the WebSocket upgrade `Origin` header: native mobile and CLI clients
 * legitimately omit `Origin`, while browser connections must pass origin checks.
 */
export function isAllowedWebSocketOrigin(
  origin: string | undefined,
  allowedOrigins: ReadonlySet<string>,
  env: Record<string, string | undefined> = process.env
): boolean {
  if (origin === undefined) return true;
  return isAllowedBrowserOrigin(origin, allowedOrigins, env);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Safely serializes a string literal for inline <script> blocks.
export function escapeJsString(value: string): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
