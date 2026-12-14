# Roadmap: more activity, easier exploration

**Status:** proposal for review · **Written:** 14 Dec 2026

## Summary

The app already has the basics: a feed with multi-select filters, Discover (swipe), likes and dislikes, comments, favorites, "my one", "More like this" and profiles. What's missing is **a reason to come back** and **ways to browse other than scrolling one feed**.

Recommended order:

1. **Now:** feed sections (trending, new), "Tried it / Want to try", and choosing types and tags at sign-up. Small, and the feed feels alive at once.
2. **Next:** a map of places, then follows with a weekly digest. These are the two biggest levers for exploration and for return visits.
3. **Later:** Ask the community, collections, supermarket details.
4. **Only when activity grows:** taste match, small rewards.

## Where we start from

Counted from the live feed on 14 Dec 2026:

| | |
|---|---|
| Things | 2,742 |
| Supermarket products | ~1,150 (42%) |
| Places | ~890 (32%) |
| Recipes | ~360 |
| Services | ~165 |
| Electronics | ~145 |
| Books, series, films, podcasts | under 30 together |

Most things arrive through the WhatsApp importer, not from members sharing on the site. So the community is already active in WhatsApp. The web app needs to give people a reason to open it and to add to it.

Data we can build on, without new tracking:

- Likes, dislikes and comments each carry a `date_created`, which is enough for "trending".
- Members have a private `email`, which is enough for a digest.
- Members' feed choices (types and tags) are already stored as `feed_filters`.

## How each idea is scored

Each idea gets three scores from 1 to 5:

- **Value:** how much it adds to activity or exploration.
- **Applicability:** how well it fits the content and community we have today. For example, a map suits 890 places; taste match needs more likes than we have.
- **Complexity:** how much work it is. 1 is a few days; 5 is several weeks or new infrastructure.

**Priority = 2 × Value + Applicability − Complexity.** Value counts double because it is the point of the work. Ties go to the less complex idea.

| # | Idea | Value | Applicability | Complexity | Priority | Phase |
|---|---|:-:|:-:|:-:|:-:|---|
| 1 | Feed sections: trending and new | 4 | 5 | 1 | **12** | Now |
| 2 | Tried it / Want to try | 4 | 5 | 2 | **11** | Now |
| 3 | Map of places | 5 | 4 | 3 | **11** | Next |
| 4 | Follows + weekly digest | 5 | 4 | 3 | **11** | Next |
| 5 | Choose types and tags at sign-up | 3 | 5 | 1 | **10** | Now |
| 6 | Ask the community | 4 | 4 | 3 | **9** | Later |
| 7 | Collections (curated lists) | 4 | 4 | 3 | **9** | Later |
| 8 | Supermarket details: where, price, shopping list | 3 | 4 | 3 | **7** | Later |
| 9 | Taste match between members | 3 | 3 | 3 | **6** | When active |
| 10 | Small rewards for sharing | 2 | 3 | 2 | **5** | When active |

Choosing types and tags at sign-up (#5) scores below the map and the digest, but it goes in Phase 1 because it takes only a few days and makes the digest better when that arrives.

---

## Phase 1: Now (about 1–2 weeks)

### 1. Feed sections: trending and new

**What:** short rows above the feed, such as "Trending this week" (most liked and commented in the last 7 days), "New today" and "Most loved recipes". Each row has a "See all" link into the filtered feed.

**Why:** today the feed always opens the same way. Sections change every day, so a visit is worth making, and they expose kinds people wouldn't filter for.

**Scope:**
- **API:** `GET /api/feed/sections`, returning a few short lists. Trending counts likes and comments since a date. Cache it like "More like this" (5 minutes).
- **UI:** rows that scroll sideways, with no new page.
- **Data:** none new.

**Risk:** if likes are sparse, trending repeats itself. Fall back to "newest with a picture" when a row would be thin.

**Measure:** clicks on section items, and the share of visits that open at least one item.

### 2. Tried it / Want to try

**What:** two one-tap buttons on every item. "Tried it" adds to a public count ("34 people tried this"). "Want to try" adds the item to the member's private list, shown as a tab next to Favorites.

**Why:** "I tried it" says more than a like, especially for supermarket products and places, which are most of the content. A to-try list also gives people a reason to come back.

**Scope:**
- **Data:** `otts_tried` and `otts_want`, shaped like `otts_likes`.
- **API:** the same put and delete pattern as likes.
- **UI:** buttons beside the like buttons; a count on cards; a "Want to try" tab.

**Risk:** too many buttons on the item page. Group them with like and dislike in one row.

**Measure:** taps per item view, and the share of members with a non-empty to-try list.

### 5. Choose types and tags at sign-up

**What:** after signing up, one screen: "What do you want to see?" Pick 3–5 types or tags. This sets the member's feed and later their digest.

**Why:** a new member sees supermarket products first, because that's 42% of the content, whatever they came for.

**Scope:** reuses the "Customize feed" panel and the stored `feed_filters`. It's a new step after sign-up, skippable.

**Measure:** completion rate, and second-week return of members who picked versus those who skipped.

---

## Phase 2: Next (about 3–5 weeks)

### 3. Map of places

**What:** a map view of places, using the same filters (for example "cafés", "bakeries"), with a "near me" button. Tapping a pin shows the card. The item page shows a small map.

**Why:** there are 890 places, and a map is how people explore places. A list of 890 isn't.

**Scope:**
- **Data:** `lat` and `lng` on things. Fill in existing places once by geocoding title + area with Google Places, flagging low-confidence matches for review. Geocode new places when they're shared.
- **API:** `GET /api/feed?view=map&bbox=…`, returning pins only.
- **UI:** a map library (MapLibre with free tiles, or Google Maps). Show the map as a toggle on the feed when Places is the only type picked.

**Risks:** geocoding accuracy for short titles ("Meyhane"), and map tile cost (MapLibre with free tiles avoids it). Asking a member's location must be optional.

**Measure:** map opens per week, and items opened from the map.

### 4. Follows + weekly digest

**What:** follow a member. Once a week, send an email (and later WhatsApp): "12 new things from people you follow, 3 new in your tags, the week's most liked". Members choose how often, or turn it off, in Settings.

**Why:** nothing brings people back today unless they think of it. A digest is the main lever for return visits, and it brings the WhatsApp-sourced things back to the people who'd care.

**Scope:**
- **Data:** `otts_follows` (`follower`, `followee`), and digest settings on the member.
- **API:** follow and unfollow; a "following" filter on the feed.
- **Sending:** a weekly scheduled job (Vercel Cron) and an email provider (Resend or Postmark). Every email needs an unsubscribe link.
- **UI:** a Follow button on profiles; "Following" in the feed filter sheet.

**Risks:** email deliverability; rules on consent and unsubscribing; empty digests for new members. Item #5 fills those with their chosen tags.

**Measure:** digest open and click rate, and weekly returning members.

---

## Phase 3: Later (about 4–6 weeks)

### 6. Ask the community

**What:** a member posts a short request ("a good dentist near Moda?", "gluten-free pasta that tastes right?"). Others answer by linking an existing thing or sharing a new one. Answers can be liked.

**Why:** it turns quiet browsers into contributors, and it matches how the WhatsApp group already works.

**Scope:**
- **Data:** `otts_asks` and `otts_answers`, with the asker told when there's an answer.
- **UI:** an "Ask" page, plus open questions in the feed.

**Risk:** it needs moderation. Reuse the editor and admin roles and the removal flow.

### 7. Collections (curated lists)

**What:** a member groups things, their own or anyone's, into a titled list with a cover: "My weekly Migros basket", "Best breakfasts in Kadıköy". Lists have their own share link.

**Why:** a list is easier to share outside the app than one item, and making lists is a reason to browse.

**Scope:**
- **Data:** `otts_collections` and `otts_collection_items`, ordered.
- **UI:** "Add to collection" on items; collections on profiles; a collection page.

**Risk:** a list that points at a removed thing. Drop the entry, as favorites do.

### 8. Supermarket details

**What:** for supermarket products, record where to buy (shop) and a rough price, and offer a shareable shopping list built from "Want to try".

**Why:** this is the largest category, and these details make it useful while shopping.

**Scope:** optional `shop` and `price` fields, kept accurate through the existing "suggest a change" flow, plus a shopping-list view.

**Risk:** prices go stale. Show the date they were set.

---

## When activity grows

### 9. Taste match

"You and @freda agree on 8 of 10 things", shown on profiles, and later "people like you also recommend". This needs enough likes and "Tried it" per member to mean anything. Revisit once #2 has been live for a couple of months.

### 10. Small rewards for sharing

A badge when someone's thing is the most liked in its tag that week, or a monthly "top sharers" mention. This works only once there's activity to reward, and too much of it puts people off. Keep it light.

---

## Measuring progress

Track these before Phase 1 ships, so there's a baseline:

- **Weekly active members:** opened the app, and did something (liked, shared, commented, tried).
- **Return rate:** members active in two weeks in a row.
- **Items opened per visit:** shows how well exploring works.
- **Shared on the site versus imported:** shows whether members contribute directly.

Today none of these are tracked. A small event log, or Vercel Web Analytics custom events, should come first.

## Questions for review

1. **Digest channel:** email first, or WhatsApp first? WhatsApp would reach people where they already are, but it needs the WhatsApp Business API and approved message templates.
2. **Map provider:** MapLibre with free tiles (no cost, less polish) or Google Maps (familiar, paid beyond the free allowance)?
3. **Visibility of "Tried it":** should it be public on profiles ("Freda tried 40 things"), or private like favorites?
4. **"Ask the community":** open to everyone signed in, or to editors first while moderation is worked out?
