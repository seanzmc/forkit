#!/usr/bin/env node
// Starts a store release: node scripts/release-prep.mjs 1.0.6
//
// Does the mechanical part and lists what a person (or agent) still has to
// write, all in the working tree for one PR:
// 1. Sets "version" and "ios.version" in app.json. Merging that PR and pushing
//    the v<next> tag builds both apps and sends them to TestFlight and the Play
//    closed track (fingerprint.config.js puts the version in the native fingerprint).
// 2. Renames "## Version <old>" in store/app-store.md, which store.config.js
//    reads for `npx eas-cli@latest metadata:push --non-interactive`.
// 3. Prints the commits merged since the last version bump, to write the
//    release text from.
//
// See "Cutting a release" in docs/release.md.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appJsonPath = path.join(root, "app.json");
const storePath = path.join(root, "store/app-store.md");

function fail(message) {
  console.error(message);
  process.exit(1);
}

function parse(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v ?? "");
  return m ? m.slice(1).map(Number) : null;
}

function greater(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

const next = process.argv[2];
if (!parse(next)) fail("Usage: node scripts/release-prep.mjs <major.minor.patch>, e.g. 1.0.6");

const appJsonText = fs.readFileSync(appJsonPath, "utf8");
const { expo } = JSON.parse(appJsonText);
const current = expo.ios?.version ?? expo.version;
if (expo.version !== current) {
  fail(`app.json has version ${expo.version} but ios.version ${current}; make them equal first.`);
}
if (!greater(parse(next), parse(current))) fail(`${next} is not higher than the current ${current}.`);

// Text replace keeps app.json's formatting; exactly the two version keys match.
const versionKey = `"version": "${current}"`;
const count = appJsonText.split(versionKey).length - 1;
if (count !== 2) fail(`Expected 2 × ${versionKey} in app.json (version, ios.version), found ${count}.`);
fs.writeFileSync(appJsonPath, appJsonText.replaceAll(versionKey, `"version": "${next}"`));

const store = fs.readFileSync(storePath, "utf8");
const heading = `## Version ${current}`;
if (!store.includes(`${heading}\n`)) fail(`store/app-store.md has no "${heading}" section.`);
fs.writeFileSync(storePath, store.replace(`${heading}\n`, `## Version ${next}\n`));

const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const lastBump = git("log", "-1", "--format=%H", `-G"version": "${current}"`, "--", "app.json");
const commits = lastBump
  ? git("log", "--format=%h %ad %s", "--date=short", `${lastBump}..HEAD`)
      .split("\n")
      .filter((l) => l && !l.includes("[skip eas]"))
  : [];

console.log(`app.json and store/app-store.md now say ${next} (was ${current}).\n`);
console.log(`Changes since ${current} (${lastBump ? lastBump.slice(0, 7) : "unknown"}), app commits only:`);
console.log(commits.length ? commits.map((c) => `  ${c}`).join("\n") : "  (none found)");
console.log(`
Still to write in this PR (describe what users see, in on-screen words):
  store/app-store.md   Version ${next}: What's New; Promotional text and Keywords if they should change
  store/app-store.md   TestFlight: Beta App Description, What to Test
  store/google-play.md Testing track notes: Release notes (500 chars)
  store/screenshots/   retake if a pictured screen changed (see store/README.md)
Then: node store/check-lengths.js --fix
After merging to main, tag and push to trigger the EAS builds:
  git tag v${next} && git push origin v${next}
Once the ${next} build processes: npx eas-cli@latest metadata:push --non-interactive (needs STORE_COPYRIGHT), add the build to
Friends in TestFlight, and submit for App Review. Full list: docs/release.md "Cutting a release".`);
