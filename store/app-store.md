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
restaurant data and photos from Google Places and Google Maps grounding, and
menu items from spoonacular, under those APIs' terms and with their
attribution shown in-app; the bundled example dish photos are Wikimedia
Commons images under CC licenses, credited on each card.

**Age rating:** see [review-and-privacy.md](review-and-privacy.md#age-rating).

## Version 1.0.4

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

**Description** [2115 / 4000]

```
Can't agree on where to eat or what to cook? Open ForkIt and swipe on a recipe. See something you'd make tonight? Swipe right. Swipe left to pass, or tap Undo to bring the last card back. You can browse on your own and invite someone when you're ready.

COOK IN
Tap View recipe on any card to read the steps before you decide. Adjust the servings, check off ingredients you already have, and share the shopping list. Open Your likes to revisit your picks for this round. You can explore recipes without sharing your location.

DINE OUT
Tap Dine Out for restaurants near you. Choose breakfast, lunch or dinner, set the distance, and browse by place or by dish. Tap the sides of a restaurant card to see more of its dishes. ForkIt checks opening hours when available and labels suggested dishes and sample places.

INVITE WHEN YOU'RE READY
Open Friends to send a link or share a six-character room code. Your friend gets the same deck, and the likes and passes you've already made count. You can join as Guest or add a name. See how far everyone has swiped while each person's votes stay private.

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

**What's New** [363 / 4000]

```
ForkIt now opens with a quick animation: the crossed forks fly off and come back together as a heart. Want to swipe quietly? Tap the speaker at the top of the swipe screen to mute or unmute ForkIt's sounds, the dinner bell included. ForkIt remembers your choice. Not sure what to do with a card? Leave it alone for a few seconds and it leans each way to show you.
```

## TestFlight (external testing)

**Beta App Description**

```
Swipe on recipes or nearby restaurants and invite a friend to your deck. Listen for the new swipe sounds, then try to match on dinner together.
```

**What to Test**

```
• Close ForkIt completely and reopen it. The crossed forks should fly off, then come back together as a heart that stays until the app appears. With Reduce Motion on, you should see only the crossed forks for a moment.
• Tap the speaker at the top of the swipe screen. “Sounds Muted” should appear and the icon should change. Swipe both ways and hear nothing. Close ForkIt completely and reopen it, then check it's still muted. Tap again for “Sounds On”.
• Leave the top card alone for about 7 seconds. It should lean right, then left, once more after another 15 seconds, then stop until the next card. With Reduce Motion on, it should stay still.
• With sound on, like one card and pass on the next. Listen for a different sound in each direction. Try the on-screen buttons too.
• Browse Cook In alone. Open a recipe, adjust servings and share the shopping list.
• Like a card before inviting. Open Friends, share the link, and join on a second device. Like the same card there. With both apps open and sound on, listen for one dinner bell per device and look for confetti. With Reduce Motion on, the match should appear without confetti.
• Try a Dine Out deck by place and by dish. Check directions, delivery, maps, call and website actions where offered.
• Finish the deck with no agreement, start a new round, and try returning to a room from a link or match notification.
```

**Feedback email:** the same address as the contact on `/privacy`.
