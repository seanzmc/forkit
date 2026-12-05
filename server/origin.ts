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
