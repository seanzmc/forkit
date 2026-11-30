// Records real ForkIt footage from the web build through Chrome's DevTools
// screencast, with WebSocket bots as the other people in the room, so every
// match in social/posts/rec/ really happened. See social/README.md.
//
//   PORT=5055 npm run server:dev                       (no Places key: sample restaurants)
//   EXPO_PUBLIC_DOMAIN=localhost:5055 npx expo start --web --port 8081
//   node social/record.mjs <cookin|dineout|lunch|recipes>
//
// Video scenarios write social/posts/rec/<scenario>.mp4 (1206 x 2622, the
// iPhone capture size); `recipes` writes stills to social/posts/rec/stills/.
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import WebSocket from "ws";

const scenario = process.argv[2];
const outdir = `${tmpdir()}/forkit-rec-${scenario}`;
const REC = resolve("social/posts/rec");
const API = "http://127.0.0.1:5055";
const APP = "http://localhost:8081";
const W = 402, H = 874, DPR = 3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

rmSync(outdir, { recursive: true, force: true });
mkdirSync(outdir + "/f", { recursive: true });
const profile = outdir + "/profile";
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--force-device-scale-factor=3", "--remote-debugging-port=9333", `--user-data-dir=${profile}`,
  `--window-size=${W},${H}`, "--hide-scrollbars", "--mute-audio", "--no-first-run", "about:blank",
], { stdio: "ignore" });
process.on("exit", () => chrome.kill());

let targets;
for (let i = 0; i < 50; i++) {
  try { targets = await (await fetch("http://127.0.0.1:9333/json")).json(); break; } catch { await sleep(200); }
}
const pageT = targets.find((t) => t.type === "page");
const cdp = new WebSocket(pageT.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 1e9 });
await new Promise((r) => cdp.on("open", r));
let id = 0; const pending = new Map();
const frames = [];
cdp.on("message", (raw) => {
  const m = JSON.parse(raw);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
  if (m.method === "Page.screencastFrame") {
    const n = frames.length;
    writeFileSync(`${outdir}/f/${String(n).padStart(5, "0")}.jpg`, Buffer.from(m.params.data, "base64"));
    frames.push(m.params.metadata.timestamp);
    send("Page.screencastFrameAck", { sessionId: m.params.sessionId });
  }
});
function send(method, params = {}) {
  const i = ++id; cdp.send(JSON.stringify({ id: i, method, params }));
  return new Promise((r) => pending.set(i, r));
}

await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: DPR, mobile: true });
await send("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.setItem("seenOnScreenSwipeTourV2","1");localStorage.setItem("userName","Alex");` });

// --- input helpers (CSS px) ---
const mouse = (type, x, y, extra = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, ...extra });
async function click(x, y) { await mouse("mouseMoved", x, y, { buttons: 0 }); await mouse("mousePressed", x, y); await sleep(60); await mouse("mouseReleased", x, y); }
async function drag(x1, y1, x2, y2, ms = 450, hold = 0) {
  await mouse("mouseMoved", x1, y1, { buttons: 0 }); await mouse("mousePressed", x1, y1);
  const steps = Math.max(8, Math.round(ms / 16));
  for (let s = 1; s <= steps; s++) {
    const t = s / steps, e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    await mouse("mouseMoved", x1 + (x2 - x1) * e, y1 + (y2 - y1) * e); await sleep(ms / steps);
  }
  if (hold) await sleep(hold);
  await mouse("mouseReleased", x2, y2);
}
const swipeRight = () => drag(200, 450, 420, 430, 520, 250);
const swipeLeft = () => drag(200, 450, -20, 470, 520, 250);
const evalJs = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.value;
const clickText = async (text) => {
  const r = await evalJs(`(() => { const els=[...document.querySelectorAll('div,span,a,button')].filter(e=>e.childElementCount===0 && e.textContent.trim()===${JSON.stringify(text)}); const e=els.at(-1); if(!e) return null; const b=e.getBoundingClientRect(); return {x:b.x+b.width/2,y:b.y+b.height/2}; })()`);
  if (!r) throw new Error("no element " + text);
  await click(r.x, r.y);
};

// --- bots ---
async function bot(code, name) {
  const ws = new WebSocket(API.replace("http", "ws") + "/ws");
  await new Promise((r) => ws.on("open", r));
  ws.send(JSON.stringify({ type: "join", code, name, userId: randomUUID() }));
  await sleep(300);
  return { like: (dishId) => ws.send(JSON.stringify({ type: "swipe", dishId, vote: "like", round: 1 })), pass: (dishId) => ws.send(JSON.stringify({ type: "swipe", dishId, vote: "pass", round: 1 })), ws };
}
async function room(body) {
  const r = await fetch(API + "/api/sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ swipeFirst: true, ...body }) });
  return r.json();
}

const start = async () => send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: W * DPR, maxHeight: H * DPR, everyNthFrame: 1 });

async function shot(name) {
  const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 92 });
  mkdirSync(`${REC}/stills`, { recursive: true });
  writeFileSync(`${REC}/stills/${name}.jpg`, Buffer.from(r.data, "base64"));
}
const scenarios = {
  async recipes() {
    const order = ["r1", "r2", "r4", "r13", "r19", "r5"];
    const { code } = await room({ mode: "cook-in", recipeOrder: order });
    await bot(code, "Maya"); // a second member, so the room shows Friends (2)
    await send("Page.navigate", { url: `${APP}/swipe/${code}` });
    await sleep(6000);
    for (let i = 0; i < 5; i++) { await sleep(1500); await shot("recipe-" + order[i]); await swipeLeft(); }
    await sleep(1500);
    await clickText("Friends (2)").catch(e => console.error(e.message)); await sleep(1800); await shot("friends-panel");
  },
  async lunch() {
    const { code, dishes } = await room({ mode: "dine-out", meal: "lunch", deck: "dishes" });
    const bots = [];
    for (const n of ["Maya", "Sam", "Jordan", "Priya"]) bots.push(await bot(code, n));
    writeFileSync(outdir + "/dishes.json", JSON.stringify(dishes.map(d => [d.id, d.restaurant, d.name])));
    await send("Page.navigate", { url: `${APP}/swipe/${code}` });
    await sleep(6000);
    await start(); await sleep(1000);
    await swipeLeft(); await sleep(900);
    await swipeLeft(); await sleep(900);
    bots[0].like(dishes[2].id); bots[1].like(dishes[2].id); bots[2].pass(dishes[2].id);
    await sleep(400);
    await swipeRight(); await sleep(4500);
  },
  // Cook In room with 2 friends; they like r? then Alex swipes to the match, opens recipe, scales servings.
  async cookin() {
    const order = ["r5", "r2", "r7", "r1", "r3"];
    const { code, dishes } = await room({ mode: "cook-in", recipeOrder: order });
    const maya = await bot(code, "Maya"), sam = await bot(code, "Sam");
    await send("Page.navigate", { url: `${APP}/swipe/${code}` });
    await sleep(6000);
    await start(); await sleep(1200);
    maya.like(dishes[2].id); sam.pass(dishes[2].id);
    await swipeLeft(); await sleep(1100);
    await swipeLeft(); await sleep(1100);
    await swipeRight(); await sleep(3800);
    try { await clickText("See the recipe"); } catch (e) { console.error(e.message); }
    await sleep(1800);
    const pos = await evalJs(`(() => { const e=[...document.querySelectorAll('div,span')].find(e=>e.childElementCount===0 && /^Serves \\d+$/.test(e.textContent.trim())); if(!e) return null; const b=e.getBoundingClientRect(); return {x:b.right, y:b.y+b.height/2}; })()`);
    console.error("serves", JSON.stringify(pos));
    if (pos) for (let i = 0; i < 4; i++) { await click(pos.x + 26, pos.y); await sleep(750); }
    await sleep(1500);
  },
  // Dine Out sample room for two: you and your partner, who likes the second place.
  async couple() {
    const { code, dishes } = await room({ mode: "dine-out", meal: "dinner", deck: "places" });
    const sam = await bot(code, "Sam");
    await send("Page.navigate", { url: `${APP}/swipe/${code}` });
    await sleep(6000);
    await start(); await sleep(1200);
    await click(330, 400); await sleep(1300);
    await click(330, 400); await sleep(1300);
    await swipeLeft(); await sleep(1200);
    const second = dishes.find((d) => d.restaurant !== dishes[0].restaurant);
    sam.like(second.id);
    await sleep(600);
    await swipeRight(); await sleep(4500);
  },
  // Dine Out sample room (no location), 3 people, Alex flips dishes then matches.
  async dineout() {
    const { code, dishes } = await room({ mode: "dine-out", meal: "dinner", deck: "places" });
    const maya = await bot(code, "Maya"), sam = await bot(code, "Sam"), jo = await bot(code, "Jordan");
    writeFileSync(outdir + "/dishes.json", JSON.stringify(dishes.map(d => [d.id, d.restaurant ?? d.restaurantName, d.name, d.placeId ?? null])));
    await send("Page.navigate", { url: `${APP}/swipe/${code}` });
    await sleep(6000);
    await start(); await sleep(1200);
    await click(330, 400); await sleep(1300);
    await click(330, 400); await sleep(1300);
    await swipeLeft(); await sleep(1200);
    // second place: friends like its first dish
    const second = dishes.find((d) => (d.restaurant ?? d.restaurantName) !== (dishes[0].restaurant ?? dishes[0].restaurantName));
    maya.like(second.id); jo.like(second.id); sam.pass(second.id);
    await sleep(600);
    await swipeRight(); await sleep(4500);
  },
};
await scenarios[scenario]();
await send("Page.stopScreencast");
await sleep(300);
// concat list with real durations
let list = "";
for (let i = 0; i < frames.length; i++) {
  const d = i + 1 < frames.length ? frames[i + 1] - frames[i] : 0.5;
  list += `file 'f/${String(i).padStart(5, "0")}.jpg'\nduration ${d.toFixed(4)}\n`;
}
list += `file 'f/${String(frames.length - 1).padStart(5, "0")}.jpg'\n`;
writeFileSync(outdir + "/list.txt", list);
console.log("frames", frames.length, "span", (frames.at(-1) - frames[0]).toFixed(2));
chrome.kill();
if (frames.length) {
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", "list.txt",
    "-vf", "fps=30,scale=1206:2622:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "24", "-an", `${REC}/${scenario}.mp4`], { cwd: outdir, stdio: "inherit" });
  console.log(`${REC}/${scenario}.mp4`);
}
process.exit(0);
