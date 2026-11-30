// Builds the December reels in social/posts/reels/ from real screen recordings
// (social/posts/rec/, made with social/record.mjs), generated hooks and the
// layers in social/posts/reel.html / chat.html.
// Usage: node social/reels.mjs [name]   (from the repo root; needs Chrome, ffmpeg, magick)
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const POSTS = resolve("social/posts");
const OUT = `${POSTS}/reels`;
const TMP = `${OUT}/.build`;
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SND = (n) => resolve(`assets/sounds/${n}.wav`);
const LIKE = SND("swipe_like"), PASS = SND("swipe_pass"), BELL = SND("dinner_bell");
mkdirSync(TMP, { recursive: true });

const run = (cmd, args) => execFileSync(cmd, args, { stdio: ["ignore", "ignore", cmd === CHROME ? "ignore" : "inherit"] });
const ff = (args) => run("ffmpeg", ["-v", "error", "-y", ...args]);

// Renders one reel.html / chat.html layer to a transparent PNG.
let n = 0;
function layer(query, page = "reel.html") {
  const file = `${TMP}/layer-${n++}.png`;
  run(CHROME, ["--headless", "--hide-scrollbars", "--allow-file-access-from-files", "--default-background-color=00000000",
    "--window-size=1080,1920", "--virtual-time-budget=3000", `--screenshot=${file}`,
    `file://${POSTS}/${page}?${query.replace(/#/g, "%23")}`]);
  return file;
}
const q = (o) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%2A/g, "*")}`).join("&");

function mask(w, h, r) {
  const file = `${TMP}/mask-${w}x${h}-${r}.png`;
  if (!existsSync(file)) run("magick", ["-size", `${w}x${h}`, "xc:black", "-fill", "white", "-draw", `roundrectangle 0,0 ${w - 1},${h - 1} ${r},${r}`, file]);
  return file;
}

const A = "aresample=44100,aformat=channel_layouts=stereo";
// Mixes cue sounds over silence for a segment of `dur` seconds.
function audioChain(firstInput, sounds, dur) {
  const parts = sounds.map((s, i) => `[${firstInput + i}:a]adelay=${Math.round(s.t * 1000)}|${Math.round(s.t * 1000)},${A}[s${i}]`);
  const mix = sounds.length
    ? `${parts.join(";")};anullsrc=r=44100:cl=stereo,atrim=0:${dur}[sil];[sil]${sounds.map((_, i) => `[s${i}]`).join("")}amix=inputs=${sounds.length + 1}:normalize=0:duration=first[aout]`
    : `anullsrc=r=44100:cl=stereo,atrim=0:${dur}[aout]`;
  return { inputs: sounds.flatMap((s) => ["-i", s.file]), filter: mix };
}

// Recording inside a phone bezel on the dark backdrop, captions switching over time.
// zoom: crop the top `zoom` px of the recording and show it big instead of the full phone.
function phoneSeg({ rec, ss, to, captions, sounds = [], zoom }) {
  const dur = to - ss;
  const file = `${TMP}/seg-${n++}.mp4`;
  const bg = layer("layer=bg");
  const tops = captions.map((c) => ({ ...c, png: layer(q({ layer: "phone", ...(zoom && { nobezel: 1 }), ...c.q })) }));
  const inputs = ["-loop", "1", "-t", String(dur), "-i", bg, "-ss", String(ss), "-t", String(dur), "-i", `${POSTS}/rec/${rec}.mp4`];
  let vf;
  if (zoom) {
    const h = Math.round((zoom * 1000) / 1206);
    inputs.push("-loop", "1", "-i", mask(1000, h, 44));
    vf = `[1:v]fps=30,crop=1206:${zoom}:0:0,scale=1000:${h}[v];[2:v]format=gray[m];[v][m]alphamerge[vm];[0:v][vm]overlay=40:480[b0]`;
  } else {
    inputs.push("-loop", "1", "-i", mask(600, 1304, 60));
    vf = `[1:v]fps=30,scale=600:1304[v];[2:v]format=gray[m];[v][m]alphamerge[vm];[0:v][vm]overlay=240:476[b0]`;
  }
  tops.forEach((t, i) => {
    inputs.push("-loop", "1", "-i", t.png);
    vf += `;[b${i}][${3 + i}:v]overlay=0:0:enable='between(t,${t.from},${t.to ?? dur})'[b${i + 1}]`;
  });
  const audio = audioChain(3 + tops.length, sounds, dur);
  ff([...inputs, ...audio.inputs, "-filter_complex", `${vf};[b${tops.length}]format=yuv420p[vout];${audio.filter}`,
    "-map", "[vout]", "-map", "[aout]", "-t", String(dur), "-r", "30", "-c:v", "libx264", "-crf", "20", "-c:a", "aac", "-b:a", "160k", file]);
  return file;
}

// A generated 9:16 hook clip, full bleed, with a caption on top. Keeps its own audio.
function hookSeg({ clip, caption }) {
  const file = `${TMP}/seg-${n++}.mp4`;
  const top = layer(q({ layer: "over", pos: "top", ...caption }));
  ff(["-i", `${POSTS}/${clip}`, "-loop", "1", "-i", top, "-filter_complex",
    `[0:v]fps=30,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920[v];[v][1:v]overlay=0:0:shortest=1,format=yuv420p[vout];[0:a]${A}[aout]`,
    "-map", "[vout]", "-map", "[aout]", "-r", "30", "-c:v", "libx264", "-crf", "20", "-c:a", "aac", "-b:a", "160k", file]);
  return file;
}

// A run of still frames (PNG, seconds) with optional cue sounds.
function stillsSeg(frames, sounds = []) {
  const file = `${TMP}/seg-${n++}.mp4`;
  const list = `${TMP}/list-${n}.txt`;
  writeFileSync(list, frames.map((f) => `file '${f.png}'\nduration ${f.dur}\n`).join("") + `file '${frames.at(-1).png}'\n`);
  const dur = frames.reduce((s, f) => s + f.dur, 0);
  const audio = audioChain(1, sounds, dur);
  ff(["-f", "concat", "-safe", "0", "-i", list, ...audio.inputs, "-filter_complex",
    `[0:v]fps=30,scale=1080:1920,format=yuv420p[vout];${audio.filter}`, "-map", "[vout]", "-map", "[aout]",
    "-t", String(dur), "-r", "30", "-c:v", "libx264", "-crf", "20", "-c:a", "aac", "-b:a", "160k", file]);
  return file;
}

const cta = (title, sub) => ({ png: layer(q({ layer: "cta", ...(title && { title }), ...(sub && { sub }) })), dur: 2.5 });

function concat(name, segs) {
  const file = `${OUT}/${name}.mp4`;
  ff([...segs.flatMap((s) => ["-i", s]), "-filter_complex",
    `${segs.map((_, i) => `[${i}:v][${i}:a]`).join("")}concat=n=${segs.length}:v=1:a=1[v][a]`,
    "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", file]);
  console.log(file);
}

const REELS = {
  // 11/30: Cook In, start to match to scaled recipe. All real app footage.
  "11-30-cookin-in-15s": () => concat("11-30-cookin-in-15s", [
    phoneSeg({ rec: "cookin", ss: 0.6, to: 16.5, captions: [
      { q: { title: "what's for dinner? *swipe on it.*", sub: "Cook In: 20 home recipes" }, from: 0, to: 5.6 },
      { q: { title: "you both like it? *it's a match.*", sub: "the recipe comes with it" }, from: 5.6, to: 9.6 },
      { q: { title: "cooking for 8? *it does the math.*", sub: "tap + and every amount scales" }, from: 9.6 },
    ], sounds: [{ file: PASS, t: 1.4 }, { file: PASS, t: 3.9 }, { file: LIKE, t: 6.2 }, { file: BELL, t: 6.6 }] }),
    stillsSeg([cta("Swipe right on *dinner in*")]),
  ]),

  // 12/3: generated office hook, then a real lunch room (4 friends + you).
  "12-03-office-holiday-lunch": () => concat("12-03-office-holiday-lunch", [
    hookSeg({ clip: "hook-office.mp4", caption: { title: "the 11:58am *holiday lunch* meeting", sub: "five people. zero opinions." } }),
    phoneSeg({ rec: "lunch", ss: 0.3, to: 12.3, captions: [
      { q: { title: "drop one room code. *everyone swipes.*", sub: "from their own desk" }, from: 0, to: 6.4 },
      { q: { title: "majority wins. *lunch is decided.*", sub: "sample restaurants shown" }, from: 6.4 },
    ], sounds: [{ file: PASS, t: 1.5 }, { file: PASS, t: 3.7 }, { file: LIKE, t: 6.4 }, { file: BELL, t: 6.7 }] }),
    stillsSeg([cta("Swipe right on *lunch*")]),
  ]),

  // 12/4: the group chat spiral, then the real match.
  "12-04-group-chat": () => {
    const frame = (k, typing) => layer(q({ n: k, ...(typing && { typing }) }), "chat.html");
    const beats = [[2, 1.1], [3, 0.9, "Dani"], [4, 0.8], [5, 0.9], [6, 1.0], [7, 0.9], [8, 1.0], [10, 1.2], [11, 1.8], [12, 1.2], [13, 0.8, "Dani"], [14, 0.9], [15, 1.8]];
    const frames = beats.flatMap(([k, d, typing]) => typing
      ? [{ png: frame(k - 1, typing), dur: 0.45 }, { png: frame(k), dur: d }]
      : [{ png: frame(k), dur: d }]);
    return concat("12-04-group-chat", [
      stillsSeg(frames),
      phoneSeg({ rec: "dineout", ss: 5.6, to: 13.8, captions: [
        { q: { title: "one link later… *dinner's decided.*", sub: "sample restaurants shown" }, from: 0 },
      ], sounds: [{ file: LIKE, t: 2.2 }, { file: BELL, t: 2.7 }] }),
      stillsSeg([cta("Send it to *the group chat*")]),
    ]);
  },

  // 12/8: the veto list, then the one you both liked.
  "12-08-partner-said-no": () => {
    const items = ["sushi", "the thai place", "pizza (again?)", "the new burger spot", "“something light”", "breakfast for dinner"];
    const title = "things my partner said *no* to tonight";
    const frames = [0, 1, 2, 3, 4, 5, 6].map((k) => ({ png: layer(q({ layer: "list", img: "img/menus.jpg", title, items: items.join("|"), n: k })), dur: k === 0 ? 1.2 : 0.75 }));
    frames.push({ png: layer(q({ layer: "list", img: "img/menus.jpg", title, items: items.join("|"), n: 6, tick: "things we both swiped right on: *1*" })), dur: 1.8 });
    return concat("12-08-partner-said-no", [
      stillsSeg(frames, [1, 2, 3, 4, 5, 6].map((k) => ({ file: PASS, t: 1.2 + (k - 1) * 0.75 }))),
      phoneSeg({ rec: "couple", ss: 5.6, to: 13.8, captions: [
        { q: { title: "so we let the app *referee*", sub: "both swipe, it calls the match" }, from: 0, to: 2.6 },
        { q: { title: "date night: *decided.*", sub: "sample restaurants shown" }, from: 2.6 },
      ], sounds: [{ file: LIKE, t: 2.2 }, { file: BELL, t: 2.7 }] }),
      stillsSeg([cta()]),
    ]);
  },

  // 12/12: close-up of the servings stepper scaling a recipe.
  "12-12-it-does-the-math": () => concat("12-12-it-does-the-math", [
    phoneSeg({ rec: "cookin", ss: 9.4, to: 16.5, zoom: 1500, captions: [
      { q: { title: "cooking for 4? *8?*", sub: "ForkIt rescales the whole recipe" }, from: 0, to: 3.2 },
      { q: { title: "cups, grams, cans: *all of it.*", sub: "then share the shopping list" }, from: 3.2 },
    ] }),
    stillsSeg([cta("Swipe right on *dinner in*")]),
  ]),
};

const only = process.argv[2];
for (const [name, build] of Object.entries(REELS)) if (!only || name.startsWith(only)) build();
