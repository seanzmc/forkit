# Two-week schedule: Sun 29 Nov – Sat 12 Dec 2026

Fourteen days, one feed post a day, Stories every day, and a paid test from
Wednesday 2 Dec ([ads.md](ads.md)). Every post below is new; the launch
carousels in `posts/out/01–05-*` stay available as evergreen backups and ad
creative. Ways to reach people outside the feed are in [ads.md](ads.md#beyond-the-feed).

A visual version with every post, playable reels and copy buttons for the
captions: https://claude.ai/artifact/WrMuc7iM6Vk8tGiEB6uPGd (private until
shared from its Share menu).

All of it is built and in the repo:

| Kind | Files | Rebuild |
|---|---|---|
| Reels (1080 × 1920, with sound cues) | `posts/reels/*.mp4` | `node social/reels.mjs` |
| Carousels, single images, Stories, ad stills | `posts/out/12-*`, `story-*`, `ad-*` | `social/render.sh 12-` (or `story-`, `ad-`) |
| Real app footage the reels use | `posts/rec/*.mp4` | `node social/record.mjs <scenario>` |
| Generated scenes (Higgsfield) | `posts/img/{leftovers,friend-types,office-holiday,friendsmas,menus,food-court,sunday-pasta}.jpg`, `posts/hook-office.mp4` | — |

Every phone screen in these posts is the real app. The footage is recorded
from the web build against a local server with no Places key, so every
restaurant is a made-up sample one (and labeled as such), and the other
people in the room are scripted test members whose votes really produce the
match.

## At a glance

Times are Eastern (America/New_York), the zone Business Suite schedules this
Page in. Accounts: Facebook Page **ForkIt: Swipe to Decide** and Instagram
**@sayforkit**, connected in the ForkIt business portfolio. Lunch posts go out
11:30–12:00, dinner posts 17:00–18:00, the hours people are deciding.

| Day | Time | Format | Post | Pillar | AI label |
|---|---|---|---|---|---|
| **Sun 29 Nov** (scheduled) | 21:00 | Reel | [ForkIt in 15 seconds](#reel-forkit-in-15-seconds) | Cook In / how it works | no |
| Mon 30 Nov | 11:45 | Single image | [Leftovers, day 4](#single-image-leftovers-day-4) | Cook In | **yes** |
| Tue 1 Dec | 18:00 | Carousel (7) | [Every friend group has these 4 people](#carousel-every-friend-group-has-these-4-people) | Friends | **yes** |
| Wed 2 Dec | 11:30 | Reel | [The 11:58am holiday lunch meeting](#reel-the-1158am-holiday-lunch-meeting) | Office | **yes** |
| Thu 3 Dec | 12:00 | Single image | [Date night bingo](#single-image-date-night-bingo) | Couples | no |
| Fri 4 Dec | 17:00 | Reel | [The group chat](#reel-the-group-chat) | Friends | no |
| Sat 5 Dec | 16:00 | Carousel (7) | [Cozy weekend: 5 dinners in Cook In](#carousel-cozy-weekend) | Cook In | **yes** |
| Sun 6 Dec | 11:30 | Carousel (7) | [How ForkIt picks the winner](#carousel-how-forkit-picks-the-winner) | Office / how it works | no |
| Mon 7 Dec | 18:00 | Reel | [Things my partner said no to](#reel-things-my-partner-said-no-to-tonight) | Couples | **yes** |
| Tue 8 Dec | 12:00 | Single image | [Holiday shopping food court](#single-image-holiday-shopping) | Friends | **yes** |
| Wed 9 Dec | 17:30 | Reel (you film it) | [Why I built ForkIt](#reel-you-film-it-why-i-built-forkit) | Founder | no |
| Thu 10 Dec | 17:00 | Carousel (5) | [Friendsmas: 8 people, 1 vote](#carousel-friendsmas-dinner) | Friends | **yes** |
| Fri 11 Dec | 11:00 | Reel | [It does the math](#reel-it-does-the-math) | Cook In | no |
| Sat 12 Dec | 17:00 | Single image | [Drop your group's worst veto excuse](#single-image-worst-veto-excuse) | Community | no |

**Status (29 Nov 2026, 20:40 ET): 13 of 14 scheduled** in Business Suite on
both the Facebook Page and @sayforkit (26 entries, checked in Content →
Scheduled). Not scheduled: Wed 9 Dec founder reel (you film it; add it in
Business Suite when it's cut). Stories and the ad test are not set up yet.

Everything moved a day earlier on 29 Nov so the first reel could go out
that night. Bingo and the group chat swapped places so the Friday chat
still posts on a Friday.

Format mix: 6 Reels, 4 carousels, 4 single images, 14 days of Stories, plus
the ad test. Post each one to **both Instagram and the Facebook Page** from
Business Suite (select both accounts in the composer). The reels also go to
TikTok and YouTube Shorts the same day if those accounts exist.

## Scheduling it in Meta Business Suite

You need a Facebook Page and an Instagram professional (Business or Creator)
account connected to it: Business Suite → Settings → Linked accounts →
Instagram. Then, for each row above:

1. **Planner** (left menu, calendar icon) → click the day → **Create post**
   for single images and carousels, or **Create reel** for reels.
2. Under **Post to**, tick both the Facebook Page and the Instagram account.
3. **Add photo/video**: upload the file(s) from the post's section below, in
   order (carousels: `-1` first).
4. Paste the caption. Hashtags go at the end of the caption (Business Suite
   has no separate first-comment field for Instagram).
5. Alt text: for photos, open the photo's edit (pencil) icon → **Alt text** if
   the composer offers it; it's per photo, so do slide 1 at least.
6. **AI label**: the Business Suite composers (post and reel) have no AI
   disclosure switch, so every post with a generated scene says so in its
   caption ("scene is AI-generated; the app is real"). If you want Meta's own
   "AI info" label too, add it per post from the Instagram app after it goes
   live (••• → Edit → Advanced settings → AI label).
7. **Schedule** (the arrow next to Publish) → set date and time → **Schedule**.

Stories: **Create story** in the same Planner schedules image Stories for
both accounts, but interactive stickers (poll, question, link) can only be
added in the Instagram app. So schedule the plain ones in Business Suite and
post the sticker ones from the app on the day (they're marked below).

Music: the reel composer's Edit step has a licensed music library (business
accounts can't use the popular-music catalog). The reels already carry the
app's own swipe sounds and dinner bell, so they were scheduled with original
audio only.

Gotchas: hashtag autocomplete can replace the last tag in a caption with a
suggestion (it turned `#worklife` into an unrelated tag once), so end each
caption with a space and check it before scheduling. Covers for the reels
are in `posts/reels/covers/` (Thumbnail → Upload image). Facebook shows
carousels as photo albums; Instagram shows them as carousels.

Reply to every comment in the first hour after each post.

---

## Sun 29 Nov · Reel: ForkIt in 15 seconds

**Moved up and scheduled:** goes out Sun 29 Nov 2026 at 21:00 ET on the Facebook Page and @sayforkit (scheduled in Business Suite on 29 Nov). Cover: `posts/reels/covers/11-30-cookin-in-15s.jpg`.

File: `posts/reels/11-30-cookin-in-15s.mp4` (18 s). Cover frame: the match
screen (≈ 7 s). All real app footage; no AI label.

Beat: swipe past two recipes → swipe right on the pizza your friends liked →
"Tonight's recipe!" with confetti and the dinner bell → open the recipe → tap
+ from Serves 4 to Serves 8 and every amount changes.

```
what's for dinner, but make it a game 🍕
everyone swipes on home recipes. when most of you like the same one, that's dinner, and the recipe comes with it (scaled for however many of you there are).
free on iPhone, link in bio
#whatsfordinner #dinnerideas #cookathome #easyrecipes
```

Alt text: "Screen recording of the ForkIt app: swiping through recipe cards, a
match on Homemade Margherita Pizza, and the recipe scaling from 4 to 8 servings."

## Mon 30 Nov · Single image: Leftovers, day 4

File: `posts/out/12-01-leftovers.png`. **AI label on** (generated scene).

```
it's day 4 of leftovers and nobody will say it, so we will: we need a new plan
open ForkIt, swipe Cook In with whoever's home, make the one you all like.
(scene is AI-generated; the app is real)
#thanksgivingleftovers #whatsfordinner #dinnerideas #cookathome
```

Alt text: "Two roommates stare into a fridge full of foil-covered leftovers.
Text: leftovers, day 4. we need a new plan."

## Tue 1 Dec · Carousel: Every friend group has these 4 people

Files: `posts/out/12-02-friend-types-1.png` … `-7.png`. **AI label on**
(slide 1). Pin this one to the profile grid; it's the most shareable post of
the two weeks.

Slides: cover → the vetoer → the "anything is fine" → the one who already ate
→ the taco loyalist (each with how ForkIt handles them) → group swiping in the
app → "send this to the group chat".

```
every friend group has these 4 people. tag yours (respectfully)
ForkIt makes it a majority vote: everyone swipes on their own phone, votes stay private, and when most of you like the same place, it's decided.
(cover scene is AI-generated)
#friendgroup #whattoeat #dinnerplans #foodtok
```

Alt text (slide 1): "Four friends on a couch react to 'where should we eat':
one crossed arms, one shrugging, one patting their stomach, one pointing
excitedly. Text: every friend group has these 4 people."

## Wed 2 Dec · Reel: The 11:58am holiday lunch meeting

File: `posts/reels/12-03-office-holiday-lunch.mp4` (20 s). **AI label on**
(the first 5 s are a generated clip). **Listen before scheduling**: the clip's
generated audio has the coworker asking about lunch, and generated speech can
garble. If it does, mute the first segment in the editor; the captions carry
the joke on their own.

Beat: generated office scene, everyone freezes at "where should we go for the
holiday lunch?" → real lunch room with five people: swipe, swipe, like →
"Lunch is decided!" with the bell.

```
the team holiday lunch has been "in discussion" since november
one room code in the team chat, everyone swipes from their desk, majority wins. lunch: decided.
(office scene is AI-generated; the app footage is real, sample restaurants)
#officelife #holidaylunch #lunchbreak #worklife
```

Same day: the paid test starts (Wed 2 Dec) ([ads.md](ads.md)).

## Fri 4 Dec · Reel: The group chat

File: `posts/reels/12-04-group-chat.mp4` (26 s). No AI label (made-up chat
drawn by us; real app footage).

Beat: "friday plans 🍕" thread from 4:12 PM ("i'm down for whatever", "same
lol", "anything but sushi", "idk you pick") → 6:47 PM, Jess drops a ForkIt room
invite → "everyone swipe. majority wins" → match screen with the bell → "send
it to the group chat".

```
the group chat at 6pm on a friday, a documentary
send one ForkIt link instead. everyone swipes, the majority picks the spot, and you're out the door.
send this to the chat that needs it
#fridaynight #friendgroup #whattoeat #groupchat
```

Names and the room code in the chat are made up.

## Thu 3 Dec · Single image: Date night bingo

File: `posts/out/12-05-bingo.png`. No AI label. Engagement post: people
screenshot it, circle squares and share it to Stories.

```
date night bingo 🎯 screenshot it, circle yours, tag your person.
we got a blackout on our first try.
(the fix for every square: you both swipe, ForkIt calls the match.)
#datenight #couplesbelike #relationshipmemes #whattoeat
```

Alt text: "A 3 by 3 bingo card titled date night bingo with squares like
'vetoed 6 places in a row', 'you pick, no you pick' and, in the free square,
'idk, what do you want?'"

## Sat 5 Dec · Carousel: Cozy weekend

Files: `posts/out/12-06-cozy-cookin-1.png` … `-7.png`. **AI label on**
(slide 1). Recipe slides are real Cook In cards: Creamy Garlic Tuscan Chicken,
Mushroom Risotto, Chicken Alfredo, Homemade Ramen, Chicken Tikka Masala.

```
cozy weekend menu, chosen by swiping 🍝
5 of the 20 dinners in Cook In. swipe with whoever you're cooking for and the match comes with ingredients, steps and a shopping list you can share.
which one are you making? save this for later.
(cover scene is AI-generated)
#weekendcooking #cookathome #comfortfood #dinnerideas
```

## Sun 6 Dec · Carousel: How ForkIt picks the winner

Files: `posts/out/12-07-majority-1.png` … `-7.png`. No AI label. The
"does it work for groups?" answer, and the post to link whenever someone asks.

Slides: intro → 2 of 2 → 2 of 3 → 3 of 4 → 3 of 5 → nobody matches alone → CTA.

```
how ForkIt picks the winner: a strict majority of your room.
2 of 2, 2 of 3, 3 of 4, 3 of 5. a tie keeps everyone swiping, and nobody can match alone, so the loudest person in the group chat doesn't automatically win.
#officelife #teamlunch #friendgroup #whattoeat
```

## Mon 7 Dec · Reel: Things my partner said no to tonight

File: `posts/reels/12-08-partner-said-no.mp4` (18 s). **AI label on**
(background scene). Keep it affectionate in replies: the joke is the
indecision, never the partner.

Beat: list of vetoed dinners, each crossed out with a pass sound → "things we
both swiped right on: 1" → real swipe and match → "date night: decided."

```
things my partner said no to tonight, a list
(things we both swiped right on: 1)
ForkIt: you both swipe, it calls the match. no more 45-minute menu standoffs.
(couch scene is AI-generated; the app footage is real, sample restaurants)
#datenight #couplesbelike #couplegoals #whattoeat
```

## Tue 8 Dec · Single image: Holiday shopping

File: `posts/out/12-09-food-court.png`. **AI label on**.

```
holiday shopping: 4 hours. picking where to eat after: also 4 hours.
next time, one of you opens a room and everyone swipes. majority picks, you go eat.
(scene is AI-generated)
#holidayshopping #whattoeat #friendgroup #lunchbreak
```

## Wed 9 Dec · Reel (you film it): Why I built ForkIt

The one post nothing can generate: you, on camera, 20–30 s, filmed on your
phone in normal light. Founder clips tend to beat polished ads for new
apps because they're obviously real. Hold the phone vertical at eye
level, no script card, one take is fine.

Talking points (say it your way):

1. "Every night, the same conversation: 'what do you want?' 'idk, what do you
   want?'" (hook, first 2 seconds)
2. "So I built an app for it. You and whoever you're eating with swipe on
   dishes, like Tinder, and when most of you like the same one, it's a match."
3. Cut to 3–4 s of the real app (screen record your own phone: Friends →
   invite → swipe → match). Turn on Do Not Disturb first.
4. "It does Cook In too: it picks a recipe and scales it for however many of
   you there are."
5. "It's free on iPhone. Android is in beta, link in bio. Tell me the worst
   dinner argument you've had."

```
i built an app because i was tired of "idk, what do you want?"
it's free, it's on iPhone (Android beta too), and it has settled every dinner argument in our house so far. try it tonight and tell me how it goes.
#appdeveloper #indiedev #buildinpublic #whattoeat
```

If you can't film by Tuesday night, swap in the launch Reel
(`posts/hook-couple.mp4` edit from [posts/captions.md](posts/captions.md)) and
move this to the next week.

## Thu 10 Dec · Carousel: Friendsmas dinner

Files: `posts/out/12-11-friendsmas-1.png` … `-5.png`. **AI label on**
(slide 1).

```
friendsmas dinner: 8 people, 1 vote 🎄
tap Friends, share one invite, everyone swipes. 5 of 8 like the same place and it's decided. now you just have to pick a date (we can't help with that one).
(cover scene is AI-generated)
#friendsmas #holidaydinner #friendgroup #dinnerplans
```

## Fri 11 Dec · Reel: It does the math

File: `posts/reels/12-12-it-does-the-math.mp4` (10 s). No AI label. A close-up
of the servings stepper: Serves 4 → 8, cups, grams and cans all rescale.

```
cooking for 4? 8? the whole crew?
ForkIt rescales every amount in the recipe when you tap +, then you can share the shopping list with everyone bringing something.
#cookingforacrowd #holidaycooking #easyrecipes #cookathome
```

## Sat 12 Dec · Single image: Worst veto excuse

File: `posts/out/12-13-veto-excuses.png`. No AI label. Comment bait to end the
two weeks; reply to every answer, and pick the best 3 for a Story on Sunday.

```
drop your group's worst veto excuse 👇
we'll start: "i had pasta for lunch… on tuesday"
#whattoeat #friendgroup #couplesbelike #foodmemes
```

---

## Stories, every day

Stories keep you at the front of followers' feeds between posts. Schedule
the plain ones in Business Suite; the ones marked **app** need a sticker and
are posted from the Instagram app on the day.

| Day | Story | How |
|---|---|---|
| Sun 29 | Share the Reel to your Story + "new: how ForkIt works in 15 seconds" | app (share button) |
| Mon 30 | `story-poll-dinner.png` + **poll** sticker: Pasta / Tacos | **app** |
| Tue 1 | Share the carousel + **question** sticker "which of the 4 are you?" | **app** |
| Wed 2 | Share the Reel; then `story-link.png` + **link** sticker to the App Store | **app** |
| Thu 3 | Share the bingo post; reshare people who post their filled-in bingo | app |
| Fri 4 | `story-poll-in-out.png` + poll: Cook in / Go out | **app** |
| Sat 5 | Share the carousel + poll "which one tonight?" (Tuscan chicken / ramen) | **app** |
| Sun 6 | Repost the best Saturday-poll result + share the majority carousel | app |
| Mon 7 | Share the Reel | Business Suite or app |
| Tue 8 | `story-question.png` + **question** sticker | **app** |
| Wed 9 | Share the founder Reel + `story-link.png` with link | **app** |
| Thu 10 | Share the carousel + "planning a friendsmas? send this to the group" | app |
| Fri 11 | Share the Reel | Business Suite or app |
| Sat 12 | Share the veto-excuse post; next day, the 3 best answers | app |

Add each Story you want kept to a Highlight: **How it works** (Reels 29 Nov,
11 Dec, majority carousel), **Cook In**, **Get the app** (link Stories).

## What to watch

After two weeks, check Business Suite → Insights → Content and keep doing the
two formats with the most **shares and saves per reach** (not likes). Expect
the friend-group carousel, bingo and the group-chat reel to lead on shares.
Downloads by source are in App Store Connect → Analytics; see
[ads.md](ads.md#measure-downloads) for a tracked link so you can tell what came
from Instagram.
