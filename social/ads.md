# Paid test and other ways in front of people

A small Meta ads test that runs alongside the [two-week schedule](schedule-2026-12.md),
then a list of free channels beyond our own feed.

## The Meta ads test (Wed 2 – Tue 15 Dec)

### Why this setup

- **Objective: Traffic → Link clicks, to the App Store.** ForkIt has no Meta
  SDK, so Meta can't see installs: an App promotion campaign optimizing for
  installs would be optimizing blind. Link clicks to the App Store page are
  the honest metric we can get; App Store Connect shows what happened next
  (see [Measure downloads](#measure-downloads)).
- **iPhone only.** Android is a closed beta through the sign-up form, so
  paid Android clicks would mostly bounce. In the ad set, Placements →
  Devices and operating systems → **iOS only**. Organic posts keep "Android
  beta" for the people who want in.
- **Real app creative only.** Every ad below is a real screen recording or
  screenshot (sample restaurants, labeled). No AI-generated people in ads:
  it avoids disclosure questions in ad review and is what the app actually
  looks like.

### Campaign settings (Ads Manager → Create)

| Setting | Value |
|---|---|
| Campaign objective | Traffic |
| Campaign name | `forkit-traffic-dec-test` |
| Budget | Ad set budget, **$10/day**, Wed 2 Dec 12:00 AM – Tue 8 Dec 11:59 PM ET (≈ $70 plus tax; Meta may spend up to 75% over on a single day, never more than 7 × $10 for the week) |
| Conversion location | Website (the App Store link is a website to Meta) |
| Performance goal | Maximize number of link clicks |
| Website URL | the tracked App Store link from [Measure downloads](#measure-downloads), or `https://apps.apple.com/us/app/forkit-swipe-to-decide/id6819387031` |
| Location | United States (narrow to your metro first if you'd rather test locally) |
| Age | 18–65+ (narrower ranges shut out older group organizers and cost more per click) |
| Audience | Advantage+ audience, with suggested interests *Restaurants*, *Cooking* |
| Placements | Manual: Facebook, Instagram and Threads (no Audience Network); devices **mobile, iOS only** |
| Call to action | Download |
| Creative enhancements | All Advantage+ and essential enhancements **off** (no AI touch-ups, generated media, music or video effects), so every ad shows the real app as recorded |
| Ad set name | `ios-us-18plus` |
| Ad names | `A-how-it-works-reel`, `B-couples-4x5`, `C-office-1x1`, `D-group-9x16` |
| Special ad categories | none |

After 7 days, turn off any ad whose cost per link click is more than twice
the best one's, and move the budget to the winner for the second week
(9–15 Dec) with the holiday copy. Below ~1,000 impressions an ad hasn't had a
fair test yet; wait before judging it.

### The four ads

| Ad | Creative | Placement it's made for |
|---|---|---|
| A · How it works | `posts/reels/11-30-cookin-in-15s.mp4` | Reels, Stories (9:16) |
| B · Couples | `posts/out/ad-couples-4x5.png` | Feed (4:5) |
| C · Office | `posts/out/ad-office-1x1.png` | Feed, right column (1:1) |
| D · Groups | `posts/out/ad-group-9x16.png` | Stories (9:16) |

Spare: `posts/out/ad-cookin-4x5.png` (Cook In, 4:5) if you want a fifth ad or
to swap out a loser. For B and C, use **Asset customization** to add the 9:16
story version (D) so each ad has the right shape everywhere.

**Primary text** (Meta rotates them if you add all three):

1. `"idk, what do you want?" ends here. Everyone swipes on dishes, and when most of you like the same one, dinner's decided. Free on iPhone.`
2. `The group chat has been "deciding" for an hour. Send one ForkIt link instead: everyone swipes, majority wins, you go eat.`
3. `Staying in? Swipe on 20 home recipes together. The match comes with the recipe, scaled for however many of you there are.`

**Headlines:** `Swipe right on dinner` · `End the "idk, you pick" loop` ·
`Your group swipes. ForkIt picks.`

**Description:** `Free on iPhone. No sign-up.`

Holiday copy for week 2: primary text `Holiday dinner with 8 people? One
invite, everyone swipes, 5 of 8 like it and it's decided.` and headline
`Friendsmas dinner, decided`.

### Boosting organic posts

Separate from the campaign: 48 hours after each post, look at Insights. If
one post has clearly more shares + saves per reach than the others, boost it
(Business Suite → the post → **Boost**) for $5/day × 5 days, audience "People
you choose through targeting" with the settings above, button **Learn more**
to the App Store link. Boosting a post that's already working costs less per
click than a cold ad.

### Measure downloads

Make a tracked App Store link so App Store Connect can tell Meta traffic
apart from everything else:

1. App Store Connect → **Apps** → ForkIt → **Analytics** → **Acquisition** →
   **Campaigns** → **Generate a campaign link** (the exact menu name may
   differ; it's the campaign link generator).
2. Campaign name `meta-dec`. It gives a link like
   `https://apps.apple.com/app/apple-store/id6819387031?pt=<your provider id>&ct=meta-dec&mt=8`.
3. Use that link as the ad's Website URL and in the boosted posts. Make a
   second one, `ct=ig-bio`, for the bio link if you want organic separate.

App Store Connect then reports impressions, product page views and
downloads for `meta-dec`. Apple shows campaign data only for users who
share analytics, so treat it as a minimum count, not an exact one.

## Beyond the feed

Cheapest first. Each one is a way to get in front of people who would never
see a brand account.

1. **The invite link is the ad.** Every room invite a user sends is free
   reach to people who need ForkIt right then. Keep the majority-rule
   carousel, the How it works highlight and Stories teaching "tap Friends, share one invite". When a post
   asks people to "send this to the group chat", it feeds the same loop.
2. **Collab posts with local food creators.** Instagram Collab posts appear
   on both profiles. Find 5–10 creators in your city with 2k–30k followers who
   post "where should we eat" content and DM them:
   > hey! i made a free app that settles "where should we eat": everyone swipes
   > and it picks the place most of you like. want to try it with your friends
   > and do a collab reel? no strings, happy to send you anything you need.
   Never pay anyone without a written agreement, and paid or gifted posts
   must use Instagram's **Paid partnership** label.
3. **Facebook Groups.** Local foodie, "new in town", couples and
   neighborhood groups. Post as yourself, read each group's rules first, and
   share it as "I made this, would love feedback", not an ad. One group a
   day at most, never the same text twice.
4. **Threads.** Post the text side of each idea (the veto excuses, bingo,
   "every friend group has these 4 people") as Threads posts; they work
   without images and Threads rewards replies.
5. **TikTok and YouTube Shorts.** Upload the same five reels (TikTok:
   Commercial Music Library only). The playbook ranks TikTok first for this
   humor; the files are already 9:16.
6. **Reddit and Product Hunt.** A maker post on r/SideProject, r/iosapps
   and r/AppIdeas ("I built a Tinder for picking dinner with friends, would
   love feedback"), and a Product Hunt launch on a Tuesday or Wednesday.
   Answer every comment.
7. **Print.** A QR code to the App Store page on a small card for office
   kitchens, campus boards and coffee-shop community boards. Apple's free
   [Marketing Tools](https://tools.applemarketingtools.com/) makes the badge
   and a QR code for the App Store link.
8. **Match of the week (from week 3).** Ask people to tag the account in a
   Story with their match screen, and reshare one a week. User content is
   free and is the best proof it works.
