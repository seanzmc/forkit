// Railway Infrastructure as Code for the ForkIt server. Railway does not read
// this file on deploy: changes take effect only through `railway config plan`
// and `railway config apply`.
import { defineRailway, github, project, service } from "railway/iac";

// Runtime inputs that require a Railway redeploy. Docs, store listings, and
// client-only changes are excluded so merging them does not restart the server
// and drop live in-memory rooms. Keep in sync with
// .github/workflows/verify-deploy.yml and SERVER_PATHS in scripts/sync-status.mjs.
const SERVER_WATCH_PATTERNS = [
  "server/**",
  "lib/food-data.ts",
  "lib/recipes.ts",
  "shared/**",
  "assets/dishes/**",
  "assets/sounds/**",
  "assets/images/icon.svg",
  "assets/images/icon.png",
  "assets/images/favicon.png",
  "assets/images/splash-crossed-forks.webp",
  "assets/images/splash-fork-flight.webp",
  "app.json",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
];

export default defineRailway(() => {
  const baseServiceConfig = {
    // "Wait for CI" (checkSuites) must stay off: on, Railway waits for
    // verify-deploy while verify-deploy waits for Railway, and every deploy is skipped.
    source: github("seanzmc/forkit", { branch: "main", checkSuites: false }),
    build: {
      builder: "NIXPACKS" as const,
      buildCommand: "npm run server:build",
      watchPatterns: SERVER_WATCH_PATTERNS,
    },
    start: "npm run server:prod",
    healthcheck: "/api/health",
    healthcheckTimeout: 30,
    // Session state is an in-memory Map per service; a second replica would split sessions.
    replicas: 1,
    deploy: { restartPolicyType: "ON_FAILURE" as const, restartPolicyMaxRetries: 10 },
  };

  const forkitServer = service("forkit-server", baseServiceConfig);

  const forkitServerStaging = service("forkit-server-staging", {
    ...baseServiceConfig,
    networking: {
      serviceDomains: {
        "forkit-server-staging.up.railway.app": {},
      },
    },
  });

  return project("forkit", {
    // Variables (API keys) stay in the Railway dashboard; this file never reads
    // or writes them. The repo is public, so they must never land here.
    // (The CLI reads this key; railway 3.16's types don't declare it yet.)
    variables: { managed: false },
    resources: [forkitServer, forkitServerStaging],
  });
});
