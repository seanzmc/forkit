const fs = require("fs");
const path = require("path");
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require("expo/config-plugins");

const DATA_EXTRACTION_RULES_XML = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
    <exclude domain="root" path="." />
    <exclude domain="file" path="." />
    <exclude domain="database" path="." />
    <exclude domain="sharedpref" path="." />
    <exclude domain="external" path="." />
  </cloud-backup>
  <device-transfer>
    <exclude domain="root" path="." />
    <exclude domain="file" path="." />
    <exclude domain="database" path="." />
    <exclude domain="sharedpref" path="." />
    <exclude domain="external" path="." />
  </device-transfer>
</data-extraction-rules>
`;

const RELEASE_MANIFEST_XML = `<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">
  <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" tools:node="remove" />
</manifest>
`;

/**
 * Configures Android 12+ backup/transfer exclusion rules for credentials and
 * swipe records, and strips `SYSTEM_ALERT_WINDOW` in release builds only.
 */
module.exports = function withAndroidHardening(config) {
  config = withAndroidManifest(config, (modConfig) => {
    const mainApplication = AndroidConfig.Manifest.getMainApplicationOrThrow(modConfig.modResults);
    mainApplication.$["android:dataExtractionRules"] = "@xml/data_extraction_rules";
    return modConfig;
  });

  config = withDangerousMod(config, [
    "android",
    async (modConfig) => {
      const androidRoot = modConfig.modRequest.platformProjectRoot;
      const rulesPath = path.join(
        androidRoot,
        "app",
        "src",
        "main",
        "res",
        "xml",
        "data_extraction_rules.xml"
      );
      fs.mkdirSync(path.dirname(rulesPath), { recursive: true });
      fs.writeFileSync(rulesPath, DATA_EXTRACTION_RULES_XML, "utf8");

      const releaseManifestPath = path.join(
        androidRoot,
        "app",
        "src",
        "release",
        "AndroidManifest.xml"
      );
      fs.mkdirSync(path.dirname(releaseManifestPath), { recursive: true });
      fs.writeFileSync(releaseManifestPath, RELEASE_MANIFEST_XML, "utf8");

      return modConfig;
    },
  ]);

  return config;
};
