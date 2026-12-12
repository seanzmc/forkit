# AGENTS.md

Use [CLAUDE.md](CLAUDE.md) for ForkIt rules and open its linked references for the task at hand. Keep rules in `CLAUDE.md` and project details in its references. Current user instructions take precedence over skill recommendations.

Leave `~/Projects/Fork-it` on clean `main`: a launchd agent fast-forwards it only while it is clean, and the user runs Metro and the server from it. Work in a task worktree or clone, for example `git worktree add ../forkit-<task> -b codex/<task> origin/main`. Push only to a branch you created for this task, never to `main` or another agent's branch (`claude/*`, `feat/*`), and land changes by PR to `main`.

Before a PR or release, check [the shared rules](CLAUDE.md#rules-for-every-coding-agent), including `[skip eas]` for non-app changes and `--environment production` for any `eas update`. For posts or calendars, follow [Social content](CLAUDE.md#social-content).
