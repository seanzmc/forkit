import dns from "node:dns";
import type { IncomingMessage } from "node:http";
import https from "node:https";
import { BlockList, isIPv4, isIPv6, type LookupFunction } from "node:net";
import { Readable } from "node:stream";
import type { Express } from "express";
import { importRecipe, recipeLink } from "../shared/recipe-import";
import { clientIpFromIncoming, tryAcquireRecipeImport } from "./limits";
import { isAllowedBrowserOrigin } from "./origin";

// Only public unicast destinations. Exclude local, special-purpose, metadata,
// documentation and transition networks, including IPv4-mapped IPv6.
const blocked = new BlockList();
for (const [network, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) blocked.addSubnet(network, bits);
blocked.addAddress("168.63.129.16");
const globalIPv6 = new BlockList();
globalIPv6.addSubnet("2000::", 3, "ipv6");
blocked.addSubnet("2001::", 23, "ipv6");
blocked.addSubnet("2001:db8::", 32, "ipv6");
blocked.addSubnet("2002::", 16, "ipv6");
blocked.addSubnet("3fff::", 20, "ipv6");

function publicAddress({ address, family }: dns.LookupAddress) {
  if (family === 4) return isIPv4(address) && !blocked.check(address);
  return family === 6 && isIPv6(address) && globalIPv6.check(address, "ipv6") && !blocked.check(address, "ipv6");
}

// The socket uses these exact answers, with the original hostname for TLS.
// Don't validate a hostname and then let a second lookup pick the address.
const publicLookup: LookupFunction = (hostname, options, done) => {
  dns.lookup(hostname, { all: true, order: "ipv4first" }, (error, addresses) => {
    if (error || !addresses.length || !addresses.every(publicAddress)) {
      return done(new Error("Unavailable recipe host"), []);
    }
    if (options.all) done(null, addresses);
    else done(null, addresses[0].address, addresses[0].family);
  });
};

async function requestPage(url: string, { signal }: { signal: AbortSignal }): Promise<Response> {
  const page = await new Promise<IncomingMessage>((resolve, reject) => {
    // One fresh GET. Never forward browser headers, cookies or redirects.
    https.get(url, {
      agent: false, lookup: publicLookup, signal,
      headers: { "Accept-Encoding": "identity", "User-Agent": "ForkIt/1.0 (recipe preview)" },
    }, resolve).on("error", reject);
  });
  const encoding = page.headers["content-encoding"];
  if (page.statusCode !== 200 || (encoding && encoding !== "identity")) {
    page.destroy();
    throw new Error("Unavailable recipe page");
  }
  const headers = {
    "content-type": page.headers["content-type"] ?? "",
    "content-length": page.headers["content-length"] ?? "",
  };
  return new Response(Readable.toWeb(page) as ReadableStream<Uint8Array>, { headers });
}

export function registerRecipeImport(
  app: Express, allowedOrigins: ReadonlySet<string>, env: Record<string, string | undefined>,
) {
  app.post("/api/recipes/preview", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!isAllowedBrowserOrigin(req.header("origin"), allowedOrigins, env)) return res.sendStatus(403);
    if (!req.is("application/json")) return res.sendStatus(415);
    const url = recipeLink(req.body?.url);
    if (!url) return res.sendStatus(400);
    const release = tryAcquireRecipeImport(clientIpFromIncoming(req));
    if (!release) return res.sendStatus(429);
    const controller = new AbortController();
    res.once("close", () => controller.abort());
    try {
      const draft = await importRecipe(url, requestPage, controller);
      if (res.destroyed) return;
      // Allow room for edits beyond the 12,000-character saved recipe limit.
      if (!draft || Buffer.byteLength(JSON.stringify(draft)) > 64 * 1024) return res.sendStatus(422);
      return res.json(draft);
    } finally {
      release();
    }
  });
}
