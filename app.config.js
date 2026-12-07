const fs = require("fs");
const path = require("path");

const STAGING_HOST = "forkit-server-staging.up.railway.app";

// app.json holds the config; this only adds the Firebase file Android needs
// for push tokens (plus staging invite links on EAS preview builds). The repo
// is public, so google-services.json is gitignored: EAS builds get it from the
// GOOGLE_SERVICES_JSON file env var, local builds from a copy at the repo root.
module.exports = ({ config }) => {
  const local = path.join(__dirname, "google-services.json");
  const googleServicesFile =
    process.env.GOOGLE_SERVICES_JSON ||
    (fs.existsSync(local) ? "./google-services.json" : undefined);

  if (process.env.EAS_BUILD_PROFILE !== "preview") {
    return {
      ...config,
      android: {
        ...config.android,
        ...(googleServicesFile ? { googleServicesFile } : {}),
      },
    };
  }

  const associatedDomains = [...(config.ios?.associatedDomains ?? [])];
  if (!associatedDomains.includes(`applinks:${STAGING_HOST}`)) {
    associatedDomains.push(`applinks:${STAGING_HOST}`);
  }

  const intentFilters = [...(config.android?.intentFilters ?? [])];
  const hasStagingFilter = intentFilters.some(
    (filter) =>
      filter?.autoVerify &&
      Array.isArray(filter.data) &&
      filter.data.some((d) => d?.scheme === "https" && d?.host === STAGING_HOST && d?.pathPrefix === "/join/")
  );
  if (!hasStagingFilter) {
    intentFilters.push({
      action: "VIEW",
      autoVerify: true,
      data: [{ scheme: "https", host: STAGING_HOST, pathPrefix: "/join/" }],
      category: ["BROWSABLE", "DEFAULT"],
    });
  }

  return {
    ...config,
    ios: {
      ...config.ios,
      associatedDomains,
    },
    android: {
      ...config.android,
      ...(googleServicesFile ? { googleServicesFile } : {}),
      intentFilters,
    },
  };
};
