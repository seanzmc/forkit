const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Generated output and agent worktrees/skills, never source.
    ignores: [
      "dist/**",
      "server_dist/**",
      "static-build/**",
      ".expo/**",
      ".claude/**",
      ".local/**",
    ],
  },
  {
    // CommonJS files run under Node.
    files: ["**/*.cjs", "app.config.js"],
    languageOptions: {
      globals: { __dirname: "readonly", __filename: "readonly" },
    },
  },
]);
