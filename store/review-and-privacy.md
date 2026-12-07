# Review notes, privacy answers, age ratings

These answers have to match what the app does and what `/privacy` says
(`server/templates/privacy-policy.html`). If a change touches data
collection (a new API, a new permission, keeping anything longer), update the
policy and these answers in the same PR.

## What the app actually handles

Facts the answers below rest on. Verify them again before submitting.

| Data | Where it goes | How long |
| --- | --- | --- |
| Display name (optional; defaults to Guest, max 24 chars, server-side profanity/slur filter) | Server memory; shown to others in the room | Until you leave the group or the session ends (every member has left or been away 15 min, server restart, or 1 h idle) |
| Random member ID & private reconnect token (app-generated per room, never reused across rooms) | AsyncStorage on the device (latest room only); server memory while in a room (reconnect token is never broadcast) | Replaced on the next room or cleared on Leave group / app deletion; on the server session only |
| Location (lat/lng, `Accuracy.Balanced`), dine-out only, from whoever creates the room | Server, then Google Places, at creation and on each new round. Never sent to Gemini (which is off by default and would receive only restaurants' names, addresses and coordinates) | Server memory while the room is open (`session.search`, for the next round's search); never logged or written to disk |
| Local weekday and time of day, dine-out only | Server, to check opening hours | Same as location |
| Swipes | Personal Cook In votes stay on the device until an invite. Dine Out and shared Cook In votes go to server memory. Native also keeps the last room’s votes on the device for reconnects. | On the server for the session. The local record is replaced by the next room or removed when the app is deleted. |
| Push token, if allowed | Server memory, then Expo push → APNs / FCM | Session only: deleted immediately if you choose Leave group; kept after a disconnect (away) until the session ends or is swept |
| Client IP address (rate limits only: room creation, Places searches, open WebSocket connections; `server/limits.ts`) | Server memory, never logged or written to disk; not used for location | While connected, and up to 11 min after the last room/search request (10-min window + 1-min sweep, `IP_RETENTION_MAX_MS`); gone on restart. No new store row assumed: re-check Play's Device or other IDs / security purpose wording when next editing Data safety |
| Stock food photos (Cook In & sample Dine Out cards) | Device loads image URLs directly from Unsplash's CDN (`images.unsplash.com`), which receives the request and device IP | Governed by Unsplash's privacy policy; never logged by our server |
| Display name, search radius, card style (By place / By dish), walkthrough seen | AsyncStorage on the device | Until the app is deleted |
| Update check & launch diagnostics: app version, platform, random install ID, failed update IDs & short launch-error message (`expo-updates`) | Expo's update service (EAS Update), automatically on launch | Held by Expo (raw logs with launch-error messages deleted after 3 days); never reaches our server |

No accounts, no analytics or crash SDKs, no ads, no advertising ID, no
background location, no database. All traffic is HTTPS / WSS.

## App Review notes (App Store Connect → App Review Information)

**Sign-in required:** No.

**Contact:** fill in the developer's first/last name, phone and email.

**Notes**

```
On first launch or upgrade, an optional guided tour points to the actual swipe card, Undo, mode tabs, and Friends invitation. Drag a card to see its edge turn green or red. The X closes the tour at any step. Practice does not send votes or invites. The deck opens on a Cook In recipe. Swipe right to like it, left to pass, or tap View recipe for the ingredients and method. There is no sign-in. Friends lets you optionally add a name and open How it works.

To test a match, use two devices.
1. On the first device, like the first Cook In recipe. Open Friends and tap Invite a friend.
2. On the second device, open the invite, or open Friends, tap Join with a code, and enter the displayed code. You can start swiping immediately.
3. Like the same recipe on the second device. Both devices show the match and its recipe. A match needs at least two different people and a strict majority of the room.

For Dine Out, tap Dine Out and allow location to see nearby restaurants. Tap the meal and distance to change the meal, radius or card style. By place lets you tap the sides of a photo to flip through dishes from that restaurant. The middle button undoes the last swipe. The same Friends flow shares the current restaurant deck. When the group likes a place, the match offers directions and the contact options available for that restaurant.

If everyone finishes with no match, a member can start another round. After voting in a shared room, you can allow notifications to hear about the match while the app is in the background. Rooms are private, ephemeral, and invite-code-only (no public discovery, chat, or user profiles); optional display names default to Guest, are capped at 24 characters, and are filtered server-side for profanity and slurs.
```

## Apple App Privacy (App Store Connect → App Privacy)

**Do you or your third-party partners collect data from this app?** Yes.

**Tracking:** No data is used to track you. No App Tracking Transparency
prompt is needed.

| Apple data type | Collected | Linked to you | Tracking | Purpose |
| --- | --- | --- | --- | --- |
| Location → Precise Location | Yes | Yes | No | App Functionality |
| Contact Info → Name | Yes | Yes | No | App Functionality |
| User Content → Other User Content (swipes) | Yes | Yes | No | App Functionality |
| Identifiers → Device ID (push token, `expo-updates` install ID) | Yes | Yes | No | App Functionality, Analytics |
| Diagnostics → Crash Data (`expo-updates` failed-launch errors) | Yes | No | No | App Functionality |

Notes on the choices:

- **Precise, not coarse.** `Accuracy.Balanced` returns full coordinates, and
  Apple counts lat/lng with three or more decimals as precise. To claim
  Coarse Location instead, the app would have to round coordinates before
  sending them.
- **Location is disclosed even though it never reaches a disk**: it is core
  to dine out, so it doesn't meet Apple's optional-disclosure criteria, and
  it goes on to Google.
- **Name** is an optional free-text display name (defaults to `Guest`), but
  users will often type their real first name, so it is disclosed as Name.
- **Name, swipes and push token are "linked".** There is no account, but the
  server keys the push token, display name and swipes by the same member ID
  for the session, so they are tied to a device while it lasts. Apple counts
  that as linked unless the data is de-identified before collection.
- **Location is "linked" too, the cautious reading.** It arrives in the
  create-session request, which carries no member ID or token, but the room
  keeps it for the next round's search, next to its members' names and
  tokens, until the room closes.
- **Device ID combines two uses:** ForkIt's optional Expo push token
  (App Functionality, linked to the session's member ID) and `expo-updates`'s
  random installation ID (App Functionality + Analytics for staged rollouts
  and install counts, unlinked). Because both fall in Apple's Device ID
  category, the combined row keeps `Linked to you: Yes` (the stricter value)
  and includes both `App Functionality` and `Analytics`. Neither is used for
  advertising tracking (`Tracking: No`).
- **Crash Data (`expo-updates`)** covers failed update launch IDs and short
  launch-error messages sent to Expo so broken updates can be rolled back
  (App Functionality, not linked, not tracking). Compare against the shipped
  SDK's Xcode privacy report on each release.

## Google Play Data safety

**Does your app collect or share any of the required user data types?** Yes.
**Is all of the user data collected by your app encrypted in transit?** Yes.
**Do you provide a way for users to request that their data is deleted?** No.
There are no accounts and all server data is deleted automatically, at the
latest an hour after a room goes quiet; say so if the form offers a free-text
field.

| Play data type | Collected | Shared | Processed ephemerally | Required / optional | Purpose |
| --- | --- | --- | --- | --- | --- |
| Location → Approximate location | Yes | Yes | No | Optional | App functionality |
| Personal info → Name | Yes | No | No | Optional | App functionality |
| App activity → Other actions (swipes) | Yes | No | No | Required | App functionality |
| App info and performance → Crash logs (`expo-updates`) | Yes | No | No | Required | Analytics |
| Device or other IDs (`expo-updates` install ID, push token) | Yes | No | No | Required | App functionality, Analytics |

Notes (closed testing is in scope — keep Play Console in sync during alpha):

- **Approximate location only on Android (1.0.7+):** `app.json` requests only
  `ACCESS_COARSE_LOCATION` and blocks `ACCESS_FINE_LOCATION` via
  `android.blockedPermissions` (`tools:node="remove"` in the merged manifest),
  so Android 1.0.7+ never requests precise GPS location (satisfying Google Play's
  January 27, 2027 fine-location policy without a fine-location declaration).
  Precise location stays declared until no 1.0.6 version code is active on any
  track; check internal, closed and production before removing. Verified
  2026-12-06: Internal testing (`1.0.0`, code `8`) is paused (track inactive),
  Closed testing - Alpha is on `1.0.7` (code `19`, with `1.0.6` code `18`
  inactive), and Open testing / Production have no releases, so no `≤ 1.0.6`
  build is active on any track and `Precise location` is omitted in Play Console.
- **Google Places sharing (`Location → Shared: Yes`):** Play exempts transfers
  to service providers acting solely on our behalf (Expo, FCM, Railway), and
  showing your display name to friends in a room you joined. Google Maps
  Platform's standard terms (§4.4) allow Google to retain Places coordinates
  and use them to improve Google services, so Places is **not** a pure
  processor. Because the server also re-sends the room's stored coordinates to
  Google Places on each new round (not only on the tap that starts the room),
  we declare `Location → Approximate location` as **Shared: Yes** (Purpose:
  App functionality) rather than relying on Play's user-initiated exception.
- **Unsplash CDN** serves Cook In and sample dish stock photos directly to the
  device (disclosed in `/privacy`); ForkIt does not collect or forward IP
  addresses to Unsplash.
- **Name is Optional**: users can swipe and join rooms as `Guest` without ever
  entering a display name.
- **Location is Optional**: cook in works without it, and dine out falls back
  to built-in sample restaurants.
- **Location is not "processed ephemerally".** Play means used only to serve
  the request at hand; the room keeps it in memory for the next round's
  search until it closes.
- **Device or other IDs is Required** because release builds automatically send
  the `expo-updates` random installation ID on launch (App functionality +
  Analytics per Expo's EAS Update declaration table); the optional push token
  falls in the same row.
- **Crash logs (`expo-updates`)** covers failed update launch IDs and short
  launch-error messages sent to Expo (Required, non-ephemeral, Analytics per
  Expo's EAS Update declaration table).
- **Store reviews add no row.** The rating card after a second match is
  Google's own (Play In-App Review): the rating goes from the person to Google
  Play, and neither the app nor our server sees it.

## Age rating

### Apple (App Store Connect → Age Ratings)

Answer **None / No** to every content question (violence, sexual content,
profanity, horror, drugs, alcohol, gambling, contests, medical). Then:

- Unrestricted web access: **No**. Website, directions and delivery
  (DoorDash / Uber Eats search) links open the system browser, Maps or the
  delivery app; there is no in-app browser.
- User-generated content / messaging: **No**. Rooms are private, ephemeral, and
  accessible only via a 6-character invite code; there is no public feed,
  search, chat, or persistent user profile. The only user-entered text visible
  to other room members is an optional display name (defaults to `Guest`, max
  24 characters), which the server filters for profanity and slurs (`cleanMemberName()`
  in `server/sessions.ts`, falling back to `Guest`), and any member can exit a
  room immediately via **Leave group**. If Apple asks about Guideline 1.2, cite
  these controls and the absence of chat, profiles, or public content.
- Advertising: **No**. In-app purchases: **No**.

Expected result: **4+**.

### Google Play (IARC questionnaire)

- Category: **All other app types** (or Reference/News/Educational if Play
  insists; not a game).
- Violence, fear, sexuality, gambling, language, controlled substances,
  crude humour: **No**.
- Do users interact or exchange content? **Yes**: users in a private
  invite-code room see each other's optional display names (capped at 24
  characters, server-side profanity/slur filter falling back to `Guest`, with
  **Leave group** to exit immediately). No public rooms, chat, profiles, or
  media sharing.
- Does the app share the user's current location with other users? **No**.
- Digital purchases: **No**.

Expected result: **Everyone / PEGI 3**, possibly with a "Users Interact"
descriptor.

## Export compliance

`ITSAppUsesNonExemptEncryption` is `false` in `app.json` (HTTPS only), so App
Store Connect doesn't ask per build.
