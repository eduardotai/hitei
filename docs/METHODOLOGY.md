# Methodology

XpostNote gives a post a grade from 0 to 10. Half of the math is X's and half is
ours. This page says which half is which.

## The formula

X ranks a post for a reader like this:

```
value = Σ  weight(action) × chance(action)
value × 0.75   when the reader does not follow the author
```

The weights are public. The chances are not: at X, a model called Phoenix
predicts them for each reader from what that reader did before. A page that only
sees your text cannot know them, so XpostNote starts from an average post and
moves each chance up or down by what it finds in yours.

The value becomes a grade by comparing it with the average post:

```
r     = (value / value of the average post) ^ 2.4
grade = 10 × r / (1 + r)
```

The average post gets 5. Twice its value gets 8.4, half gets 1.6. The exponent is
our choice: it spreads ordinary posts across the scale. It never changes which of
two posts wins.

The same text, media and audience always give the same grade. There is no
language model and no randomness.

## What comes from X

Everything here is read from [xai-org/x-algorithm](https://github.com/xai-org/x-algorithm)
by [`scripts/sync-weights.mjs`](../scripts/sync-weights.mjs) or cited in the code.

| What | Where in X's repository |
| --- | --- |
| Weights in production | `vm-ranker/params.rs`, public since 2026-09-23 |
| Weights before that date, for the change log | `home-mixer/params/param.rs` |
| 0.75 for non-followers, +15 on replies between mutuals | same files |
| Dropping the actions a bait post asks for, on since 2026-12-04 | `ExcludeIneligibleEngagementHeads` |
| What each label does (`PROMOTES_REPLIES`, `PROMOTES_SHARES`, `PROMOTES_CLICKS`, insults, spam) | `under-the-hood/strato/lib/underTheHoodLabels.strato` |
| Counting characters and links | `home-mixer/models/content_features.rs` |

X warns against reading the weights as counts, and so do we. A report weighs
−234 and a like 0.708, but a report does not cancel 330 likes: the weight
multiplies a predicted chance, and X puts the chance of a report more than 1000
times below that of a like.

## What we estimate

**The average post.** Two anchors come from X's code: a post with no history
starts at 0.75 likes per 50 impressions (1.5%), and a report is more than 1000
times rarer than a like. The other chances are our judgement. They live in
`AVERAGE` in [`src/engine/score.ts`](../src/engine/score.ts).

**What each trait does.** `detect()` in the same file is the full list, one line
per trait, with the multiplier it applies. Each has a basis, shown on the page:

- `code`: X's repository describes the consequence. How we spot the trait is
  ours. X runs a language model; we match wording, and we chose 5 hashtags and 6
  mentions as the point where it becomes abuse.
- `study`: measured by someone else, linked below.
- `estimate`: our judgement about how people read.

**Links and video.** X's code has no penalty for either. The multipliers come from
[Buffer's 2026 study](https://buffer.com/resources/state-of-social-media-engagement-2026/)
of 52 million posts: median engagement on X of 3.56% for text, 3.40% for images,
2.96% for video and 2.25% for links. Other data disagrees on the order:
[Measure Studio](https://www.measure.studio/blog/good-engagement-rate) has images
and video above text. Both put links last.

**Time.** `dwell_time` has a weight per second. `click_dwell_time` is normalized
over 120 seconds in X's code, so we read its prediction as a share of that scale.

**Hidden posts.** When X would hide a post from non-followers, the grade for that
audience stops at 1.5.

## What we left out

- `post_video`, weight 25. X does not explain what it measures.
- Everything about you: past engagement, reputation, how often you post.
- The post's topic and whether anyone cares about it.

## Not in X's sum

We looked for these because people often ask: bookmarks, verified or Premium
status, hashtags as a boost, a link penalty, time of day. None is a term in the
ranking sum. Posts older than 48 hours are filtered out of For You.

## How to read a grade

Compare versions of the same post. A 7 is not twice as good as a 3.5, and no grade
predicts reach. We have not checked the grades against real performance: that
needs impression data we do not have. If you do, open an issue.
