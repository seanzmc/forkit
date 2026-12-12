<!-- Not the owner? ForkIt is all-rights-reserved. Read "Outside contributions" in CONTRIBUTING.md first: an outside PR is a suggestion and is not merged without a written rights grant. -->

## What & why

<!-- One or two sentences: what changed and why. -->

## How it was tested

- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm run test:unit`
- [ ] Ran the app (server + client) for anything user-facing

## Release impact

- [ ] Checked native build impact and the version rule in `CLAUDE.md` for config, plugin or native changes
- [ ] Touches the WebSocket protocol (`lib/websocket.ts` and `server/ws.ts` both updated)
- [ ] Changes app-server inputs in `.railway/railway.ts` and may drop live sessions on deploy
- [ ] No app code changed under the rule in `CLAUDE.md`. Include `[skip eas]` in the squash subject to exclude this PR from app release notes
- [ ] Eligible for a manual OTA update (`production-updates.yml`): bug fix or small tweak only. A new or changed feature must ship in a reviewed `v*` store build (Apple guideline 2.5.2)

## Privacy and outside services

- [ ] Changes what data the app collects or where it goes: `website/templates/privacy-policy.html` and `store/review-and-privacy.md` updated in this PR
- [ ] Adds or changes an outside service, SDK, API, image or data source: its terms allow this use, and `store/content-rights.md` is updated for new media
