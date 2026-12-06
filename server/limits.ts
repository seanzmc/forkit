import type { IncomingMessage } from "node:http";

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

// Extracts the client IP consistently across Express requests (trust proxy = 1)
// and raw HTTP upgrade requests for WebSockets.
export function clientIpFromIncoming(req: IncomingMessage & { ip?: string }): string {
  if (typeof req.ip === "string" && req.ip) return req.ip;
  const xff = req.headers["x-forwarded-for"];
  const raw = Array.isArray(xff) ? xff[xff.length - 1] : xff;
  if (typeof raw === "string" && raw.trim()) {
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return req.socket?.remoteAddress || "unknown";
}
