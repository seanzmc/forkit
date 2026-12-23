import assert from "node:assert/strict";
import dns from "node:dns";
import { EventEmitter, once } from "node:events";
import https from "node:https";
import { isIP, type AddressInfo, type LookupFunction } from "node:net";
import { Readable } from "node:stream";
import test from "node:test";
import express from "express";
import { tryAcquireRecipeImport } from "../server/limits";
import { registerRecipeImport } from "../server/recipe-import";

const origin = "https://play.example.org";
const link = "https://recipes.example.org/beans?size=2";
const recipe = {
  "@type": "Recipe", name: "Beans", recipeIngredient: ["1 cup beans"], recipeYield: 2,
  recipeInstructions: [{ text: "<b>Cook.</b>" }], image: "https://cdn.example.org/beans.jpg",
};

test("Browser previews only return editable fields and never relay credentials or redirects", async t => {
  const app = express().use(express.json());
  registerRecipeImport(app, new Set([origin]), { NODE_ENV: "production" });
  const server = app.listen(0, "127.0.0.1");
  t.after(() => { server.close(); });
  await once(server, "listening");
  const api = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/recipes/preview`;
  const post = (url: unknown, from = origin, type = "application/json") => fetch(api, {
    method: "POST", body: JSON.stringify({ url }),
    headers: { origin: from, "content-type": type, cookie: "sample=private", authorization: "Bearer private" },
  });

  let statusCode = 200;
  let body = '<script type="application/ld+json">' + JSON.stringify(recipe) + "</script>";
  const headers: Record<string, string> = { "content-type": "text/html" };
  const calls: { url: string; options: https.RequestOptions }[] = [];
  t.mock.method(https, "get", (url: string, options: https.RequestOptions, receive: (stream: Readable) => void) => {
    calls.push({ url, options });
    const page = Readable.from([Buffer.from(body)], { objectMode: false });
    receive(Object.assign(page, { statusCode, headers }));
    return new EventEmitter();
  });
  assert.equal((await post(link, "https://other.example.org")).status, 403);
  assert.equal((await post(link, "null")).status, 403);
  assert.equal((await post(link, origin, "text/plain")).status, 415);
  for (const bad of [null, [link], "http://recipes.example.org/", "https://127.0.0.1", "https://[::1]",
    "https://example.org:8000/", "https://user:pass@example.org/"]) {
    assert.equal((await post(bad)).status, 400);
  }
  assert.equal(calls.length, 0);

  const slots = Array.from({ length: 4 }, () => tryAcquireRecipeImport("other"));
  try {
    assert.equal((await post(link)).status, 429);
    assert.equal(calls.length, 0);
  } finally {
    for (const release of slots) release?.();
  }

  const result = await post(link + "#photo");
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("cache-control"), "no-store");
  assert.deepEqual(await result.json(), { name: "Beans", servings: "2", ingredients: "1 cup beans", steps: "Cook." });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, link);
  const { options } = calls[0];
  assert.equal(options.agent, false);
  assert.equal(options.signal?.aborted, true);
  assert.deepEqual(Object.keys(options.headers ?? {}).sort(), ["Accept-Encoding", "User-Agent"]);

  // Exercise the lookup installed on the actual HTTPS request without any external DNS.
  const lookup: LookupFunction = options.lookup!;
  let answers: dns.LookupAddress[] = [];
  t.mock.method(dns, "lookup", (_: string, opts: dns.LookupOptions, done: (err: null, list: dns.LookupAddress[]) => void) => {
    assert.equal(opts.all, true);
    done(null, answers);
  });
  const resolve = (...addresses: string[]) => new Promise((accept, reject) => {
    answers = addresses.map(address => ({ address, family: isIP(address) }));
    lookup("recipes.example.org", { all: true }, (err, list) => err ? reject(err) : accept(list));
  });
  const publicIP = "8.8.8.8";
  const good = await resolve(publicIP, "2606:4700:4700::1111");
  assert.deepEqual(good, answers);
  for (const bad of ["127.0.0.1", "0.0.0.0", "10.0.0.1", "100.64.0.1", "169.254.169.254", "172.31.0.1",
    "192.168.1.1", "::1", "::ffff:127.0.0.1", "fc00::1", "fe80::1", "2001:db8::1", "2002::1"]) {
    await assert.rejects(resolve(publicIP, bad), /Unavailable recipe host/);
  }

  statusCode = 302;
  headers.location = "https://elsewhere.example.org";
  assert.equal((await post(link)).status, 422);
  assert.equal(calls.length, 2);
  statusCode = 200;
  delete headers.location;
  headers["content-type"] = "image/png";
  assert.equal((await post(link)).status, 422);
  headers["content-type"] = "application/json";
  headers["content-encoding"] = "gzip";
  assert.equal((await post(link)).status, 422);
  delete headers["content-encoding"];
  body = JSON.stringify({ ...recipe, name: "X".repeat(65536) });
  assert.equal((await post(link)).status, 422);
  body = JSON.stringify(recipe) + " ".repeat(2 * 1024 * 1024);
  assert.equal((await post(link)).status, 422);
  body = "no recipe";
  assert.equal((await post(link)).status, 422);
});

test("Browser recipe downloads have per-address and global budgets that expire separately", () => {
  const now = Date.now() + 600_000;
  for (const client of ["first", "second"]) {
    for (let i = 0; i < 30; i++) {
      const release = tryAcquireRecipeImport(client, now);
      assert.ok(release);
      release();
    }
    assert.equal(tryAcquireRecipeImport(client, now), null);
  }
  assert.equal(tryAcquireRecipeImport("third", now), null);
  assert.equal(tryAcquireRecipeImport("first", now + 60_000), null);
  const next = tryAcquireRecipeImport("third", now + 60_000);
  assert.ok(next);
  next();
  const later = tryAcquireRecipeImport("first", now + 600_000);
  assert.ok(later);
  later();
});
