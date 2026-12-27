import published from './weights.json'
import { readPost, type Features, type Post, type Span } from './features'

export type Head = keyof typeof published.weights
/** Who the post is being ranked for. */
export type Audience = 'out' | 'in' | 'mutual'

/**
 * Where a signal comes from.
 *  code      X's repository says so, and the effect below is the one it describes
 *  study     measured by someone else, cited in docs/METHODOLOGY.md
 *  estimate  our own judgement about how readers behave
 */
export type Basis = 'code' | 'study' | 'estimate'

export const WEIGHTS: Record<Head, number> = published.weights
export const PARAMS = published.params
export const SOURCE = published.source
export const HISTORY = published.history as { date: string; commit: string; key: string; from: number | boolean; to: number | boolean }[]

/**
 * Chances for an average text post, per impression. X's model predicts these per
 * viewer and does not publish typical values, so this is the estimated half of
 * the score. Two anchors do come from the code: a post with no history starts at
 * 0.75 likes per 50 impressions (ColdStartBetaAlpha0 / Beta0), and a report is
 * "more than 1000x" rarer than a like.
 */
const AVERAGE: Record<Head, number> = {
  favorite: 0.015,
  reply: 0.0012,
  retweet: 0.0015,
  quote: 0.0002,
  share: 0.0006,
  shareViaDm: 0.0003,
  shareViaCopyLink: 0.0004,
  click: 0.03,
  photoExpand: 0,
  openLink: 0,
  videoContinuation: 0,
  dwell: 0.35,
  dwellTime: 4, // seconds
  clickDwellTime: 0.0075, // share of the model's 120 second scale
  followAuthor: 0.0003,
  notInterested: 0.0002,
  muteAuthor: 0.00003,
  blockAuthor: 0.00004,
  report: 0.000012,
  notDwelled: 0.5,
}

const HEADS = Object.keys(AVERAGE) as Head[]
const NEGATIVE: Head[] = ['notInterested', 'muteAuthor', 'blockAuthor', 'report', 'notDwelled']
const SHARES: Head[] = ['share', 'shareViaDm', 'shareViaCopyLink']
const CLICKS: Head[] = ['click', 'clickDwellTime']

export type SignalId =
  | 'baitReplies' | 'baitShares' | 'baitClicks' | 'trading' | 'farming' | 'hashtagAbuse' | 'mentionAbuse'
  | 'explicit' | 'insult' | 'link' | 'overLimit'
  | 'hook' | 'slowStart' | 'weakOpener' | 'tooShort' | 'wall' | 'airy' | 'question' | 'genericQuestion'
  | 'numbers' | 'list' | 'firsthand' | 'contrast' | 'launch' | 'howto'
  | 'promo' | 'slop' | 'shouting' | 'exclamations' | 'emojis' | 'hashtags' | 'hostile'
  | 'image' | 'gallery' | 'lowRes' | 'extremeCrop' | 'flatImage' | 'video' | 'lowResVideo'

export interface Signal {
  id: SignalId
  tone: 'good' | 'bad' | 'note'
  basis: Basis
  /** Multiplies the predicted chance of each action. */
  effect?: Partial<Record<Head, number>>
  /** Predictions X throws away for this post. */
  zero?: Head[]
  /** X would hide the post from everyone who does not follow the author. */
  hides?: boolean
  spans?: Span[]
}

const all = (heads: Head[], by: number) => Object.fromEntries(heads.map((h) => [h, by])) as Partial<Record<Head, number>>
const REACTIONS: Head[] = ['favorite', 'reply', 'retweet', 'quote', ...SHARES, 'followAuthor']

function detect(f: Features): Signal[] {
  const out: Signal[] = []
  const add = (on: unknown, signal: Signal) => void (on && out.push(signal))
  const empty = f.length === 0

  // Rules written in X's code. The consequence is X's. How we spot them is ours: X
  // runs a language model, we match wording and count hashtags and mentions.
  const { bait } = f
  add(bait.replies.length, { id: 'baitReplies', tone: 'bad', basis: 'code', zero: ['reply', ...CLICKS], effect: { notInterested: 1.4 }, spans: bait.replies })
  add(bait.shares.length, { id: 'baitShares', tone: 'bad', basis: 'code', zero: SHARES, hides: true, spans: bait.shares })
  add(bait.clicks.length, { id: 'baitClicks', tone: 'bad', basis: 'code', zero: CLICKS, effect: { notInterested: 1.4 }, spans: bait.clicks })
  add(bait.trading.length, { id: 'trading', tone: 'bad', basis: 'code', hides: true, effect: { notInterested: 2 }, spans: bait.trading })
  add(bait.farming.length, { id: 'farming', tone: 'bad', basis: 'code', hides: true, effect: { notInterested: 1.6 }, spans: bait.farming })
  add(f.hashtags >= 5, { id: 'hashtagAbuse', tone: 'bad', basis: 'code', hides: true, effect: { notInterested: 1.8, favorite: 0.8 } })
  add(f.mentions >= 6, { id: 'mentionAbuse', tone: 'bad', basis: 'code', hides: true, effect: { notInterested: 1.6 } })
  add(f.explicit, { id: 'explicit', tone: 'bad', basis: 'code', hides: true, spans: f.explicit ? [f.explicit] : [] })
  add(f.insult, { id: 'insult', tone: 'bad', basis: 'code', hides: true, effect: { blockAuthor: 5, muteAuthor: 4, report: 6, notInterested: 2 }, spans: f.insult ? [f.insult] : [] })
  add(f.length > 280, { id: 'overLimit', tone: 'note', basis: 'estimate', effect: { click: 1.3, clickDwellTime: 1.4 } })

  // Buffer, 52M posts: link posts earn 2.25% median engagement, text posts 3.56%.
  add(f.links, { id: 'link', tone: 'bad', basis: 'study', effect: { ...all(REACTIONS, 2.25 / 3.56), click: 0.8 } })

  // How the text reads.
  add(f.weakOpener, { id: 'weakOpener', tone: 'bad', basis: 'estimate', effect: { dwell: 0.88, notDwelled: 1.12, favorite: 0.94, click: 0.92 }, spans: f.weakOpener ? [f.weakOpener] : [] })
  add(f.hook && !f.weakOpener, { id: 'hook', tone: 'good', basis: 'estimate', effect: { dwell: 1.12, notDwelled: 0.88, click: 1.15, favorite: 1.08 } })
  add(f.firstLineLength > 170, { id: 'slowStart', tone: 'bad', basis: 'estimate', effect: { dwell: 0.92, notDwelled: 1.1 } })
  add(!empty && f.readable < 45 && f.media.length === 0, { id: 'tooShort', tone: 'bad', basis: 'estimate', effect: { dwell: 0.85, shareViaCopyLink: 0.6, quote: 0.8, followAuthor: 0.8 } })
  add(f.longestBlock > 190, { id: 'wall', tone: 'bad', basis: 'estimate', effect: { dwellTime: 0.78, dwell: 0.9, notDwelled: 1.18, shareViaCopyLink: 0.88 } })
  add(f.newlines >= 2 && f.longestBlock <= 150 && f.length > 90, { id: 'airy', tone: 'good', basis: 'estimate', effect: { dwell: 1.08, dwellTime: 1.06, notDwelled: 0.92 } })

  // What gives people a reason to act.
  add(f.question === 'specific', { id: 'question', tone: 'good', basis: 'estimate', effect: { reply: 1.9, quote: 1.2, click: 1.12 } })
  add(f.question === 'generic', { id: 'genericQuestion', tone: 'bad', basis: 'estimate', effect: { reply: 1.2, notInterested: 1.1 } })
  add(f.numbers, { id: 'numbers', tone: 'good', basis: 'estimate', effect: { shareViaCopyLink: 1.25, quote: 1.15, click: 1.1, favorite: 1.05 } })
  add(f.list, { id: 'list', tone: 'good', basis: 'estimate', effect: { shareViaCopyLink: 1.4, share: 1.25, shareViaDm: 1.2, dwellTime: 1.08 } })
  add(f.intent === 'howto', { id: 'howto', tone: 'good', basis: 'estimate', effect: { shareViaCopyLink: 1.5, share: 1.3, shareViaDm: 1.3, followAuthor: 1.25 } })
  add(f.firsthand, { id: 'firsthand', tone: 'good', basis: 'estimate', effect: { followAuthor: 1.35, reply: 1.15, favorite: 1.1, dwellTime: 1.05 } })
  add(f.contrast, { id: 'contrast', tone: 'good', basis: 'estimate', effect: { quote: 1.6, reply: 1.35, click: 1.1, notInterested: 1.12 } })
  add(f.intent === 'launch', { id: 'launch', tone: 'good', basis: 'estimate', effect: { retweet: 1.3, shareViaCopyLink: 1.25, followAuthor: 1.2 } })

  // What makes people hit "not interested", the most active negative weight.
  add(f.promo, { id: 'promo', tone: 'bad', basis: 'estimate', effect: { notInterested: f.promo > 1 ? 2.2 : 1.6, muteAuthor: 1.5, favorite: 0.8, retweet: 0.7, reply: 0.8 } })
  add(f.slop, { id: 'slop', tone: 'bad', basis: 'estimate', effect: { notInterested: f.slop > 1 ? 1.6 : 1.25, favorite: f.slop > 1 ? 0.78 : 0.88, reply: 0.85, shareViaCopyLink: 0.8 } })
  add(f.shouting, { id: 'shouting', tone: 'bad', basis: 'estimate', effect: { notInterested: 1.5, muteAuthor: 1.3, favorite: 0.88 } })
  add(f.exclamations >= 3, { id: 'exclamations', tone: 'bad', basis: 'estimate', effect: { notInterested: 1.2, favorite: 0.95 } })
  add(f.emojis > 4, { id: 'emojis', tone: 'bad', basis: 'estimate', effect: { notInterested: 1.2, dwell: 0.95 } })
  add(f.hashtags >= 2 && f.hashtags < 5, { id: 'hashtags', tone: 'bad', basis: 'estimate', effect: { notInterested: 1.25, favorite: 0.92, dwell: 0.96 } })
  add(f.hostile && !f.insult, { id: 'hostile', tone: 'bad', basis: 'estimate', effect: { quote: 1.3, reply: 1.2, blockAuthor: 2.2, muteAuthor: 2, report: 1.8, notInterested: 1.4 } })

  // Media.
  const images = f.media.filter((m) => m.kind === 'image')
  const video = f.media.find((m) => m.kind !== 'image')
  add(images.length, { id: 'image', tone: 'good', basis: 'estimate', effect: { dwell: 1.06, favorite: 1.05 } })
  add(images.length > 1, { id: 'gallery', tone: 'good', basis: 'estimate', effect: { photoExpand: 1.4, dwellTime: 1.1 } })
  add(images.some((m) => Math.min(m.width, m.height) < 500), { id: 'lowRes', tone: 'bad', basis: 'estimate', effect: { photoExpand: 0.5, dwell: 0.94, favorite: 0.95 } })
  add(images.some((m) => m.width / m.height > 2.4 || m.width / m.height < 0.55), { id: 'extremeCrop', tone: 'bad', basis: 'estimate', effect: { photoExpand: 1.1, dwell: 0.94, favorite: 0.95 } })
  add(images.some((m) => m.contrast !== undefined && m.contrast < 14), { id: 'flatImage', tone: 'bad', basis: 'estimate', effect: { photoExpand: 0.7, dwell: 0.94 } })
  // Same Buffer study: video earns 2.96%.
  add(video, { id: 'video', tone: 'note', basis: 'study', effect: all(REACTIONS, 2.96 / 3.56) })
  add(video?.kind === 'video' && Math.min(video.width, video.height) < 720, { id: 'lowResVideo', tone: 'bad', basis: 'estimate', effect: { dwell: 0.95, favorite: 0.95 } })

  return out
}

/** Reading time at 15 characters a second, with most readers leaving long posts early. */
function secondsOnScreen(f: Features): number {
  const reading = f.readable / 15
  let seconds = 2.1 + 0.22 * Math.min(reading, 19) + 0.05 * Math.min(Math.max(reading - 19, 0), 90)
  const video = f.media.find((m) => m.kind !== 'image')
  if (video) seconds += Math.min((video.seconds ?? 6) * 0.25, 5)
  else if (f.media.length) seconds += 1.1
  return seconds
}

function predict(f: Features, signals: Signal[]): Record<Head, number> {
  const p = { ...AVERAGE, dwellTime: secondsOnScreen(f) }
  if (f.media.some((m) => m.kind === 'image')) p.photoExpand = 0.04
  if (f.links) p.openLink = 0.012
  const video = f.media.find((m) => m.kind !== 'image')
  // P(open) x seconds watched, the product X uses for this term.
  if (video) p.videoContinuation = 0.05 * Math.min((video.seconds ?? 6) * 0.5, 30)
  if (f.length === 0) {
    p.reply *= 0.7
    p.dwell *= 0.85
  }
  for (const head of HEADS) {
    let by = 1
    for (const signal of signals) by *= signal.effect?.[head] ?? 1
    // Signals overlap, so stacking many of them must not run away.
    p[head] *= Math.min(Math.max(by, 0.15), 6)
  }
  return p
}

export interface Line {
  head: Head
  chance: number
  weight: number
  value: number
  zeroed: boolean
}

function weigh(p: Record<Head, number>, zeroed: Set<Head>, audience: Audience) {
  const lines = HEADS.map((head): Line => {
    const boost = head === 'reply' && audience === 'mutual' ? PARAMS.mutualReplyBoost : 0
    const weight = WEIGHTS[head] + boost
    const off = zeroed.has(head)
    return { head, chance: p[head], weight, value: off ? 0 : p[head] * weight, zeroed: off }
  })
  const subtotal = lines.reduce((sum, line) => sum + line.value, 0)
  const factor = audience === 'out' ? PARAMS.outOfNetworkFactor : 1
  return { lines, subtotal, factor, total: subtotal > 0 ? subtotal * factor : subtotal }
}

const averageTotal = {
  out: weigh(AVERAGE, new Set(), 'out').total,
  in: weigh(AVERAGE, new Set(), 'in').total,
  mutual: weigh(AVERAGE, new Set(), 'mutual').total,
}

/** An average post scores 5. Twice the average value scores 8.4, half scores 1.6. */
const STEEPNESS = 2.4
/** The ceiling for strangers when X would not recommend the post to them at all. */
const HIDDEN_CEILING = 1.5

export function toGrade(total: number, audience: Audience): number {
  if (total <= 0) return 0
  const r = (total / averageTotal[audience]) ** STEEPNESS
  return (10 * r) / (1 + r)
}

/** The value a post needs for a given grade: the inverse of toGrade. */
export const toTotal = (grade: number, audience: Audience) =>
  averageTotal[audience] * (grade / (10 - grade)) ** (1 / STEEPNESS)

export interface Result {
  /** 0 to 10, one decimal. */
  grade: number
  /** Same grade before rounding, for comparing versions. */
  exact: number
  hidden: boolean
  signals: Signal[]
  lines: Line[]
  subtotal: number
  factor: number
  total: number
  average: number
  features: Features
}

export function scoreFeatures(features: Features, audience: Audience): Result {
  const signals = detect(features)
  const zeroed = new Set(PARAMS.excludeBaitHeads ? signals.flatMap((s) => s.zero ?? []) : [])
  const { lines, subtotal, factor, total } = weigh(predict(features, signals), zeroed, audience)
  const hidden = audience === 'out' && signals.some((s) => s.hides)
  const blank = features.length === 0 && features.media.length === 0
  const raw = blank ? 0 : toGrade(total, audience)
  const exact = hidden ? Math.min(raw, HIDDEN_CEILING) : raw
  return {
    grade: Math.round(exact * 10) / 10,
    exact,
    hidden,
    signals,
    lines,
    subtotal,
    factor,
    total,
    average: averageTotal[audience],
    features,
  }
}

export const score = (post: Post, audience: Audience = 'out') => scoreFeatures(readPost(post), audience)

export const isNegative = (head: Head) => NEGATIVE.includes(head)
