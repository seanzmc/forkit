#!/usr/bin/env node
// Fails a PR that changes iOS native code (the Expo fingerprint) without
// bumping the iOS app version in app.json.
//
// Tagging a release with a native change makes .eas/workflows/production-builds.yml
// build and submit new binaries. Once a version is approved, App Store Connect
// refuses new builds for it ("The train version '1.0.4' is closed", build 19,
// 2026-12-02), so the build is wasted and testers never get it. The iOS
// version is ios.version when set (it overrides the root version), else
// version. Android is not checked: Play only needs a new versionCode, which
// EAS increments for every build.
//
// While a version is still in TestFlight and not yet approved, more native
// builds of it are fine: add the PR label "same-version-build" to skip this
// check (CI passes the label in via SAME_VERSION_BUILD=1).
//
// Usage: node scripts/check-native-version.cjs <base checkout> <head checkout>
// Each checkout needs its own node_modules (npm ci), so each fingerprint is
// computed the way EAS would compute it for that commit.

const path = require("path");

async function inspect(dir) {
  const root = path.resolve(dir);
  const { createFingerprintAsync } = require(
    path.join(root, "node_modules/@expo/fingerprint"),
  );
  const { expo } = require(path.join(root, "app.json"));
  const hashes = {};
  for (const platform of ["ios", "android"]) {
    const fp = await createFingerprintAsync(root, {
      platforms: [platform],
      silent: true,
    });
    hashes[platform] = fp.hash;
  }
  return { hashes, iosVersion: expo.ios?.version ?? expo.version };
}

async function main() {
  const [baseDir, headDir] = process.argv.slice(2);
  if (!baseDir || !headDir) {
    console.error("Usage: check-native-version.cjs <base dir> <head dir>");
    process.exit(2);
  }
  const base = await inspect(baseDir);
  const head = await inspect(headDir);

  console.log(`iOS version: ${base.iosVersion} -> ${head.iosVersion}`);
  for (const p of ["ios", "android"]) {
    console.log(`${p} fingerprint: ${base.hashes[p]} -> ${head.hashes[p]}`);
  }

  if (base.hashes.ios === head.hashes.ios) {
    console.log("No iOS native change: no new iOS build to be rejected.");
    return;
  }
  if (base.iosVersion !== head.iosVersion) {
    console.log("iOS native change with an iOS version bump: OK.");
    return;
  }
  if (process.env.SAME_VERSION_BUILD === "1") {
    console.log(
      'iOS native change without an iOS version bump, allowed by the "same-version-build" label.',
    );
    return;
  }
  console.error(
    [
      `iOS native change without an iOS version bump (still ${head.iosVersion}).`,
      "Merging builds a new iOS binary, and App Store Connect rejects new builds of an approved version.",
      'Bump "version" and "ios.version" in app.json, or, if this version is not approved yet,',
      'add the PR label "same-version-build".',
    ].join("\n"),
  );
  process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
