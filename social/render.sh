#!/usr/bin/env bash
# Renders every carousel slide in social/posts/ from slide.html.
# Usage: social/render.sh   (from the repo root; needs Chrome and node_modules)
set -euo pipefail
cd "$(dirname "$0")/posts"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

# name | query string (see slide.html) | optional height (default 1350).
# *word* = orange.
SLIDES=(
  "01-couples-1|type=hook&img=img/couple.jpg&title=“idk… what do *you* want?”&sub=every couple, every night"
  "01-couples-2|type=app&shot=swipe-together&title=Tap Friends. *Invite* your person.&sub=They join from their own phone. No sign-up."
  "01-couples-3|type=app&shot=dine-out&title=Swipe *dishes*, not arguments.&sub=Right if you'd eat it, left if you wouldn't."
  "01-couples-4|type=app&shot=match-dinner&low=1&title=You both like it? *Dinner's decided.*&sub=No vetoes. No “anything is fine.”"
  "01-couples-5|type=cta"

  "02-office-1|type=hook&img=img/office.jpg&title=the 11:58am *lunch* meeting&sub=the whole team. zero decisions."
  "02-office-2|type=app&shot=group-office&title=Drop one code in the *team chat*.&sub=Everyone joins from their desk."
  "02-office-3|type=app&shot=group-swipe-lunch&title=Everyone swipes. *At once.*&sub=No thread. No “I'm easy.”"
  "02-office-4|type=app&shot=match-lunch&low=1&title=Majority wins. *Lunch is decided.*&sub=One shared pick for the whole group."
  "02-office-5|type=cta&title=Swipe right on *lunch*"

  "03-friends-1|type=hook&img=img/friends.jpg&title=the group chat at 6pm on a *friday*&sub=“i'm down for whatever” ×4"
  "03-friends-2|type=app&shot=group-swipe-dinner&title=One link. *Everyone* swipes.&sub=From their own phone, wherever they are."
  "03-friends-3|type=app&shot=match-dinner&low=1&title=Most of you like it? *It's a match.*&sub=Strict majority, so nobody gets steamrolled."
  "03-friends-4|type=cta"

  "04-cookin-1|type=hook&img=img/fridge.jpg&title=staring into the fridge like it *owes us money*&sub=what's for dinner, at home edition"
  "04-cookin-2|type=app&shot=cook-in&title=*Cook In* mode: swipe on recipes.&sub=20 home-cooked dinners, swiped together."
  "04-cookin-3|type=app&shot=match-cook-in&low=1&title=The match comes with the *recipe*.&sub=Ingredients and steps, right on the match."
  "04-cookin-4|type=app&shot=recipe&title=Scaled to *your crew*.&sub=Tap %2B for servings, tick things off, share the list."
  "04-cookin-5|type=cta&title=Swipe right on *dinner in*"

  "05-launch|type=app&shot=launch-splash&title=What's for *dinner?*&sub=Open ForkIt and swipe on your first recipe."

  # December 2026 schedule (social/schedule/README.md)
  "12-01-leftovers|type=hook&noswipe=1&img=img/leftovers.jpg&title=leftovers, day 4. *we need a new plan.*&sub=Cook In: 20 real dinners, swiped together"

  "12-02-friend-types-1|type=hook&img=img/friend-types.jpg&title=every friend group has *these 4 people*&sub=which one are you?"
  "12-02-friend-types-2|type=text&emoji=🙅&kicker=type 1 · the vetoer&title=“not that. or that. *or that.*”&sub=Has never suggested a place. Has rejected all of them.&fix=they can pass on everything. A match only needs a majority."
  "12-02-friend-types-3|type=text&emoji=🤷&kicker=type 2 · the “anything is fine”&title=“honestly, *i'm easy*”&sub=Is not easy.&fix=votes are private, so they can finally like what they actually want."
  "12-02-friend-types-4|type=text&emoji=🥤&kicker=type 3 · the one who already ate&title=“i'll just get *a drink*”&sub=Ate at 4:30. Still has opinions.&fix=they still swipe, and their likes count like everyone else's."
  "12-02-friend-types-5|type=text&emoji=🌮&kicker=type 4 · the taco loyalist&title=“…or we could *do tacos*”&sub=Every time. Every single time.&fix=if most of you like the tacos too, it's tacos. That's democracy."
  "12-02-friend-types-6|type=app&shot=group-swipe-dinner&title=One room. *Everyone* swipes.&sub=Most of you like the same place? It's a match."
  "12-02-friend-types-7|type=cta&title=Send this to *the group chat*&foot=Free on iPhone · Android beta|link in bio"

  "12-05-bingo|type=bingo&title=date night *bingo*&sub=screenshot it, circle yours, tag your person&cells=vetoed 6 places in a row|“we always go there”|read one menu for 20 minutes|“you pick” “no, *you* pick”|“idk, what do *you* want?”|“i'm not that hungry” (orders 3 things)|suggested the place they vetoed earlier|ended up at the usual spot anyway|cereal at 9:40pm"

  "12-06-cozy-cookin-1|type=hook&img=img/sunday-pasta.jpg&title=cozy weekend? *let the deck decide.*&sub=5 dinners waiting in Cook In"
  "12-06-cozy-cookin-2|type=app&shot=recipe-r1&title=Creamy Garlic *Tuscan Chicken*&sub=35 min · Easy · the one everyone swipes right on"
  "12-06-cozy-cookin-3|type=app&shot=recipe-r13&title=Mushroom *Risotto*&sub=40 min · stir, sip, stir again"
  "12-06-cozy-cookin-4|type=app&shot=recipe-r19&title=Chicken *Alfredo*&sub=25 min · Easy · weeknight hero"
  "12-06-cozy-cookin-5|type=app&shot=recipe-r2&title=Homemade *Ramen*&sub=45 min · the soft-boiled egg is worth it"
  "12-06-cozy-cookin-6|type=app&shot=recipe-r4&title=Chicken *Tikka Masala*&sub=50 min · makes the whole place smell amazing"
  "12-06-cozy-cookin-7|type=cta&title=Swipe right on *dinner in*&foot=Free on iPhone · Android beta|link in bio"

  "12-07-majority-1|type=text&emoji=🗳️&title=how ForkIt *picks the winner*&sub=it's a strict majority of your room. here's what that means →"
  "12-07-majority-2|type=rule&votes=2/2&title=Two of you? *Both* have to like it.&sub=No more “i guess that's fine.”"
  "12-07-majority-3|type=rule&votes=2/3&title=Three of you? *Any two* agree, it's a match.&sub=The odd one out still had a vote."
  "12-07-majority-4|type=rule&votes=3/4&title=Four of you? You need *three*.&sub=A 2–2 split keeps everyone swiping."
  "12-07-majority-5|type=rule&votes=3/5&title=Five of you? *Three* is enough.&sub=Big groups land fast and nobody gets steamrolled."
  "12-07-majority-6|type=text&emoji=🙋&title=and nobody *matches alone*.&sub=A match always needs at least two people, so one loud vote can't decide for the group."
  "12-07-majority-7|type=cta&foot=Free on iPhone · Android beta|link in bio"

  "12-09-food-court|type=hook&noswipe=1&img=img/food-court.jpg&title=holiday shopping: 4 hrs. *picking where to eat: also 4 hrs.*&sub=one room, everyone swipes, done"

  "12-11-friendsmas-1|type=hook&img=img/friendsmas.jpg&title=friendsmas dinner: *8 people, 1 vote*&sub=the plan for planning it →"
  "12-11-friendsmas-2|type=app&shot=swipe-together&title=Tap Friends. *Share one invite.*&sub=Everyone joins from their own phone. No sign-up."
  "12-11-friendsmas-3|type=app&shot=group-swipe-dinner&title=Everyone swipes *at once*.&sub=Votes stay private, so nobody caves to the loudest friend."
  "12-11-friendsmas-4|type=app&shot=match-dinner&low=1&title=Five of eight like it? *Decided.*&sub=Strict majority, then it's just picking a time."
  "12-11-friendsmas-5|type=cta&title=Swipe right on *the group dinner*&foot=Free on iPhone · Android beta|link in bio"

  "12-13-veto-excuses|type=text&emoji=💬&title=drop your group's *worst veto excuse*&sub=we'll start: “i had pasta for lunch… on tuesday”"

  "story-poll-dinner|type=text&emoji=🍝&title=pasta or *tacos* tonight?&sub=vote below. we'll make it a Cook In deck.|1920"
  "story-poll-in-out|type=text&emoji=🛋️&title=tonight: cook in or *go out*?&sub=(ForkIt does both)|1920"
  "story-question|type=text&emoji=🤔&title=what's your group's *go-to* “we can't decide” spot?&sub=answer below|1920"
  "story-link|type=text&emoji=🍴&title=stop deciding. *start swiping.*&sub=tap the link to get ForkIt|1920"

  "ad-couples-4x5|type=app&shot=match-dinner&low=1&title=“idk, what do you want?” *Solved.*&sub=You both swipe. ForkIt finds the dinner you both like."
  "ad-office-1x1|type=app&shot=group-swipe-lunch&title=Team lunch, decided in *one room*.&sub=One code. Everyone swipes. Majority wins.|1080"
  "ad-cookin-4x5|type=app&shot=match-cook-in&low=1&title=What's for dinner? *Swipe on it.*&sub=20 home recipes. The match comes with the recipe."
  "ad-group-9x16|type=app&shot=group-swipe-dinner&title=Your group swipes. *ForkIt picks.*&sub=Free on iPhone. No sign-up, no group chat spiral.|1920"
)

mkdir -p out
[[ -z "${1:-}" ]] && rm -f out/*.png
ONLY="${1:-}"   # optional name prefix, e.g. social/render.sh 12-
for s in "${SLIDES[@]}"; do
  name="${s%%|*}"; query="${s#*|}"; height=1350
  [[ -n "$ONLY" && "$name" != "$ONLY"* ]] && continue
  if [[ "$query" =~ \|([0-9]+)$ ]]; then height="${BASH_REMATCH[1]}"; query="${query%|*}"; fi
  [[ "$height" != 1350 ]] && query="$query&h=$height"
  "$CHROME" --headless --hide-scrollbars --allow-file-access-from-files \
    --window-size=1080,$height --virtual-time-budget=3000 \
    --screenshot="$PWD/out/$name.png" "file://$PWD/slide.html?$query" 2>/dev/null
  echo "out/$name.png"
done
