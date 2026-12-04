/* global __dirname */
// App Store listing for `eas metadata:push` (npx eas-cli@latest metadata:push --non-interactive), built from
// store/app-store.md so the listing text has one source: the markdown that PRs
// review. eas.json points submit.production.ios.metadataPath here.
//
// What this sends to App Store Connect:
// - App Information: name, subtitle, categories.
// - The "## Version x.y.z" section of store/app-store.md, which must match the
//   iOS version in app.json: promotional text, keywords, description, What's
//   New, support / marketing / privacy URLs. Pushing creates that version in
//   App Store Connect if it doesn't exist yet.
// - Screenshots from store/screenshots/ (uploaded when a file's name or size
//   differs from what App Store Connect has, deleted when dropped from here).
//
// What it leaves alone: review contact details and notes, age rating, release
// settings, TestFlight text, and video previews. Keep every preview type in
// PREVIEWS: eas-cli deletes the previews of any type missing from the config.
// A listed file that doesn't exist locally is skipped, so the live preview
// stays as it is.
//
// Copyright comes from the STORE_COPYRIGHT environment variable (e.g.
// "2026 <account holder's legal name>") to keep the name out of this public
// repo. eas-cli would clear the copyright if the version were sent without
// one, so this file refuses to load without it.

const fs = require("fs");
const path = require("path");

const MARKDOWN = path.join(__dirname, "store/app-store.md");

// App Store Connect display type -> folder in store/screenshots/.
const SCREENSHOTS = {
  APP_IPHONE_67: "store/screenshots/iphone-1320x2868",
  APP_IPHONE_61: "store/screenshots/iphone-1206x2622",
  APP_IPHONE_DUO: "store/screenshots/iphone-duo",
};

// Video previews. The files are too big for the repo: copy them from the
// ForkIt Media library ("6 App & Store/Store Listing Previews", the 16-second
// "Fast Match" cut) into
// store/previews/ (gitignored) before pushing. A listed file that isn't there
// is skipped and the live preview stays. To replace one, give the new file a
// new name and update it here; eas-cli matches by file name and size.
// eas-cli 27.11 can't upload IPHONE_DUO previews ("Unknown preview type"), so
// upload the Duo video by hand in App Store Connect (the -duo file is the same
// cut at a lower bitrate, under the 10 MB browser-upload limit). Keep the
// entry: an unlisted type would have its live preview deleted.
const PREVIEWS = {
  IPHONE_67: {
    path: "store/previews/1.0.5-fast-match.mp4",
    previewFrameTimeCode: "00:00:12:15",
  },
  IPHONE_61: {
    path: "store/previews/1.0.5-fast-match.mp4",
    previewFrameTimeCode: "00:00:12:15",
  },
  IPHONE_DUO: {
    path: "store/previews/1.0.5-fast-match-duo.mp4",
    previewFrameTimeCode: "00:00:12:15",
  },
};

const CATEGORIES = {
  "food & drink": "FOOD_AND_DRINK",
  lifestyle: "LIFESTYLE",
  travel: "TRAVEL",
  social: "SOCIAL_NETWORKING",
  utilities: "UTILITIES",
};

/** Splits the markdown into `## ` sections: { heading: lines }. */
function sections(markdown) {
  const out = {};
  let current = null;
  for (const line of markdown.split("\n")) {
    const m = line.match(/^## (.+)$/);
    if (m) {
      current = m[1].trim();
      out[current] = [];
    } else if (current) {
      out[current].push(line);
    }
  }
  return out;
}

/** The fenced block after the `**Label**` line in a section. */
function field(lines, label) {
  const i = lines.findIndex((l) => l.startsWith(`**${label}**`));
  if (i < 0) throw new Error(`store/app-store.md: no "${label}" field`);
  const start = lines.indexOf("```", i + 1);
  const end = lines.indexOf("```", start + 1);
  if (start < 0 || end < 0) {
    throw new Error(`store/app-store.md: "${label}" has no fenced block`);
  }
  return lines.slice(start + 1, end).join("\n").trim();
}

/** A `**Label:** value` line in a section, mapped to a category id. */
function category(lines, label) {
  const line = lines.find((l) => l.startsWith(`**${label}:**`));
  const name = line?.slice(`**${label}:**`.length).trim().toLowerCase();
  const id = name && CATEGORIES[name];
  if (!id) throw new Error(`store/app-store.md: unknown ${label} "${name}"`);
  return id;
}

function screenshots() {
  const out = {};
  for (const [type, dir] of Object.entries(SCREENSHOTS)) {
    const files = fs
      .readdirSync(path.join(__dirname, dir))
      .filter((f) => f.endsWith(".png"))
      .sort();
    if (files.length) out[type] = files.map((f) => `${dir}/${f}`);
  }
  return out;
}

function buildConfig() {
  const { expo } = require("./app.json");
  const version = expo.ios?.version ?? expo.version;
  const all = sections(fs.readFileSync(MARKDOWN, "utf8"));

  const appInfo = all["App Information (app-level)"];
  const versionSection = all[`Version ${version}`];
  if (!appInfo) throw new Error("store/app-store.md: no App Information section");
  if (!versionSection) {
    const found = Object.keys(all).filter((h) => h.startsWith("Version "));
    throw new Error(
      `store/app-store.md has ${found.join(", ") || "no version section"}, but app.json's iOS version is ${version}. Rename the section (node scripts/release-prep.mjs does this) before pushing.`,
    );
  }

  const copyright = process.env.STORE_COPYRIGHT?.trim();
  if (!copyright) {
    throw new Error(
      "Set STORE_COPYRIGHT (e.g. \"2026 <legal name>\"): without it eas-cli would clear the App Store copyright.",
    );
  }

  return {
    configVersion: 0,
    apple: {
      version,
      copyright,
      categories: [category(appInfo, "Primary category"), category(appInfo, "Secondary category")],
      info: {
        "en-US": {
          title: field(appInfo, "Name"),
          subtitle: field(appInfo, "Subtitle"),
          promoText: field(versionSection, "Promotional text"),
          keywords: field(versionSection, "Keywords").split(",").map((k) => k.trim()).filter(Boolean),
          description: field(versionSection, "Description"),
          releaseNotes: field(versionSection, "What's New"),
          supportUrl: field(versionSection, "Support URL"),
          marketingUrl: field(versionSection, "Marketing URL"),
          privacyPolicyUrl: field(versionSection, "Privacy Policy URL"),
          screenshots: screenshots(),
          previews: PREVIEWS,
        },
      },
    },
  };
}

module.exports = buildConfig();
