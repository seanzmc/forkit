# Store listings

Source of truth for the App Store and Google Play listing text.
When authorized, `npx eas-cli@latest metadata:push --non-interactive` reads [store.config.js](../store.config.js). It requires `STORE_COPYRIGHT`. Review the App Store name, subtitle, categories, `## Version` section of `app-store.md`, iPhone screenshots and video preview manifest before sending.

Keep all `PREVIEWS` entries. Check staged files in `store/previews/` and the manual iPhone Duo instructions in `store.config.js`. A missing local file and an omitted display type can have different effects on live media.

Review listing changes in the same PR as the app changes. Enter TestFlight text, review details, privacy labels and Google Play listing text in the consoles by hand.

| File | What's in it |
| --- | --- |
| [app-store.md](app-store.md) | iOS name, subtitle, keywords, description, URLs, TestFlight text |
| [google-play.md](google-play.md) | Play title, short/full description, contact details, App content declarations |
| [review-and-privacy.md](review-and-privacy.md) | App Review notes, Apple privacy labels, Play Data safety, age ratings |
| [check-lengths.js](check-lengths.js) | `node store/check-lengths.js --fix` updates the character counts and fails if a field is over its limit |

## Play icon and feature graphic

[graphics/](graphics/) holds what the Play listing uses besides screenshots:

- `play-icon-512.png`: 512 × 512 Play icon, from `assets/images/icon.png`.
- `feature-graphic.png`: 1024 × 500 feature graphic, rendered from
  `feature-graphic.html` with headless Chrome (the command is in its header
  comment). It shows the swipe and match screenshots, so re-render it when
  those are retaken.

## Screenshots

The iPhone galleries are 1.0.5 (21) captures from 2026-12-03: a local Release simulator build of `main` (iPhone 18 Pro, iPhone 18 Pro Max, and the iPhone Duo cover display via `simctl io <sim> screenshot --display=<cover display UUID>`), production server, WebSocket test members named Maya and Sam. The Friends view (`03-invite-your-friends.png`) was retaken on 2026-12-08 from a local Release simulator build of 1.0.8 (1) to show the preset food alias picker that replaced the name field. The Play gallery still shows the swipe-first flow from version 1.0.2, except its Friends view (`05-invite-your-friends.png`), retaken on 2026-12-08 from a local Release emulator build of 1.0.8 (1) at 1080 × 1920. Upload the opaque PNG files in filename order.

Leave the launch splash out of the store galleries. Apple guideline 2.3.3 says screenshots must show the app in use, not merely the splash screen, and Google Play asks for screenshots of the actual in-app experience. Mention a new splash in the release notes instead.

| Gallery | Native image size | Views |
| --- | --- | --- |
| [iPhone large](screenshots/iphone-1320x2868/) | 1320 × 2868 | Recipes, Dine Out, Friends, group match, restaurant match actions, tutorial |
| [iPhone medium](screenshots/iphone-1206x2622/) | 1206 × 2622 | Same six views |
| [iPhone Duo](screenshots/iphone-duo/) | 1398 × 2034 (cover display) | Same six views |
| [Google Play phone](screenshots/play/) | 1080 × 1920 | Recipes, ingredients, Your likes, Dine Out, Friends, group match, restaurant match actions, tutorial |

For retakes, use sample places in Dine Out. A sample match shows a notice instead of the restaurant actions, so the restaurant match actions view (`05-head-out-or-order-in.png` on iPhone, `07-head-out-or-order-in.png` on Play) opens `/match` directly with the made-up Bella Napoli dish plus a placeholder `placeId`, `phone` and `website`. That needs a local simulator or emulator build whose `app/+native-intent.tsx` passes `forkit://match?dish=…` links through instead of sending them home; don't commit that change. For Friends and the match, use a local Cook In room with two members who like the same recipe. Dismiss system permission prompts before capture. Render the Play feature graphic again when the swipe or match image changes.

Outside the stores, the website's Replay launch section plays the app's own splash files (`assets/images/splash-*.webp`), so there is no separate launch capture to retake.
