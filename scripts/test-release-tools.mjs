import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prepareReleaseEdits } from "./release-prep.mjs";
import version from "./version.cjs";

const { compareSemver, isGreaterSemver, parseSemver, validateNativeVersionChange } = version;

describe("version helpers", () => {
  it("parses and compares semantic versions numerically", () => {
    assert.deepEqual(parseSemver("1.0.7"), [1, 0, 7]);
    assert.equal(parseSemver("1.0"), null);
    assert.equal(parseSemver("v1.0.7"), null);
    assert.equal(isGreaterSemver("1.0.10", "1.0.9"), true);
    assert.equal(isGreaterSemver("1.1.0", "1.0.99"), true);
    assert.equal(isGreaterSemver("1.0.7", "1.0.7"), false);
    assert.equal(compareSemver("1.0.6", "1.0.7"), -1);
  });
});

describe("validateNativeVersionChange", () => {
  const sameHash = { ios: "aaa", android: "bbb" };
  const changedHash = { ios: "ccc", android: "bbb" };
  const app = (versionStr, iosVersionStr = versionStr) => ({
    expo: { version: versionStr, ios: { version: iosVersionStr } },
  });

  it("allows no iOS native change when version is unchanged or bumped", () => {
    assert.equal(
      validateNativeVersionChange({
        baseHashes: sameHash,
        headHashes: sameHash,
        baseAppJson: app("1.0.7"),
        headAppJson: app("1.0.7"),
      }).ok,
      true,
    );
  });

  it("allows iOS native change when version is bumped numerically", () => {
    assert.equal(
      validateNativeVersionChange({
        baseHashes: sameHash,
        headHashes: changedHash,
        baseAppJson: app("1.0.9"),
        headAppJson: app("1.0.10"),
      }).ok,
      true,
    );
  });

  it("rejects iOS native change when version is unchanged without label", () => {
    const res = validateNativeVersionChange({
      baseHashes: sameHash,
      headHashes: changedHash,
      baseAppJson: app("1.0.7"),
      headAppJson: app("1.0.7"),
      sameVersionBuild: false,
    });
    assert.equal(res.ok, false);
    assert.match(res.message, /same-version-build/);
  });

  it("allows equal version with same-version-build label", () => {
    const res = validateNativeVersionChange({
      baseHashes: sameHash,
      headHashes: changedHash,
      baseAppJson: app("1.0.7"),
      headAppJson: app("1.0.7"),
      sameVersionBuild: true,
    });
    assert.equal(res.ok, true);
  });

  it("rejects downgrades even with same-version-build or unchanged fingerprint", () => {
    for (const headHashes of [sameHash, changedHash]) {
      for (const sameVersionBuild of [false, true]) {
        const res = validateNativeVersionChange({
          baseHashes: sameHash,
          headHashes,
          baseAppJson: app("1.0.10"),
          headAppJson: app("1.0.9"),
          sameVersionBuild,
        });
        assert.equal(res.ok, false);
        assert.match(res.message, /downgraded/);
      }
    }
  });

  it("rejects mismatched version and ios.version", () => {
    const res = validateNativeVersionChange({
      baseHashes: sameHash,
      headHashes: changedHash,
      baseAppJson: app("1.0.7"),
      headAppJson: app("1.0.8", "1.0.7"),
    });
    assert.equal(res.ok, false);
    assert.match(res.message, /must match/);
  });
});

describe("prepareReleaseEdits", () => {
  const sampleAppJson = JSON.stringify(
    { expo: { name: "ForkIt", version: "1.0.7", ios: { version: "1.0.7" } } },
    null,
    2,
  );
  const sampleStore = [
    "# App Store listing",
    "",
    "## Version 1.0.7",
    "",
    "**What's New** [12 / 4000]",
    "",
    "```",
    "Bug fixes.",
    "```",
    "",
  ].join("\n");

  it("fails before producing writes when store heading or What's New is missing", () => {
    assert.throws(
      () =>
        prepareReleaseEdits({
          next: "1.0.8",
          appJsonText: sampleAppJson,
          storeText: "# Missing section\n",
          changelogText: "",
        }),
      /no "## Version 1\.0\.7" section/,
    );
    assert.throws(
      () =>
        prepareReleaseEdits({
          next: "1.0.8",
          appJsonText: sampleAppJson,
          storeText: "## Version 1.0.7\n\nNo notes\n",
          changelogText: "",
        }),
      /What's New/,
    );
  });

  it("rejects non-increasing versions and mismatched root/ios versions", () => {
    assert.throws(
      () =>
        prepareReleaseEdits({
          next: "1.0.7",
          appJsonText: sampleAppJson,
          storeText: sampleStore,
        }),
      /not higher/,
    );
    const mismatched = JSON.stringify({ expo: { version: "1.0.7", ios: { version: "1.0.6" } } });
    assert.throws(
      () =>
        prepareReleaseEdits({
          next: "1.0.8",
          appJsonText: mismatched,
          storeText: sampleStore,
        }),
      /make them equal/,
    );
  });

  it("updates app.json, renames store heading, and archives What's New into CHANGELOG.md", () => {
    const res = prepareReleaseEdits({
      next: "1.0.8",
      appJsonText: sampleAppJson,
      storeText: sampleStore,
      changelogText: "# Changelog\n\n## 1.0.6\n\nOlder notes.\n",
      date: "2026-12-06",
    });
    assert.equal(res.current, "1.0.7");
    assert.equal(JSON.parse(res.nextAppJsonText).expo.version, "1.0.8");
    assert.equal(JSON.parse(res.nextAppJsonText).expo.ios.version, "1.0.8");
    assert.match(res.nextStoreText, /^## Version 1\.0\.8$/m);
    assert.equal(res.changelogUpdated, true);
    assert.match(res.nextChangelogText, /## 1\.0\.7 — 2026-12-06\n\nBug fixes\.\n\n## 1\.0\.6/);
  });

  it("does not duplicate an already-archived version in CHANGELOG.md", () => {
    const existing = "# Changelog\n\n## 1.0.7\n\nBug fixes.\n";
    const res = prepareReleaseEdits({
      next: "1.0.8",
      appJsonText: sampleAppJson,
      storeText: sampleStore,
      changelogText: existing,
    });
    assert.equal(res.changelogUpdated, false);
    assert.equal(res.nextChangelogText, existing);
  });
});
