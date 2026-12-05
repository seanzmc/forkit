# ForkIt

A group food-decision app. Friends join a room with a 6-character code, swipe on dish cards, and get a match when most of the room likes the same thing. Expo Router app (iOS, Android, web) with an Express + WebSocket server.

## Run it locally

Needs Node 22 or later.

```bash
npm ci
npx expo customize tsconfig.json   # once per fresh checkout; generates expo-env.d.ts
npm run server:dev                 # server on :5000
npm start                          # Expo on :8081 (EXPO_PUBLIC_DOMAIN defaults to localhost:5000)
```

Both processes must run. On a real phone, set `EXPO_PUBLIC_DOMAIN` to your computer's LAN address and port 5000 ([docs/environment.md](docs/environment.md)).

## Checks

```bash
npm run typecheck
npm run lint
node --test scripts/android-testers/tests/workflow.cjs
```

CI runs these plus a server build and a smoke test ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

## Where things are explained

- [CLAUDE.md](CLAUDE.md): rules for every change, for people and coding agents alike ([AGENTS.md](AGENTS.md) points to it)
- [CONTRIBUTING.md](CONTRIBUTING.md): branch, PR and merge flow
- [docs/architecture.md](docs/architecture.md): how the app and server work
- [docs/environment.md](docs/environment.md): environment variables
- [docs/release.md](docs/release.md): deploys, store builds and keeping everything in sync
- [store/README.md](store/README.md): store listings
- [SECURITY.md](SECURITY.md): how to report security or privacy issues privately
- [LICENSE](LICENSE): ForkIt code copyright notice (All Rights Reserved, Seanzmc LLC); third-party media notices live in [store/content-rights.md](store/content-rights.md)

Merging to `main` deploys the server; store builds run on `v*` tags and OTA updates are triggered manually.
