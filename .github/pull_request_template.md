## What & why

<!-- One or two sentences: what changed and why. -->

## How it was tested

- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `node --test scripts/android-testers/tests/workflow.cjs` (if `scripts/android-testers/` changed)
- [ ] Ran the app (server + client) for anything user-facing

## Release impact

- [ ] Touches `app.json`, `eas.json`, or native config (needs a new EAS build)
- [ ] Touches the WebSocket protocol (`lib/websocket.ts` and `server/routes.ts` both updated)
- [ ] Server change (Railway deploy drops all live sessions)
- [ ] No app code changed (`app/`, `components/`, `lib/`, `constants/`, `assets/`, `shared/`, `app.json`, `app.config.js`, `package.json`): squash subject gets `[skip eas]`
- [ ] App change that ships over the air on merge: bug fix or small tweak only. A new or changed feature needs the owner's OK first (Apple guideline 2.5.2)

## Privacy and outside services

- [ ] Changes what data the app collects or where it goes: `server/templates/privacy-policy.html` and `store/review-and-privacy.md` updated in this PR
- [ ] Adds or changes an outside service, SDK, API, image or data source: its terms allow this use, and `store/content-rights.md` is updated for new media
