# Contributing

`main` is protected: every change lands through a pull request. Do not push to `main` directly.

## Outside contributions

ForkIt is not open source. The code is public for reference only, and
[LICENSE](LICENSE) reserves all rights to Seanzmc LLC. The flow below is how
the owner and the coding agents working for the owner ship changes; it is not
an invitation to contribute code.

If you are not the owner and want to suggest something, open an issue. A pull
request from outside is read as a suggestion only. It is not merged unless the
owner first agrees in writing that the contributor grants Seanzmc LLC the
rights to use the change, and the owner may instead re-implement the idea.

## Flow

1. Never branch or edit in the main checkout (`~/Projects/Fork-it`): it must stay on a clean `main`
   ([CLAUDE.md](CLAUDE.md)). Work in a worktree on a new branch from `origin/main`:
   ```bash
   cd ~/Projects/Fork-it && git fetch origin
   git worktree add ../forkit-<short-name> -b <type>/<short-name> origin/main   # e.g. fix/join-validation
   cd ../forkit-<short-name> && npm ci
   ```
   Remove the worktree (`git worktree remove`) once its PR merges or closes.
2. Commit in small, focused steps.
3. Run the checks locally:
   ```bash
   npx expo customize tsconfig.json   # once per fresh checkout; generates expo-env.d.ts
   npm run typecheck
   npm run lint
   npm run test:unit
   ```
4. Push and open a PR against `main`. Fill in the PR template.
5. CI (`.github/workflows/ci.yml`) must pass. It runs typecheck, lint, the matching,
   security-guardrail, sync-status, release-tools, and tester-onboarding tests,
   an Expo config check (plus iOS/Android `expo export` when mobile inputs change),
   a server build, a boot/health/create-session smoke test with the
   swipe-progress and match-push scripts, and, on PRs, the native-version check.
6. Squash-merge once CI is green. Merging to `main` deploys the server on Railway.
   Mobile builds do not run automatically on merge: push a `v*` tag to trigger
   `.eas/workflows/production-builds.yml`, or run `.eas/workflows/production-updates.yml`
   manually for an eligible OTA bug fix (`docs/release.md`). `npm run sync:status`
   shows whether everything caught up.

## Expo config guard

CI fails if `app.json` drifts from release requirements: bundle ID must be
`com.seandm.forkit` and `ITSAppUsesNonExemptEncryption` must be `false`. Keep
phones in portrait. With `ios.supportsTablet` enabled and `ios.requireFullScreen`
off, Expo generates all four iPad orientations in `UISupportedInterfaceOrientations~ipad`.
CI checks the generated settings with `npx expo config --type introspect`.

## Repo settings (maintainer, one time)

In GitHub → Settings → Branches, add a rule for `main`: require a pull request,
require the `CI / check`, `CI / expo-config` and `CI / native-version` status checks, require branches to be up to date.
`native-version` fails a PR that changes the native fingerprint without bumping `version` and `ios.version`
in `app.json`; the PR label `same-version-build` lets another build of a version Apple hasn't approved yet through.
Administrator bypass (`enforce_admins: false`) is kept only for emergency fixes; normal changes still land via a green PR.
