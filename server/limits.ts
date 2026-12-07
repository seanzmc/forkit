import { createHmac, randomBytes } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { isIP, isIPv4 } from "node:net";

// Server-wide resource budgets to bound paid upstream Places work and protect
// the single-process in-memory server against bursty or abusive traffic.
export const MAX_ACTIVE_SESSIONS = 500;
export const MAX_MEMBERS_PER_SESSION = 25;

export const MAX_WS_PAYLOAD_BYTES = 16 * 1024;
export const MAX_WS_CONNECTIONS = 1000;
export const MAX_WS_CONNECTIONS_PER_IP = 30;
export const WS_MESSAGES_PER_WINDOW = 60;
export const WS_WINDOW_MS = 10_000;

export const SESSION_CREATE_PER_IP = 20;
export const SESSION_CREATE_WINDOW_MS = 10 * 60_000;

export const PLACES_SEARCH_PER_IP = 8;
export const PLACES_SEARCH_WINDOW_MS = 10 * 60_000;
export const PLACES_SEARCH_GLOBAL = 60;
export const PLACES_SEARCH_GLOBAL_WINDOW_MS = 10 * 60_000;
export const MAX_CONCURRENT_PLACES_SEARCHES = 4;

export class SlidingWindowLimiter {
  private readonly buckets = new Map<string, number[]>();

  constructor(
    private readonly maxCount: number,
    private readonly windowMs: number,
    private readonly maxKeys = 5000
  ) {}

  private activeTimestamps(key: string, now: number): number[] {
    const cutoff = now - this.windowMs;
    const prev = this.buckets.get(key);
    if (!prev) return [];
    const active = prev.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      this.buckets.delete(key);
    } else if (active.length !== prev.length) {
      this.buckets.set(key, active);
    }
    return active;
  }

  private pruneIfNeeded(now: number) {
    if (this.buckets.size <= this.maxKeys) return;
    const cutoff = now - this.windowMs;
    for (const [key, timestamps] of this.buckets) {
      if (timestamps.every((ts) => ts <= cutoff)) {
        this.buckets.delete(key);
      }
    }
    while (this.buckets.size > this.maxKeys) {
      const oldest = this.buckets.keys().next().value;
      if (oldest === undefined) break;
      this.buckets.delete(oldest);
    }
  }

  canAllow(key: string, now = Date.now()): boolean {
    return this.activeTimestamps(key, now).length < this.maxCount;
  }

  record(key: string, now = Date.now()): void {
    const active = this.activeTimestamps(key, now);
    active.push(now);
    this.buckets.set(key, active);
    this.pruneIfNeeded(now);
  }

  allow(key: string, now = Date.now()): boolean {
    if (!this.canAllow(key, now)) return false;
    this.record(key, now);
    return true;
  }

  // Drops every key whose requests have all left the window. Without this, a
  // client that never returns keeps its key (a raw IP address) until the
  // process restarts.
  sweep(now = Date.now()): void {
    const cutoff = now - this.windowMs;
    for (const [key, timestamps] of this.buckets) {
      const active = timestamps.filter((ts) => ts > cutoff);
      if (active.length === 0) this.buckets.delete(key);
      else if (active.length !== timestamps.length) this.buckets.set(key, active);
    }
  }

  get size(): number {
    return this.buckets.size;
  }

  reset(): void {
    this.buckets.clear();
  }
}

export class ConcurrencyGate {
  private current = 0;

  constructor(private readonly maxConcurrent: number) {}

  get inFlight(): number {
    return this.current;
  }

  tryAcquire(): (() => void) | null {
    if (this.current >= this.maxConcurrent) return null;
    this.current += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.current = Math.max(0, this.current - 1);
    };
  }
}

export const sessionCreateLimiter = new SlidingWindowLimiter(
  SESSION_CREATE_PER_IP,
  SESSION_CREATE_WINDOW_MS
);
export const placesIpLimiter = new SlidingWindowLimiter(
  PLACES_SEARCH_PER_IP,
  PLACES_SEARCH_WINDOW_MS
);
export const placesGlobalLimiter = new SlidingWindowLimiter(
  PLACES_SEARCH_GLOBAL,
  PLACES_SEARCH_GLOBAL_WINDOW_MS,
  1
);
export const placesConcurrency = new ConcurrencyGate(MAX_CONCURRENT_PLACES_SEARCHES);

// The IP-keyed limiters hold a client's IP address in memory only while it
// can still count against a budget: at most the 10-minute window plus one
// sweep interval after its last request. The privacy policy states this
// bound ("How long it is kept"); change both together.
export const LIMITER_SWEEP_MS = 60_000;
export const IP_RETENTION_MAX_MS =
  Math.max(SESSION_CREATE_WINDOW_MS, PLACES_SEARCH_WINDOW_MS) + LIMITER_SWEEP_MS;
setInterval(() => {
  const now = Date.now();
  sessionCreateLimiter.sweep(now);
  placesIpLimiter.sweep(now);
  placesGlobalLimiter.sweep(now);
}, LIMITER_SWEEP_MS).unref();

// Checks concurrency, per-IP budget, and global budget before recording any
// usage so a rejected client neither consumes global quota nor penalizes
// another user. Returns a release callback for the concurrency slot.
export function tryAcquirePlacesSlot(clientKey: string, now = Date.now()): (() => void) | null {
  if (!placesIpLimiter.canAllow(clientKey, now) || !placesGlobalLimiter.canAllow("global", now)) {
    return null;
  }
  const release = placesConcurrency.tryAcquire();
  if (!release) return null;
  placesIpLimiter.record(clientKey, now);
  placesGlobalLimiter.record("global", now);
  return release;
}

export function isValidCoords(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

// Extracts the client IP consistently across Express requests (trust proxy = TRUST_PROXY_HOPS)
// and raw HTTP upgrade requests for WebSockets.
export const DEFAULT_TRUST_PROXY_HOPS = 1;
export const MAX_TRUST_PROXY_HOPS = 10;

/**
 * Resolves the reverse-proxy hop count from `TRUST_PROXY_HOPS` (0-10),
 * falling back to `DEFAULT_TRUST_PROXY_HOPS` on invalid values without
 * logging raw user input.
 */
export function resolveTrustProxyHops(
  env: Record<string, string | undefined> = process.env
): number {
  const raw = env.TRUST_PROXY_HOPS?.trim();
  if (!raw) return DEFAULT_TRUST_PROXY_HOPS;
  if (!/^\d+$/.test(raw)) {
    console.warn("Invalid TRUST_PROXY_HOPS; falling back to default");
    return DEFAULT_TRUST_PROXY_HOPS;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > MAX_TRUST_PROXY_HOPS) {
    console.warn("Out-of-range TRUST_PROXY_HOPS; falling back to default");
    return DEFAULT_TRUST_PROXY_HOPS;
  }
  return parsed;
}

export const TRUST_PROXY_HOPS = resolveTrustProxyHops();

/** Splits an `X-Forwarded-For` header (single string or header array) left-to-right. */
export function parseForwardedFor(header: string | string[] | undefined): string[] {
  if (!header) return [];
  const items = Array.isArray(header) ? header : [header];
  const entries: string[] = [];
  for (const item of items) {
    if (typeof item !== "string") continue;
    for (const part of item.split(",")) {
      const trimmed = part.trim();
      if (trimmed) entries.push(trimmed);
    }
  }
  return entries;
}

export function clientIpFromIncoming(
  req: IncomingMessage & { ip?: string },
  trustProxyHops?: number
): string {
  if (trustProxyHops === undefined && typeof req.ip === "string" && req.ip) {
    return req.ip;
  }
  const hops = trustProxyHops ?? TRUST_PROXY_HOPS;
  const remote = req.socket?.remoteAddress || "unknown";
  if (hops <= 0) return remote;
  const xff = parseForwardedFor(req.headers?.["x-forwarded-for"]);
  if (xff.length === 0) return remote;
  return xff[Math.max(0, xff.length - hops)];
}

// Temporary N2 diagnostic (remove in PR B2): non-PII IP scope and ephemeral bucket helpers.
export type IpScope =
  | "public"
  | "private"
  | "cgnat"
  | "loopback"
  | "link-local"
  | "reserved"
  | "invalid";

function classifyIpv4(addr: string): IpScope {
  const octets = addr.split(".").map((part) => Number.parseInt(part, 10));
  if (octets.length !== 4 || octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return "invalid";
  }
  const [a, b, c] = octets;
  if (a === 127) return "loopback";
  if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) {
    return "private";
  }
  if (a === 100 && b >= 64 && b <= 127) return "cgnat";
  if (a === 169 && b === 254) return "link-local";
  if (
    a === 0 ||
    a >= 224 ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  ) {
    return "reserved";
  }
  return "public";
}

function expandIpv6(addr: string): number[] | null {
  let normalized = addr.toLowerCase();
  const lastColon = normalized.lastIndexOf(":");
  if (normalized.includes(".")) {
    if (lastColon === -1) return null;
    const v4Part = normalized.slice(lastColon + 1);
    if (!isIPv4(v4Part)) return null;
    const [o1, o2, o3, o4] = v4Part.split(".").map((part) => Number.parseInt(part, 10));
    const hi = ((o1 << 8) | o2).toString(16);
    const lo = ((o3 << 8) | o4).toString(16);
    normalized = `${normalized.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const dbl = normalized.split("::");
  if (dbl.length > 2) return null;

  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const parts = side.split(":");
    const out: number[] = [];
    for (const part of parts) {
      if (!/^[0-9a-f]{1,4}$/.test(part)) return null;
      out.push(Number.parseInt(part, 16));
    }
    return out;
  };

  if (dbl.length === 1) {
    const groups = parseSide(dbl[0]);
    return groups && groups.length === 8 ? groups : null;
  }

  const left = parseSide(dbl[0]);
  const right = parseSide(dbl[1]);
  if (!left || !right || left.length + right.length >= 8) return null;
  const fill = new Array<number>(8 - left.length - right.length).fill(0);
  return [...left, ...fill, ...right];
}

function classifyIpv6Groups(g: number[]): IpScope {
  if (g.length !== 8) return "invalid";
  const allZeroExceptLast = g.slice(0, 7).every((w) => w === 0);
  if (allZeroExceptLast && g[7] === 0) return "reserved";
  if (allZeroExceptLast && g[7] === 1) return "loopback";
  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff) {
    const v4 = `${g[6] >> 8}.${g[6] & 0xff}.${g[7] >> 8}.${g[7] & 0xff}`;
    return classifyIpv4(v4);
  }
  if ((g[0] & 0xfe00) === 0xfc00) return "private";
  if ((g[0] & 0xffc0) === 0xfe80) return "link-local";
  if ((g[0] & 0xff00) === 0xff00 || (g[0] === 0x2001 && g[1] === 0x0db8)) return "reserved";
  return "public";
}

/** Classifies an IP address into a coarse network scope without returning the address. */
export function classifyIpScope(ip: string | undefined): IpScope {
  if (typeof ip !== "string") return "invalid";
  const trimmed = ip.trim();
  if (!trimmed) return "invalid";
  const zoneIdx = trimmed.indexOf("%");
  const cleaned = zoneIdx === -1 ? trimmed : trimmed.slice(0, zoneIdx);
  const version = isIP(cleaned);
  if (version === 4) return classifyIpv4(cleaned);
  if (version === 6) {
    const groups = expandIpv6(cleaned);
    return groups ? classifyIpv6Groups(groups) : "invalid";
  }
  return "invalid";
}

const DIAGNOSTIC_HMAC_KEY = randomBytes(32);
const DIAGNOSTIC_PROXY_HEADERS = [
  "x-forwarded-for",
  "x-real-ip",
  "forwarded",
  "cf-connecting-ip",
  "true-client-ip",
  "x-railway-edge",
] as const;

/** Produces a per-boot ephemeral 8-hex-char HMAC bucket tag (never logs raw IPs). */
export function diagnosticIpTag(ip: string, key: Buffer = DIAGNOSTIC_HMAC_KEY): string {
  return createHmac("sha256", key).update(ip).digest("hex").slice(0, 8);
}

/** Formats a non-PII diagnostic line comparing Express `req.ip` and raw WS extraction. */
export function formatProxyDiagnostic(
  route: "/api/health" | "/ws",
  req: IncomingMessage & { ip?: string },
  trustProxyHops = TRUST_PROXY_HOPS,
  key: Buffer = DIAGNOSTIC_HMAC_KEY
): string {
  const xff = parseForwardedFor(req.headers?.["x-forwarded-for"]);
  const xffScopes = xff.length === 0 ? "none" : xff.slice(-5).map(classifyIpScope).join(",");
  const remoteScope = classifyIpScope(req.socket?.remoteAddress);
  const wsIp = clientIpFromIncoming(req, trustProxyHops);
  const wsScope = classifyIpScope(wsIp);
  const wsBucket = diagnosticIpTag(wsIp, key);
  const hasExpressIp = typeof req.ip === "string" && req.ip.length > 0;
  const expressScope = hasExpressIp ? classifyIpScope(req.ip) : "n/a";
  const expressBucket = hasExpressIp ? diagnosticIpTag(req.ip!, key) : "n/a";
  const match = hasExpressIp ? String(req.ip === wsIp) : "n/a";
  const headersPresent =
    DIAGNOSTIC_PROXY_HEADERS.filter((name) => Boolean(req.headers?.[name])).join(",") || "none";

  return `[proxy-diag] route=${route} hops=${trustProxyHops} xffCount=${xff.length} xffScopes=${xffScopes} remoteScope=${remoteScope} expressScope=${expressScope} wsScope=${wsScope} expressBucket=${expressBucket} wsBucket=${wsBucket} match=${match} headers=${headersPresent}`;
}
