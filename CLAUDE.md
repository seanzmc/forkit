# CLAUDE.md

ForkIt: a group food-decision app. Members join a room by 6-char code, swipe on dish cards, and the server declares a match when a majority likes the same thing. Expo Router (React Native + web) front end, Express + `ws` back end. Expo SDK 58 / React Native 0.88 / React 19.3 / TypeScript 6.

## Commands

```bash
npm run server:dev    # Express + WebSocket on :5000 (tsx, no watch); also shows the website locally
npx tsx website/index.ts   # the website alone, on :5001
npm start             # plain `expo start` for local dev
npm run typecheck     # tsc --noEmit
npm run lint          # eslint on the whole repo, no warnings allowed; lint:fix to fix
npm run test:unit     # all offline unit test suites (matching, reducer, hardening, guardrails, release/sync/cleanup, tester workflow)
npm run sync:status   # are local main, its node_modules, the server and both apps on origin/main?
node scripts/cleanup-branches.mjs   # report merged/stale branches and idle worktrees; --apply removes them (backs up first)
node scripts/release-prep.mjs 1.0.6   # start a store release (docs/release.md#cutting-a-release)
npx eas-cli@latest workflow:run .eas/workflows/production-updates.yml   # publish a manual production OTA update
npx eas-cli@latest metadata:push --non-interactive    # send App Store listing text + screenshots (needs STORE_COPYRIGHT)
```

The app needs both processes running. There is no `npm test`. Local checks are typecheck, lint, and `npm run test:unit`; CI's smoke-test step also boots the server and runs `scripts/test-swipe-progress.mjs` and `scripts/test-match-push.ts` against it. CI (`.github/workflows/ci.yml`) also builds the server, runs a boot/health/create-session smoke test, and asserts release-critical `app.json` values. In a fresh worktree, run `npm ci && npx expo customize tsconfig.json` before typecheck, lint or tests (`expo customize` generates the gitignored `expo-env.d.ts`, without which typecheck fails with implicit-any errors).

## Rules for every coding agent

[AGENTS.md](AGENTS.md) points Codex here.

- **Never work in the main checkout.** Don't switch branches or edit files in `~/Projects/Fork-it`; use a worktree or a clone. It must stay on a clean `main`, or the sync agent stops updating it and Metro and the server run from it serve stale code.
- **Clean up after yourself.** A worktree costs about 1 GB (`node_modules`), and up to 5 GB more after a local native build. Delete the generated `ios/` and `android/` folders once that build is done. After the task's PR merges or closes, remove its worktree from the main checkout with `git worktree remove <path>`. As a backstop, the sync agent removes finished worktrees once a day (work in `main`, nothing unsaved, no program running in it, idle 3 days); don't rely on it to clean up yours. `node scripts/cleanup-branches.mjs --apply` (run it only when the user asks) does the same and also deletes merged local and GitHub branches, after bundling them into `~/Projects/Fork-it-archive/<date>/`. Never remove a worktree you didn't create or one with uncommitted work.
- **Every change goes through a PR to `main`** ([CONTRIBUTING.md](CONTRIBUTING.md)). Never push to `main`, and push only to branches you created for this task.
- **Merging to `main` deploys the server and the website only**: Railway auto-deploys `main` to each service whose files changed (`.railway/railway.ts`), so a website-only change (`website/`) never restarts the app server. Mobile apps do **not** build or publish automatically on merge: store builds run when a version tag (`v*`, e.g. `v1.0.7`) is pushed (`.eas/workflows/production-builds.yml`), and production over-the-air updates are triggered manually (`.eas/workflows/production-updates.yml`, reserved for eligible bug fixes / small tweaks per Apple Guideline 2.5.2).
- **A native change needs a version bump.** If a PR changes the native fingerprint (native dependency, SDK, `app.json`/`app.config.js` config, plugins, even `package.json` scripts), bump both `version` and `ios.version` in `app.json` (`ios.version` wins on iOS), or CI's `native-version` job fails. Use the `same-version-build` PR label only while that version is not yet approved by Apple.
- **`[skip eas]`** is still recognized by `scripts/release-prep.mjs` to exclude non-app commits (`server/`, `website/`, `docs/`, `store/`, `scripts/`) from release-note commit lists, and by `scripts/sync-status.mjs` to ignore `package-lock.json`-only diffs (so server/tooling lockfile patches don't falsely mark the apps behind); use it on PRs that touch no app code (`app/`, `components/`, `lib/`, `constants/`, `assets/`, `shared/`, `app.json`, `app.config.js`, `package.json`).
- **Never run `eas update` without `--environment production`.** Prefer triggering `.eas/workflows/production-updates.yml` manually. Run EAS as `npx eas-cli@latest`; it is deliberately not a dependency.
- **Privacy changes travel together.** If a change alters what data the app collects or where it goes, update `website/templates/privacy-policy.html` and `store/review-and-privacy.md` in the same PR.
- **Tester guides quote on-screen labels.** A PR that renames a button or label they quote must update `website/templates/testers-guide.html` and `website/templates/android-testers-guide.html` (served at forkit.seanzmc.com/iphone and /android, live once the website deploys) ([docs/release.md](docs/release.md#tester-guides)).

## Invariants that break things if ignored

- **Server replicas must stay 1.** All session state lives in an in-memory `Map` in `server/sessions.ts`; a second replica splits rooms, and every deploy drops live sessions.
- **`lib/food-data.ts` is imported by the server.** Keep it free of React Native imports or the server build breaks.
- **The WebSocket protocol is hand-rolled and unvalidated.** Adding a message type means editing both `lib/websocket.ts` and the `ws.on("message")` block in `server/ws.ts`.
- **Gemini-grounded dishes** must render with their Google Maps source links and must never be persisted (Google's terms). Gemini gets only the restaurant's name, address and coordinates, never the user's location (App Review 5.1.2(i)).
- **Review prompt**: only the store's own card (`expo-store-review`). No custom question, stars or button before it; both stores forbid it.
- **Android notification channels can't change sound after creation.** To change the match bell, add a new channel id; never edit an existing one. The server must send a `channelId` that exists on the device.
- **Don't add `railway.json` or `railway.toml`.** Server settings live in `.railway/railway.ts`; apply changes with `railway config plan` then `railway config apply`.
- `metro.config.js` blocks `.local/skills/.tmp-*`; temp agent-skill dirs crashed Metro. Don't remove it.
- `reactCompiler` is on in `app.json`, so babel-plugin-react-compiler runs on all app code.
- Path aliases: `@/*` → repo root, `@shared/*` → `shared/`. Theme is fixed dark (`#0F0F0F`, accent `#FF6B35`); Poppins loads in `app/_layout.tsx`, which renders once fonts load or error so `LaunchSplash` still releases the native splash; colors live in `constants/colors.ts`.

## Keeping every part current

The server, the website, both apps, the local main checkout and the tester guides all follow `main`, mostly automatically; `npm run sync:status` checks them (exit 1 if anything is behind). How each one updates, and what is still manual, is in [docs/release.md](docs/release.md#keeping-every-part-current).

## Social content

Before planning, creating or reviewing ForkIt social posts, read the **Accounts** table in `~/Projects/ForkIt Media/3 Social Posts/Social Accounts.md`. Cover every active account, including active Pages, unless the user names a narrower set; if that file is unavailable, ask for a current list or flag that coverage is unverified. For a calendar, assign a post and format to each account in scope; for a batch, prepare the copy and any media each platform needs. Before marking a batch done, match each account in scope to its draft or files and flag any that are missing.

## Reference docs

Read the one that matches the area you are changing:

| Doc | Covers |
| --- | --- |
| [docs/architecture.md](docs/architecture.md) | Session state, dine-out and cook-in modes, matching, rounds, protocol, reconnects, identity, decks, push, sounds, review prompt, invite links, screens, tutorial, server as Expo host, brand and splash |
| [docs/release.md](docs/release.md) | Sync of server, apps and local checkout; EAS builds and store submission by hand; store listings; Railway; tester guides and Android sign-ups |
| [docs/environment.md](docs/environment.md) | Every environment variable and what happens when it is absent |
| [store/README.md](store/README.md) | Store listing text |
| [MEDIA.md](MEDIA.md) | Which brand and media files ship from the repo |
