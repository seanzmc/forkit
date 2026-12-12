# App Store listing (iOS)

App Store Connect app 6819387031. Paste each field into App Store Connect →
the app → the version page (or App Information for the app-level fields).
Character counts are in brackets; run `node store/check-lengths.js --fix` after edits.

## App Information (app-level)

**Name** [23 / 30]

```
ForkIt: Swipe to Decide
```

**Subtitle** [21 / 30]

```
Swipe right on dinner
```

**Primary category:** Food & Drink
**Secondary category:** Lifestyle

**Content rights:** "Does your app contain, show, or access third-party
content?" → **Yes**, and "I have the necessary rights". The app shows
restaurant data from Google Places with attribution in the app. Dine Out uses
ForkIt artwork, including labeled AI illustrations of selected menu items.
Example dish photos from Wikimedia Commons carry their CC credits on each card.
Cook In and sample restaurant stock photos use the Unsplash License (see
[content-rights.md](content-rights.md)). Gemini Maps grounding and spoonacular
are off in production; if either is turned on, update this answer first.

**Age rating:** see [review-and-privacy.md](review-and-privacy.md#age-rating).

## Version 1.0.9

**Promotional text** [131 / 170] — editable any time without a new build.

```
Swipe through recipes or nearby restaurants with friends. When you agree on dinner, listen for the bell and watch the confetti fly.
```

**Keywords** [100 / 100] — comma-separated, no spaces. Words already in the name
and subtitle (forkit, swipe, decide, right, dinner) are indexed already, so
they are left out here.

```
food,restaurant,group,friends,where to eat,what to eat,menu,dish,date night,lunch,picker,recipe,vote
```

**Description** [2136 / 4000]

```
Can't agree on where to eat or what to cook? Open ForkIt and swipe on a recipe. See something you'd make tonight? Swipe right. Swipe left to pass, or tap Undo to bring the last card back. You can browse on your own and invite someone when you're ready.

COOK IN
Tap View recipe on any card to read the steps before you decide. Adjust the servings, check off ingredients you already have, and share the shopping list. Open Your likes to revisit your picks for this round. You can explore recipes without sharing your location.

DINE OUT
Tap Dine Out for restaurants near you. Choose breakfast, lunch or dinner, set the distance, and browse by place or by dish. Tap the sides of a restaurant card to see more of its dishes. ForkIt checks opening hours when available and labels suggested dishes and sample places.

INVITE WHEN YOU'RE READY
Open Friends to send a link or share a six-character room code. Your friend gets the same deck, and the likes and passes you've already made count. Each person gets a fun food alias you can reroll anytime. See how far everyone has swiped while each person's votes stay private.

WHEN IT'S A MATCH
At least two people and more than half the group must agree. For Cook In, that's the same recipe. For Dine Out, you can like the pad thai and your friend can like the curry at the same restaurant. A dinner bell and a burst of confetti celebrate your pick. If everyone finishes without a match, deal another round. Turn on notifications after you vote in a shared room to hear when the group decides.

AFTER YOU MATCH
Match on a real restaurant and ForkIt helps you get there. Tap Directions to open the route in Google Maps, or Order delivery to search DoorDash or Uber Eats for it. Open its Google Maps page for the menu and reservations where the restaurant offers them, or call or visit its website when those are listed. A Cook In match opens the recipe and your shopping list.

An optional tour points out the controls on your swipe screen. Try a swipe and watch the card edge turn green for a like or red for a pass. Close it with the X at any time, or replay it from Friends under How it works.
```

**Support URL**

```
https://forkit.seanzmc.com/
```

**Marketing URL** (optional)

```
https://forkit.seanzmc.com/
```

**Privacy Policy URL** (App Information)

```
https://forkit.seanzmc.com/privacy
```

**Copyright**

```
2026 <legal name of the Apple developer account holder>
```

**What's New** [142 / 4000]

```
ForkIt now opens upright on iPad. Swipe through recipes and restaurants in portrait or landscape and turn your iPad without losing your place.
```

## TestFlight (external testing)

**Beta App Description**

```
Swipe on recipes or nearby restaurants with friends. Version 1.0.9 adds iPad support in portrait and landscape.
```

**What to Test**

```
• On iPad, launch ForkIt in portrait, then close it and launch again in landscape. In each orientation, open Dine Out, swipe a restaurant card and open Friends. Check that text and controls stay upright.
• Rotate your iPad with Friends open, then close it and swipe again. Check that your place in the deck and your votes are preserved. On iPhone, check that ForkIt stays in portrait.
• Join a shared room across two devices and confirm each member receives a distinct preset food alias in Friends (never "Guest"), and tap New alias to reroll it without collisions.
• Go offline (airplane mode), open Friends, and tap Leave group in a shared room. Confirm the pending-leave notice appears, then go back online and confirm it clears automatically and no match notification arrives when the rest of the group matches.
• Start a room, swipe a few cards immediately after opening, background or force-close ForkIt, then reopen it and confirm your swipes and place in the room are restored.
• Browse Cook In alone (including Teriyaki Salmon Bowl), open a recipe, adjust servings, and share the shopping list.
• Try a Dine Out deck by place and by dish at 1, 3, and 5 miles. Check directions, delivery, maps, call, and website actions where offered.
• Finish a deck with no agreement, start a new round, and return to a room from an invite link or match notification.
```

**Feedback email:** the same address as the contact on `/privacy`.
