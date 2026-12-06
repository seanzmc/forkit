import assert from "node:assert/strict";
import type { IncomingMessage } from "node:http";
import { describe, it } from "node:test";
import {
  clientIpFromIncoming,
  ConcurrencyGate,
  IP_RETENTION_MAX_MS,
  isValidCoords,
  MAX_CONCURRENT_PLACES_SEARCHES,
  PLACES_SEARCH_PER_IP,
  placesGlobalLimiter,
  placesIpLimiter,
  SlidingWindowLimiter,
  tryAcquirePlacesSlot,
} from "../server/limits";
import { describeRequestError } from "../server/error-log";
import { menuGroundingEnabled } from "../server/menu-grounding";
import { escapeHtml, escapeJsString, resolvePublicOrigin } from "../server/origin";
import {
  cleanMemberName,
  containsProfanity,
  isValidReconnectToken,
  reconnectTokensMatch,
} from "../server/sessions";

describe("resolvePublicOrigin and template escaping", () => {
  it("uses validated PUBLIC_BASE_URL and strips trailing slashes", () => {
    assert.deepEqual(
      resolvePublicOrigin({ PUBLIC_BASE_URL: "https://forkit.example.com/" }, 5000),
      { origin: "https://forkit.example.com", host: "forkit.example.com" }
    );
  });

  it("rejects unsafe or malformed PUBLIC_BASE_URL values and falls back", () => {
    const bad = [
      "javascript:alert(1)",
      "https://user:pass@evil.example",
      "https://evil.example/path",
      "https://evil.example?x=1",
      "not a url",
    ];
    for (const value of bad) {
      assert.deepEqual(
        resolvePublicOrigin({ NODE_ENV: "production", PUBLIC_BASE_URL: value }, 5000),
        {
          origin: "https://forkit-server-production.up.railway.app",
          host: "forkit-server-production.up.railway.app",
        }
      );
    }
  });

  it("defaults to localhost in development and production origin in production", () => {
    assert.deepEqual(resolvePublicOrigin({ NODE_ENV: "development" }, 5056), {
      origin: "http://localhost:5056",
      host: "localhost:5056",
    });
    assert.deepEqual(resolvePublicOrigin({ NODE_ENV: "production" }, 5000), {
      origin: "https://forkit-server-production.up.railway.app",
      host: "forkit-server-production.up.railway.app",
    });
  });

  it("escapes HTML and inline JS strings safely", () => {
    assert.equal(escapeHtml(`<script>"'&`), "&lt;script&gt;&quot;&#39;&amp;");
    const js = escapeJsString(`exps://evil.test"</script><script>alert(1)`);
    assert.equal(js.includes("</script>"), false);
    assert.equal(JSON.parse(js), `exps://evil.test"</script><script>alert(1)`);
  });
});

describe("cleanMemberName profanity filter", () => {
  it("preserves ordinary names without Scunthorpe false positives", () => {
    const safeNames = [
      "Sean",
      "Alex",
      "Cassandra",
      "Dickens",
      "Scunthorpe",
      "Shiloh",
      "Titus",
      "Mitch",
      "Bass",
      "Sasha",
      "Penelope",
      "Hancock",
    ];
    for (const name of safeNames) {
      assert.equal(containsProfanity(name), false, `False positive on "${name}"`);
      assert.equal(cleanMemberName(name), name);
    }
  });

  it("replaces profanity, slurs, leetspeak, spacing, and accented bypasses with Guest", () => {
    const blocked = [
      "fuck",
      "F.U.C.K",
      "F U C K",
      "fuuuuck",
      "fück",
      "sh1t",
      "a$$hole",
      "assss",
      "b!tch",
      "Dick",
      "Cunt",
      "n1gger",
    ];
    for (const name of blocked) {
      assert.equal(containsProfanity(name), true, `Expected "${name}" to be blocked`);
      assert.equal(cleanMemberName(name), "Guest");
    }
  });

  it("strips control chars and caps length at 24 characters", () => {
    assert.equal(cleanMemberName("  Alice\u0007\n  "), "Alice");
    assert.equal(cleanMemberName("A".repeat(40)).length, 24);
    assert.equal(cleanMemberName("   "), "Guest");
  });
});

describe("error handler logging", () => {
  const marker = "40.712776";
  let parseError: Error & { type?: string; status?: number; body?: string };
  try {
    JSON.parse(`{"lat":${marker},"lng":`);
    throw new Error("unreachable");
  } catch (err) {
    parseError = Object.assign(err as Error, {
      type: "entity.parse.failed",
      status: 400,
      body: `{"lat":${marker},"lng":`,
    });
  }

  it("keeps request bodies and parse messages out of the log line and response", () => {
    const report = describeRequestError(parseError, "POST", undefined);
    assert.equal(report.status, 400);
    assert.equal(report.logLine, "POST (unmatched) 400 entity.parse.failed");
    assert.equal(report.publicMessage, "Invalid JSON body");
    assert.ok(!JSON.stringify(report).includes(marker));
  });

  it("logs stack frames but not the message for server errors", () => {
    const err = new Error(`lookup failed near ${marker}`);
    const report = describeRequestError(err, "POST", "/api/sessions");
    assert.equal(report.status, 500);
    assert.ok(report.logLine.startsWith("POST /api/sessions 500 Error\n"));
    assert.ok(report.logLine.includes("    at "));
    assert.ok(!report.logLine.includes(marker));
    assert.equal(report.publicMessage, "Internal Server Error");
  });

  it("treats a missing or invalid status as 500", () => {
    assert.equal(describeRequestError({ status: 200 }, "GET", "/api/health").status, 500);
    assert.equal(describeRequestError(null, "GET", undefined).status, 500);
  });
});

describe("limits, budgets, and coordinate validation", () => {
  it("enforces sliding window rate limits and expires old entries", () => {
    const limiter = new SlidingWindowLimiter(2, 1000);
    assert.equal(limiter.allow("ip1", 100), true);
    assert.equal(limiter.allow("ip1", 200), true);
    assert.equal(limiter.allow("ip1", 300), false);
    assert.equal(limiter.allow("ip2", 300), true);
    assert.equal(limiter.allow("ip1", 1101), true);
  });

  it("sweeps keys of clients that never return", () => {
    const limiter = new SlidingWindowLimiter(5, 1000);
    limiter.record("203.0.113.7", 100);
    limiter.record("203.0.113.8", 900);
    limiter.sweep(1101);
    assert.equal(limiter.size, 1);
    limiter.sweep(1901);
    assert.equal(limiter.size, 0);
    // The privacy policy promises at most 11 minutes.
    assert.ok(IP_RETENTION_MAX_MS <= 11 * 60_000);
  });

  it("bounds concurrency and makes release idempotent", () => {
    const gate = new ConcurrencyGate(2);
    const r1 = gate.tryAcquire();
    const r2 = gate.tryAcquire();
    assert.ok(r1 && r2);
    assert.equal(gate.tryAcquire(), null);
    r1();
    r1();
    assert.equal(gate.inFlight, 1);
    const r3 = gate.tryAcquire();
    assert.ok(r3);
    r2();
    r3();
    assert.equal(gate.inFlight, 0);
  });

  it("enforces Places concurrency and per-IP budgets without leaking quota", () => {
    placesIpLimiter.reset();
    placesGlobalLimiter.reset();
    const releases: (() => void)[] = [];
    for (let i = 0; i < MAX_CONCURRENT_PLACES_SEARCHES; i++) {
      const r = tryAcquirePlacesSlot("ip-concurrent", 1000 + i);
      assert.ok(r);
      releases.push(r);
    }
    assert.equal(tryAcquirePlacesSlot("ip-other", 2000), null);
    for (const r of releases) r();

    placesIpLimiter.reset();
    placesGlobalLimiter.reset();
    for (let i = 0; i < PLACES_SEARCH_PER_IP; i++) {
      const r = tryAcquirePlacesSlot("ip-burst", 3000 + i);
      assert.ok(r);
      r();
    }
    assert.equal(tryAcquirePlacesSlot("ip-burst", 4000), null);
    const other = tryAcquirePlacesSlot("ip-fresh", 4000);
    assert.ok(other);
    other();
    placesIpLimiter.reset();
    placesGlobalLimiter.reset();
  });

  it("validates latitude and longitude bounds", () => {
    assert.equal(isValidCoords(0, 0), true);
    assert.equal(isValidCoords(-90, -180), true);
    assert.equal(isValidCoords(90, 180), true);
    assert.equal(isValidCoords(90.1, 0), false);
    assert.equal(isValidCoords(0, -180.1), false);
    assert.equal(isValidCoords(Number.NaN, 0), false);
    assert.equal(isValidCoords("37.7", -122.4), false);
  });

  it("uses rightmost X-Forwarded-For hop for raw upgrade requests", () => {
    const req = {
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
      socket: { remoteAddress: "10.0.0.1" },
    } as unknown as IncomingMessage;
    assert.equal(clientIpFromIncoming(req), "5.6.7.8");
  });
});

describe("reconnect tokens", () => {
  it("validates token bounds and uses constant-time equality", () => {
    const token = "a".repeat(48);
    assert.equal(isValidReconnectToken(token), true);
    assert.equal(isValidReconnectToken("short"), false);
    assert.equal(isValidReconnectToken("a".repeat(129)), false);
    assert.equal(isValidReconnectToken(12345), false);

    assert.equal(reconnectTokensMatch(token, token), true);
    assert.equal(reconnectTokensMatch(token, "b".repeat(48)), false);
    assert.equal(reconnectTokensMatch(token, "a".repeat(47)), false);
    assert.equal(reconnectTokensMatch(token, undefined), false);
  });
});

describe("Gemini feature flag", () => {
  it("stays disabled when GEMINI_API_KEY is set without ENABLE_GEMINI_MENU_GROUNDING=true", () => {
    assert.equal(menuGroundingEnabled({ GEMINI_API_KEY: "test-key-only" }), false);
    assert.equal(
      menuGroundingEnabled({ GEMINI_API_KEY: "test-key-only", ENABLE_GEMINI_MENU_GROUNDING: "false" }),
      false
    );
    assert.equal(
      menuGroundingEnabled({ GEMINI_API_KEY: "", ENABLE_GEMINI_MENU_GROUNDING: "true" }),
      false
    );
    assert.equal(
      menuGroundingEnabled({ GEMINI_API_KEY: "test-key-only", ENABLE_GEMINI_MENU_GROUNDING: "true" }),
      true
    );
  });
});
