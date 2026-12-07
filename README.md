# ForkIt

A group food-decision app. Friends join a room with a 6-character code, swipe on dish cards, and get a match when most of the room likes the same thing. Expo Router app (iOS, Android, web) with an Express + WebSocket server.

## Run it locally

Needs Node 22.13+ (or a current LTS release; see [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/)).

```bash
npm ci
npx expo customize tsconfig.json   # once per fresh checkout; generates expo-env.d.ts
cp .env.example .env               # edit .env as needed (optional keys may stay blank)
```

Both processes must run in separate terminals. Load `.env` before starting each one:

```bash
# Terminal 1 — server on :5000
set -a && source .env && set +a && npm run server:dev

# Terminal 2 — Expo on :8081 (web / simulator using EXPO_PUBLIC_DOMAIN from .env)
set -a && source .env && set +a && npm start
```

On a physical phone, set `EXPO_PUBLIC_DOMAIN` to your computer's LAN address and port 5000 ([docs/environment.md](docs/environment.md)):

```bash
EXPO_PUBLIC_DOMAIN=192.168.1.42:5000 npm start
```

## Checks

```bash
npm run typecheck
npm run lint
npx tsx --test scripts/test-matching.ts
npx tsx --test scripts/test-server-guardrails.ts
node --test scripts/test-sync-status.mjs
node --test scripts/test-release-tools.mjs
node --test scripts/android-testers/tests/workflow.cjs
```

CI runs all of these plus `node store/check-lengths.js`, a server build, a live boot/health/create-session smoke test (`scripts/test-swipe-progress.mjs`, `scripts/test-match-push.ts`), mobile bundle exports (`expo export --platform ios --platform android`) when mobile files change, and release config/version checks ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

## Where things are explained

- [CLAUDE.md](CLAUDE.md): rules for every change, for people and coding agents alike ([AGENTS.md](AGENTS.md) points to it)
- [CONTRIBUTING.md](CONTRIBUTING.md): branch, PR and merge flow
- [docs/architecture.md](docs/architecture.md): how the app and server work
- [docs/environment.md](docs/environment.md): environment variables
- [docs/release.md](docs/release.md): deploys, store builds and keeping everything in sync
- [CHANGELOG.md](CHANGELOG.md): archived store release notes by version
- [store/README.md](store/README.md): store listings
- [SECURITY.md](SECURITY.md): how to report security or privacy issues privately
- [LICENSE](LICENSE): ForkIt code copyright notice (All Rights Reserved, Seanzmc LLC); third-party media notices live in [store/content-rights.md](store/content-rights.md)

Merging to `main` deploys the server; store builds run on `v*` tags and OTA updates are triggered manually.
