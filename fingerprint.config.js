// Makes the app version part of the native fingerprint (runtimeVersion).
//
// Expo's default fingerprint skips app.json `version`, so bumping only the
// version kept the old fingerprint and .eas/workflows/production-builds.yml
// reused the previous binary instead of building one (1.0.5, 2026-12-02).
// With the version hashed here, a version bump gets a new fingerprint, so the
// workflow builds and submits both apps.
//
// Only the version strings are added. The default skip still drops
// ios.buildNumber and android.versionCode, which EAS sets remotely per build
// (appVersionSource "remote" in eas.json).
//
// Trade-off: over-the-air updates only reach builds with the same fingerprint,
// so after a version bump older binaries stop getting updates.

const { expo } = require("./app.json");

/** @type {import("expo/fingerprint").Config} */
module.exports = {
  extraSources: [
    {
      type: "contents",
      id: "appVersion",
      contents: JSON.stringify({
        version: expo.version,
        ios: expo.ios?.version ?? null,
        android: expo.android?.version ?? null,
      }),
      reasons: ["appVersion"],
    },
  ],
};
