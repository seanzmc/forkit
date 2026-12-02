# AGENTS.md

Read [CLAUDE.md](CLAUDE.md) before doing anything in this repository. Together with the reference docs it links (`docs/architecture.md`, `docs/release.md`, `docs/environment.md`), it is the single source of truth for commands, architecture, environment, deployment and release, for every coding agent, Codex included. Do not add project facts here; put rules in CLAUDE.md and detail in those docs so nothing drifts.

For social posts and calendars, follow [Social content](CLAUDE.md#social-content).

The rules that matter most, repeated from CLAUDE.md:

- **Never work in the main checkout.** Do not switch branches or edit files in `~/Projects/Fork-it`. Create a worktree (`git worktree add ../forkit-<task> -b codex/<task> origin/main`) or a clone, and work there. The main checkout must stay on a clean `main`: a launchd agent fast-forwards it every 15 minutes only when it is, and the user runs Metro and the server from it.
- **Every change ships through a PR to `main`.** Merging to `main` deploys the server (Railway) and updates the iOS and Android apps (EAS workflows: an over-the-air update, or a new store build when the native fingerprint changes). Work that is not merged to `main` never reaches the apps.
- **`[skip eas]` stops the app update.** Put it in a commit or squash-merge subject only when the change touches no app code (`app/`, `components/`, `lib/`, `constants/`, `assets/`, `shared/`, `app.json`, `app.config.js`, `package.json`). If a release needs holding, ask the user.
- **Never run `eas update` without `--environment production`.**
- **Push only to branches you created for this task**, never to `main` or another agent's branch (`claude/*`, `feat/*`).
- After a merge, `npm run sync:status` shows whether the server, both apps and the local checkout caught up.
