import assert from "node:assert/strict";
import type { IncomingMessage } from "node:http";
import { describe, it } from "node:test";
import {
  classifyIpScope,
  clientIpFromIncoming,
  ConcurrencyGate,
  DEFAULT_TRUST_PROXY_HOPS,
  formatProxyDiagnostic,
  IP_RETENTION_MAX_MS,
  isValidCoords,
  MAX_CONCURRENT_PLACES_SEARCHES,
  MAX_MEMBERS_PER_SESSION,
  parseForwardedFor,
  PLACES_SEARCH_PER_IP,
  placesGlobalLimiter,
  placesIpLimiter,
  resolveTrustProxyHops,
  SlidingWindowLimiter,
  tryAcquirePlacesSlot,
} from "../server/limits";
import { describeRequestError } from "../server/error-log";
import { menuGroundingEnabled } from "../server/menu-grounding";
import { escapeHtml, escapeJsString, resolvePublicOrigin } from "../server/origin";
import {
  assignMemberAlias,
  isValidReconnectToken,
  reconnectTokensMatch,
  rerollMemberAlias,
  type Session,
  type SessionMember,
} from "../server/sessions";
import { isPresetAlias, pickUnusedAlias, PRESET_ALIASES } from "../shared/aliases";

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

describe("preset food aliases", () => {
  it("provides at least MAX_MEMBERS_PER_SESSION unique presets and rejects free-text inputs", () => {
    assert.ok(PRESET_ALIASES.length >= MAX_MEMBERS_PER_SESSION);
    assert.equal(new Set(PRESET_ALIASES).size, PRESET_ALIASES.length);
    for (const alias of PRESET_ALIASES) {
      assert.equal(isPresetAlias(alias), true);
    }
    for (const rejected of ["Alice", "Guest", "fuck", "", null, undefined, 42]) {
      assert.equal(isPresetAlias(rejected), false);
    }
  });

  it("picks unused aliases cleanly and adds numeric suffixes only if all bases are occupied", () => {
    const used = PRESET_ALIASES.slice(0, PRESET_ALIASES.length - 1);
    const remaining = PRESET_ALIASES[PRESET_ALIASES.length - 1];
    assert.equal(
      pickUnusedAlias(used, { exclude: remaining, random: () => 0 }),
      `${PRESET_ALIASES[0]} 2`
    );

    const picked = pickUnusedAlias(PRESET_ALIASES, { random: () => 0 });
    assert.equal(picked, `${PRESET_ALIASES[0]} 2`);
    assert.equal(PRESET_ALIASES.includes(picked as (typeof PRESET_ALIASES)[number]), false);

    const nextPicked = pickUnusedAlias([...PRESET_ALIASES, `${PRESET_ALIASES[0]} 2`], {
      random: () => 0,
    });
    assert.equal(nextPicked, `${PRESET_ALIASES[1]} 2`);
  });

  it("assigns room-unique preset aliases across a full room and preserves aliases on reconnect", () => {
    const session = {
      code: "TEST01",
      hostId: "m-0",
      members: new Map<string, SessionMember>(),
    } as Session;

    for (let i = 0; i < MAX_MEMBERS_PER_SESSION; i++) {
      const id = `m-${i}`;
      const alias = assignMemberAlias(session);
      assert.equal(isPresetAlias(alias), true);
      assert.notEqual(alias, "Guest");
      session.members.set(id, { id, name: alias } as SessionMember);
    }

    const assigned = Array.from(session.members.values(), (m) => m.name);
    assert.equal(new Set(assigned).size, MAX_MEMBERS_PER_SESSION);

    const existing = session.members.get("m-0")!;
    assert.equal(assignMemberAlias(session, existing), existing.name);
  });

  it("rerolls a member's alias to a different unused preset without room collisions", () => {
    const session = {
      code: "TEST02",
      hostId: "m-0",
      members: new Map<string, SessionMember>([
        ["m-0", { id: "m-0", name: PRESET_ALIASES[0] } as SessionMember],
        ["m-1", { id: "m-1", name: PRESET_ALIASES[1] } as SessionMember],
      ]),
    } as Session;

    const before = session.members.get("m-0")!.name;
    const after = rerollMemberAlias(session, "m-0", () => 0);
    assert.ok(after);
    assert.equal(isPresetAlias(after), true);
    assert.notEqual(after, before);
    assert.notEqual(after, PRESET_ALIASES[1]);
    assert.equal(rerollMemberAlias(session, "missing"), undefined);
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

describe("proxy hop resolution and N2 diagnostics", () => {
  it("resolves TRUST_PROXY_HOPS safely and rejects invalid values", () => {
    assert.equal(resolveTrustProxyHops({}), DEFAULT_TRUST_PROXY_HOPS);
    assert.equal(resolveTrustProxyHops({ TRUST_PROXY_HOPS: "" }), DEFAULT_TRUST_PROXY_HOPS);
    assert.equal(resolveTrustProxyHops({ TRUST_PROXY_HOPS: "   " }), DEFAULT_TRUST_PROXY_HOPS);
    assert.equal(resolveTrustProxyHops({ TRUST_PROXY_HOPS: "0" }), 0);
    assert.equal(resolveTrustProxyHops({ TRUST_PROXY_HOPS: "2" }), 2);
    assert.equal(resolveTrustProxyHops({ TRUST_PROXY_HOPS: "10" }), 10);

    for (const invalid of ["-1", "1.5", "true", "2abc", "11"]) {
      assert.equal(
        resolveTrustProxyHops({ TRUST_PROXY_HOPS: invalid }),
        DEFAULT_TRUST_PROXY_HOPS
      );
    }
  });

  it("parses X-Forwarded-For strings and header arrays cleanly", () => {
    assert.deepEqual(parseForwardedFor(undefined), []);
    assert.deepEqual(parseForwardedFor(" 1.2.3.4 , , 5.6.7.8 "), ["1.2.3.4", "5.6.7.8"]);
    assert.deepEqual(parseForwardedFor(["1.1.1.1, 2.2.2.2", " 3.3.3.3 "]), [
      "1.1.1.1",
      "2.2.2.2",
      "3.3.3.3",
    ]);
  });

  it("matches Express trust proxy hop semantics in clientIpFromIncoming", () => {
    const spoofedReq = {
      ip: "9.9.9.9",
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8, 9.10.11.12" },
      socket: { remoteAddress: "10.0.0.1" },
    } as unknown as IncomingMessage & { ip?: string };

    // Express req.ip is reused when trustProxyHops is omitted, and bypassed when specified.
    assert.equal(clientIpFromIncoming(spoofedReq), "9.9.9.9");
    assert.equal(clientIpFromIncoming(spoofedReq, 0), "10.0.0.1");
    assert.equal(clientIpFromIncoming(spoofedReq, 1), "9.10.11.12");
    assert.equal(clientIpFromIncoming(spoofedReq, 2), "5.6.7.8");
    assert.equal(clientIpFromIncoming(spoofedReq, 5), "1.2.3.4");

    const singleXff = {
      headers: { "x-forwarded-for": "203.0.113.9" },
      socket: { remoteAddress: "10.0.0.1" },
    } as unknown as IncomingMessage;
    assert.equal(clientIpFromIncoming(singleXff, 2), "203.0.113.9");

    const noXff = {
      headers: {},
      socket: { remoteAddress: "10.0.0.2" },
    } as unknown as IncomingMessage;
    assert.equal(clientIpFromIncoming(noXff, 1), "10.0.0.2");
    assert.equal(clientIpFromIncoming({ headers: {} } as unknown as IncomingMessage, 1), "unknown");
  });

  it("classifies IPv4, IPv6, IPv4-mapped IPv6, and invalid addresses into coarse scopes", () => {
    assert.equal(classifyIpScope("127.0.0.1"), "loopback");
    assert.equal(classifyIpScope("10.0.0.5"), "private");
    assert.equal(classifyIpScope("172.15.255.255"), "public");
    assert.equal(classifyIpScope("172.16.0.1"), "private");
    assert.equal(classifyIpScope("172.31.255.255"), "private");
    assert.equal(classifyIpScope("172.32.0.1"), "public");
    assert.equal(classifyIpScope("192.168.1.1"), "private");
    assert.equal(classifyIpScope("100.63.255.255"), "public");
    assert.equal(classifyIpScope("100.64.0.1"), "cgnat");
    assert.equal(classifyIpScope("100.127.255.255"), "cgnat");
    assert.equal(classifyIpScope("100.128.0.1"), "public");
    assert.equal(classifyIpScope("169.254.169.254"), "link-local");
    assert.equal(classifyIpScope("203.0.113.7"), "reserved");
    assert.equal(classifyIpScope("8.8.8.8"), "public");

    assert.equal(classifyIpScope("::1"), "loopback");
    assert.equal(classifyIpScope("::"), "reserved");
    assert.equal(classifyIpScope("fc00::1"), "private");
    assert.equal(classifyIpScope("fd12:3456::1"), "private");
    assert.equal(classifyIpScope("fe80::1%en0"), "link-local");
    assert.equal(classifyIpScope("2001:db8::1"), "reserved");
    assert.equal(classifyIpScope("ff02::1"), "reserved");
    assert.equal(classifyIpScope("2606:4700:4700::1111"), "public");

    assert.equal(classifyIpScope("::ffff:127.0.0.1"), "loopback");
    assert.equal(classifyIpScope("::ffff:10.0.0.1"), "private");
    assert.equal(classifyIpScope("::ffff:100.64.0.5"), "cgnat");
    assert.equal(classifyIpScope("::ffff:8.8.8.8"), "public");
    assert.equal(classifyIpScope("::ffff:7f00:1"), "loopback");

    assert.equal(classifyIpScope(""), "invalid");
    assert.equal(classifyIpScope("unknown"), "invalid");
    assert.equal(classifyIpScope("not-an-ip"), "invalid");
    assert.equal(classifyIpScope(undefined), "invalid");
  });

  it("formats proxy diagnostics without raw IPs, per-IP tags, non-allowlisted headers, or spoof sensitivity", () => {
    const baseReq = {
      ip: "8.8.4.4",
      headers: {
        "x-forwarded-for": "1.1.1.1, 203.0.113.77, 198.51.100.88, 10.24.0.9, 100.64.0.5, 8.8.4.4",
        "x-railway-edge": "us-east4",
        authorization: "secret-bearer",
      },
      socket: { remoteAddress: "10.24.0.9" },
    } as unknown as IncomingMessage & { ip?: string };

    const line = formatProxyDiagnostic("/api/health", baseReq, 1);
    assert.ok(line.startsWith("[proxy-diag] route=/api/health hops=1 xffCount=6 "));
    assert.ok(line.includes("xffScopes=reserved,reserved,private,cgnat,public "));
    assert.ok(line.includes("remoteScope=private "));
    assert.ok(line.includes("expressScope=public wsScope=public "));
    assert.ok(line.includes("match=true "));
    assert.ok(line.includes("headers=x-forwarded-for,x-railway-edge"));

    for (const secret of [
      "1.1.1.1",
      "203.0.113.77",
      "198.51.100.88",
      "10.24.0.9",
      "100.64.0.5",
      "8.8.4.4",
      "authorization",
      "secret-bearer",
      "us-east4",
    ]) {
      assert.equal(line.includes(secret), false);
    }

    const mismatched = formatProxyDiagnostic(
      "/api/health",
      { ...baseReq, ip: "10.24.0.9" } as unknown as IncomingMessage & { ip?: string },
      1
    );
    assert.ok(mismatched.includes("expressScope=private wsScope=public "));
    assert.ok(mismatched.includes("match=false "));

    const spoofedWs = formatProxyDiagnostic(
      "/ws",
      {
        headers: { "x-forwarded-for": "198.51.100.99, 8.8.4.4" },
        socket: { remoteAddress: "10.24.0.9" },
      } as unknown as IncomingMessage,
      1
    );
    const otherWs = formatProxyDiagnostic(
      "/ws",
      {
        headers: { "x-forwarded-for": "8.8.4.4, 198.51.100.99" },
        socket: { remoteAddress: "10.24.0.9" },
      } as unknown as IncomingMessage,
      1
    );

    // A spoofed leftmost entry doesn't move the hop-selected address; the rightmost one does.
    assert.ok(spoofedWs.includes("expressScope=n/a wsScope=public match=n/a "));
    assert.ok(otherWs.includes("wsScope=reserved "));

    // Nothing derived from an individual address (hash/HMAC tag) may be logged:
    // the privacy policy promises IPs are kept in memory only and never logged.
    for (const formatted of [line, mismatched, spoofedWs, otherWs]) {
      assert.equal(/Bucket=|[0-9a-f]{8}/.test(formatted), false);
    }
  });
});
