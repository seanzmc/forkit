#!/usr/bin/env node
/**
 * Checks whether an existing EAS build still needs store submission.
 *
 * Prints only "true" or "false" to stdout so workflow steps can capture the
 * output cleanly, and writes human-readable diagnostics to stderr.
 *
 * Usage:
 *   node scripts/check-submission-status.mjs <ios|android> <build-id> [--verify-build]
 */

import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const VALID_PLATFORMS = new Set(["ios", "android"]);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DONE_OR_ACTIVE_STATUSES = new Set(["FINISHED", "IN_PROGRESS", "IN_QUEUE", "NEW"]);
const RETRYABLE_STATUSES = new Set(["ERRORED", "CANCELED"]);
// `eas submit:list --limit` is capped at 50 per query.
export const SUBMISSION_PAGE_SIZE = 50;
// Upper bound on pages fetched; exceeding it fails closed instead of submitting.
export const MAX_SUBMISSION_PAGES = 40;

/**
 * Returns true if the supplied value is a valid EAS UUID build identifier.
 * @param {unknown} buildId
 * @returns {boolean}
 */
export function isValidBuildId(buildId) {
  return typeof buildId === "string" && UUID_REGEX.test(buildId);
}

/**
 * Validates that an EAS build payload is finished and matches the target platform/id.
 * @param {unknown} build
 * @param {{ platform: string, buildId: string }} expected
 */
export function validateBuildForSubmission(build, { platform, buildId }) {
  if (!VALID_PLATFORMS.has(platform)) {
    throw new Error(`Invalid platform "${platform}". Expected one of: ios, android.`);
  }
  if (!isValidBuildId(buildId)) {
    throw new Error(`Invalid EAS build ID "${buildId}". Expected a UUID.`);
  }
  if (!build || typeof build !== "object" || Array.isArray(build)) {
    throw new Error(`Unexpected build payload for ${buildId}.`);
  }

  const record = /** @type {Record<string, unknown>} */ (build);
  if (record.id !== buildId) {
    throw new Error(`Build ID mismatch: expected ${buildId}, got ${String(record.id ?? "unknown")}.`);
  }

  const actualPlatform = typeof record.platform === "string" ? record.platform.toLowerCase() : "";
  if (actualPlatform !== platform) {
    throw new Error(
      `Platform mismatch for build ${buildId}: expected ${platform}, got ${String(record.platform ?? "unknown")}.`
    );
  }

  const actualStatus = typeof record.status === "string" ? record.status.toUpperCase() : "";
  if (actualStatus !== "FINISHED") {
    throw new Error(
      `Build ${buildId} is not ready for submission (status: ${String(record.status ?? "unknown")}).`
    );
  }
}

/**
 * Decides whether a build should be submitted based on prior EAS submissions.
 * Fails closed (throws) on malformed payloads or unknown statuses so a bad lookup
 * never triggers a duplicate submission.
 *
 * @param {unknown} submissions
 * @param {string} buildId
 * @returns {{ shouldSubmit: boolean, reason: string }}
 */
export function evaluateSubmissionRetry(submissions, buildId) {
  if (!isValidBuildId(buildId)) {
    throw new Error(`Invalid EAS build ID "${buildId}". Expected a UUID.`);
  }
  if (!Array.isArray(submissions)) {
    throw new Error("Expected EAS submit:list output to be a JSON array.");
  }

  const matching = [];
  for (const item of submissions) {
    if (!item || typeof item !== "object") {
      throw new Error("Unexpected non-object entry in EAS submit:list output.");
    }
    const sub = /** @type {Record<string, unknown>} */ (item);
    const submittedBuild = /** @type {Record<string, unknown> | null | undefined} */ (sub.submittedBuild);
    if (submittedBuild?.id !== buildId) {
      continue;
    }

    const status = typeof sub.status === "string" ? sub.status.toUpperCase() : "";
    if (!DONE_OR_ACTIVE_STATUSES.has(status) && !RETRYABLE_STATUSES.has(status)) {
      throw new Error(
        `Unexpected submission status "${String(sub.status ?? "unknown")}" for build ${buildId}.`
      );
    }
    matching.push({ id: sub.id, status });
  }

  if (matching.length === 0) {
    return { shouldSubmit: true, reason: "no prior submission found for build" };
  }

  const finished = matching.find((sub) => sub.status === "FINISHED");
  if (finished) {
    return {
      shouldSubmit: false,
      reason: `submission ${String(finished.id ?? "")} already FINISHED`.trim(),
    };
  }

  const active = matching.find((sub) => DONE_OR_ACTIVE_STATUSES.has(sub.status));
  if (active) {
    return {
      shouldSubmit: false,
      reason: `submission ${String(active.id ?? "")} is ${active.status}`.trim(),
    };
  }

  return {
    shouldSubmit: true,
    reason: `all ${matching.length} prior submission(s) ended with ${matching.map((m) => m.status).join(", ")}`,
  };
}

/**
 * Collects the full submission history by following offset pagination until a
 * short page is returned. Fails closed on a malformed page or when the history
 * exceeds `maxPages`, so a truncated lookup never permits a duplicate submit.
 *
 * @param {(offset: number, limit: number) => unknown} fetchPage
 * @param {{ pageSize?: number, maxPages?: number }} [options]
 * @returns {unknown[]}
 */
export function fetchAllSubmissions(
  fetchPage,
  { pageSize = SUBMISSION_PAGE_SIZE, maxPages = MAX_SUBMISSION_PAGES } = {}
) {
  const all = [];
  for (let page = 0; page < maxPages; page++) {
    const items = fetchPage(page * pageSize, pageSize);
    if (!Array.isArray(items)) {
      throw new Error("Expected EAS submit:list output to be a JSON array.");
    }
    all.push(...items);
    if (items.length < pageSize) {
      return all;
    }
  }
  throw new Error(
    `Submission history exceeds ${maxPages * pageSize} entries; refusing to decide without the full list.`
  );
}

/**
 * Runs an EAS CLI command and parses its JSON stdout.
 * Falls back to `npx --yes eas-cli@latest` if `eas` is not on PATH.
 * @param {string[]} args
 * @returns {unknown}
 */
function runEasJson(args) {
  const execOpts = {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  };

  let stdout;
  try {
    stdout = execFileSync("eas", args, execOpts);
  } catch (err) {
    if (err && typeof err === "object" && "code" in err && err.code === "ENOENT") {
      stdout = execFileSync("npx", ["--yes", "eas-cli@latest", ...args], execOpts);
    } else {
      throw err;
    }
  }

  return JSON.parse(stdout);
}

/**
 * Parses CLI arguments.
 * @param {string[]} argv
 * @returns {{ platform: string, buildId: string, verifyBuild: boolean }}
 */
function parseArgs(argv) {
  const positional = [];
  let verifyBuild = false;

  for (const arg of argv) {
    if (arg === "--verify-build") {
      verifyBuild = true;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown flag "${arg}".`);
    } else {
      positional.push(arg);
    }
  }

  if (positional.length !== 2) {
    throw new Error(
      "Usage: node scripts/check-submission-status.mjs <ios|android> <build-id> [--verify-build]"
    );
  }

  const [platform, buildId] = positional;
  if (!VALID_PLATFORMS.has(platform)) {
    throw new Error(`Invalid platform "${platform}". Expected ios or android.`);
  }
  if (!isValidBuildId(buildId)) {
    throw new Error(`Invalid build ID "${buildId}". Expected a UUID.`);
  }

  return { platform, buildId, verifyBuild };
}

function main() {
  const { platform, buildId, verifyBuild } = parseArgs(process.argv.slice(2));

  if (verifyBuild) {
    // build:view accepts only --json (it already runs non-interactively).
    const build = runEasJson(["build:view", buildId, "--json"]);
    validateBuildForSubmission(build, { platform, buildId });
    console.error(`Verified ${platform} build ${buildId} has status FINISHED.`);
  }

  const submissions = fetchAllSubmissions((offset, limit) =>
    runEasJson([
      "submit:list",
      "--platform",
      platform,
      "--offset",
      String(offset),
      "--limit",
      String(limit),
      "--json",
      "--non-interactive",
    ])
  );
  const result = evaluateSubmissionRetry(submissions, buildId);
  console.error(
    `Submission check for ${platform} build ${buildId}: should_submit=${result.shouldSubmit} (${result.reason})`
  );
  process.stdout.write(`${result.shouldSubmit}\n`);
}

const isDirectRun =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  try {
    main();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Error checking EAS submission status: ${message}`);
    process.exit(1);
  }
}
