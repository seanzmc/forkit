const MAX_URL_LENGTH = 2048;
// Reject ASCII control characters (including CR/LF/tabs) before URL parsing.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

function parseUrl(
  raw: unknown,
  options?: { allowProtocolRelative?: boolean },
): URL | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH || CONTROL_CHARS.test(trimmed)) {
    return null;
  }
  const candidate =
    options?.allowProtocolRelative && trimmed.startsWith("//")
      ? `https:${trimmed}`
      : trimmed;
  try {
    const url = new URL(candidate);
    if (url.username || url.password || !url.hostname) return null;
    return url;
  } catch {
    return null;
  }
}

export function safeWebUrl(raw: unknown): string | undefined {
  const url = parseUrl(raw);
  if (!url) return undefined;
  if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
  return url.href;
}

export function safeHttpsUrl(
  raw: unknown,
  options?: { allowProtocolRelative?: boolean },
): string | undefined {
  const url = parseUrl(raw, options);
  if (!url || url.protocol !== "https:") return undefined;
  return url.href;
}

export function safeGoogleMapsUrl(
  raw: unknown,
  options?: { allowProtocolRelative?: boolean },
): string | undefined {
  const url = parseUrl(raw, options);
  if (!url || url.protocol !== "https:") return undefined;
  const host = url.hostname.toLowerCase();
  if (host === "maps.google.com" || host === "maps.app.goo.gl") {
    return url.href;
  }
  if (
    (host === "www.google.com" || host === "google.com") &&
    (url.pathname === "/maps" || url.pathname.startsWith("/maps/"))
  ) {
    return url.href;
  }
  if (host === "goo.gl" && url.pathname.startsWith("/maps/")) {
    return url.href;
  }
  return undefined;
}
