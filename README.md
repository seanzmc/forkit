# ForkIt

A group food-decision app. Friends join a room with a six-character code and swipe on dish cards. Cook In matches a recipe. Dine Out matches a restaurant and picks its most-liked dish. Both require a strict majority and at least two people. Expo Router app (iOS, Android, web) with an Express and WebSocket server.

<a href="https://buymeacoffee.com/seanzmc"><img src=".github/buy-me-a-coffee.svg" alt="Buy me a coffee" height="48"></a>

## Run it locally

Use a Node version in [package.json](package.json) under `engines.node`. CI uses Node 22 (22.13 or later in that series).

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
npm run test:unit
```

[CI](.github/workflows/ci.yml) also checks the store listing and Expo config, builds and smoke-tests the server and website, and checks native versions on PRs. Mobile bundles are exported on pushes to `main` and on PRs that change the listed bundle inputs.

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

Railway deploys the services whose watched files change on `main`. Production mobile builds run on `v*` tags or manual dispatch. Production OTA updates are manual. See [release triggers](docs/release.md#keeping-every-part-current).
