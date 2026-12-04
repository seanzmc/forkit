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

## Version 1.0.6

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

**What's New** [143 / 4000]

```
ForkIt has a new icon. On iOS 26 and later, the crossed forks appear in Liquid Glass and follow your Home Screen’s dark, clear, or tinted look.
```

## TestFlight (external testing)

**Beta App Description**

```
Try ForkIt’s new Liquid Glass icon on your Home Screen, then invite a friend to swipe on recipes or nearby restaurants until you agree on dinner.
```

**What to Test**

```
• On iOS 26 or later, switch between the default, dark, clear, and tinted Home Screen styles. Check that both crossed forks are visible in each style, then tap the icon to open ForkIt.
• Swipe five cards on your own (after the practice tour). A tip under Friends should say “Tap Friends to invite someone to this room.” It should go away after about 8 seconds, on your next swipe, or when you open Friends. Undo a swipe before the fifth and it should wait one more card. With a friend in the room, it shouldn't appear.
• Check the orange buttons (See the recipe, Directions, and the selected Meal, Distance and Cards options). Their text should be dark and easy to read.
• With sound on, like one card and pass on the next. Listen for a different sound in each direction. Try the on-screen buttons too.
• Browse Cook In alone. Open a recipe, adjust servings and share the shopping list.
• Like a card before inviting. Open Friends, share the link, and join on a second device. Like the same card there. With both apps open and sound on, listen for one dinner bell per device and look for confetti. With Reduce Motion on, the match should appear without confetti.
• Try a Dine Out deck by place and by dish. Check directions, delivery, maps, call and website actions where offered.
• Finish the deck with no agreement, start a new round, and try returning to a room from a link or match notification.
```

**Feedback email:** the same address as the contact on `/privacy`.
