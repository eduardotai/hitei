import { readPost, type Features, type Intent, type Media, type Post, type Span } from './features'
import { scoreFeatures, type Audience, type Basis, type Result, type SignalId } from './score'
import { detectLang, findLinks, fold, weightedLength, type PostLang } from './text'

export type FixId =
  | 'dropBait' | 'moveLink' | 'dropHashtags' | 'breakLines' | 'cutOpener' | 'askQuestion' | 'calmCaps'
  | 'fewerEmojis' | 'fewerExclamations'
  | 'removeInsult' | 'rewriteSlop' | 'softenPitch' | 'addNumber' | 'addImage' | 'sharperImage' | 'sayMore' | 'openStronger'

export interface Suggestion {
  id: FixId
  basis: Basis
  /** Points on the 0-10 scale, from scoring the changed post for real. */
  gain: number
  /** The rewritten post, when the change is mechanical. Otherwise it is advice. */
  text?: string
  /** What to paste as the first reply, when the fix takes a link out. */
  reply?: string
  /** The sentence the fix would add. */
  added?: string
}

const tidy = (text: string) =>
  text
    .replace(/[ \t]+([,.!?;:])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

const capitalize = (text: string) => text.replace(/^\s*\p{Ll}/u, (ch) => ch.toUpperCase())

/**
 * Sentence boundaries, line breaks included with the sentence they follow. A dot
 * only ends a sentence before a space, so 3.5 and site.com survive.
 */
function sentences(text: string): Span[] {
  const out: Span[] = []
  let start = 0
  for (const m of text.matchAll(/[.!?]+["')\]]*(?=\s|$)(?:[ \t]*\n+)?|\n+/g)) {
    const end = m.index + m[0].length
    if (text.slice(start, end).trim()) out.push([start, end])
    start = end
  }
  if (text.slice(start).trim()) out.push([start, text.length])
  return out
}

const breakAfter = (sentence: string) => /\n*$/.exec(sentence)![0]

/** Removes the whole sentence around each span: half a request still reads as one. */
function dropSentences(text: string, targets: Span[]): string {
  return tidy(
    sentences(text)
      .map(([start, end]) => {
        const sentence = text.slice(start, end)
        return targets.some(([a, b]) => a < end && b > start) ? breakAfter(sentence) : sentence
      })
      .join(''),
  )
}

function breakLines(text: string): string {
  return tidy(
    text
      .split('\n')
      .map((line) => {
        if (weightedLength(line) <= 150) return line
        const parts = sentences(line).map(([start, end]) => line.slice(start, end).trim())
        // The opening sentence stands alone so there is a first line to stop on.
        const blocks = parts.slice(0, 2)
        for (const part of parts.slice(2)) {
          const joined = `${blocks.at(-1)} ${part}`
          if (weightedLength(joined) <= 150) blocks[blocks.length - 1] = joined
          else blocks.push(part)
        }
        return blocks.join('\n\n')
      })
      .join('\n'),
  )
}

const calmCaps = (text: string) =>
  text.replace(/[^.!?\n]+/g, (sentence) => {
    const letters = sentence.replace(/[^\p{L}]/gu, '')
    const upper = letters.replace(/[^\p{Lu}]/gu, '')
    return letters.length > 6 && upper.length / letters.length > 0.5 ? capitalize(sentence.toLowerCase()) : sentence
  })

const EMOJI = /\p{Extended_Pictographic}(?:\u200d\p{Extended_Pictographic}|[\ufe0f\u{1f3fb}-\u{1f3ff}])*/gu

function keepFirst(text: string, re: RegExp, n: number): string {
  let seen = 0
  return tidy(text.replace(re, (match) => (++seen <= n ? match : '')))
}

const HASHTAG = /(?<![\p{L}\p{N}_&/])#([\p{L}\p{N}_]*\p{L}[\p{L}\p{N}_]*)/gu

/** A row of tags closing a line disappears; a tag used as a word keeps the word. */
function dropHashtags(text: string): string {
  const tag = '#[\\p{L}\\p{N}_]+'
  const row = new RegExp(`(?:(?<=[.!?:)]|^)[ \\t]*${tag}|(?:[ \\t]*${tag}){2,})[ \\t]*$`, 'gmu')
  return tidy(text.replace(row, '').replace(HASHTAG, '$1'))
}

const LINK_CUE =
  /\b(?:check|see|here|visit|try|read|download|more|link|confira|confere|veja|ve|acess[ae]|visite|test[ae]|baixe|leia|saiba|aqui|conheca)\b/

/** Takes the link out along with whatever only existed to introduce it. */
function moveLink(text: string, links: string[]): string {
  const out = sentences(text).map(([start, end]) => {
    const sentence = text.slice(start, end)
    const found = links.filter((link) => sentence.includes(link))
    if (!found.length) return sentence
    const words = sentence.trim().split(/\s+/).length
    if (words <= 16 && LINK_CUE.test(fold(sentence))) return breakAfter(sentence)
    return found.reduce((s, link) => {
      const at = s.indexOf(link)
      const before = s.slice(0, at).replace(/(?:\s+(?:at|on|via|by|em|no|na|por))?[\s:\u2192>\u{1f447}\ufe0f-]*$/u, '')
      return `${before} ${s.slice(at + link.length).trimStart()}`
    }, sentence)
  })
  return tidy(out.join(''))
}

/** The thing the post is about, if it has a name: a hashtag or a capitalized word mid-sentence. */
function subject(text: string): string | null {
  const names = [...text.matchAll(/(?<=[\p{Ll}\d,;:]\s)(?!I\b|I')(\p{Lu}[\p{L}\d]{2,}(?:\s\p{Lu}[\p{L}\d]+)?)/gu)].map((m) => m[1]!)
  const tally = new Map<string, number>()
  for (const name of names) tally.set(name, (tally.get(name) ?? 0) + 1)
  return [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

const QUESTIONS: Record<PostLang, Record<Intent, (name: string | null, list: boolean) => string>> = {
  pt: {
    launch: (name) => (name ? `O que falta no ${name} pra você usar toda semana?` : 'O que falta pra você usar toda semana?'),
    howto: (_, list) => (list ? 'Qual desses passos costuma dar errado aí?' : 'Em que parte você costuma travar?'),
    data: () => 'Qual desses números não bate com o que você vê?',
    story: () => 'O que você teria feito diferente no meu lugar?',
    opinion: () => 'Qual é o melhor argumento contra isso?',
    promo: () => 'Que dúvida te impede de testar?',
    news: (name) => (name ? `Quem perde mais com essa decisão, ${name} ou os usuários?` : 'Quem sai perdendo com isso?'),
    question: () => 'O que você já tentou?',
    general: () => 'Como isso funciona aí com você?',
  },
  en: {
    launch: (name) => (name ? `What would ${name} need for you to use it every week?` : 'What would it need for you to use it every week?'),
    howto: (_, list) => (list ? 'Which of these steps usually breaks for you?' : 'Where do you usually get stuck?'),
    data: () => "Which of these numbers doesn't match what you see?",
    story: () => 'What would you have done in my place?',
    opinion: () => "What's the best argument against this?",
    promo: () => "What's stopping you from trying it?",
    news: (name) => (name ? `Who loses more here, ${name} or its users?` : 'Who loses the most here?'),
    question: () => 'What have you already tried?',
    general: () => 'How does this work where you are?',
  },
}

const GOOD_IMAGE: Media = { kind: 'image', width: 1600, height: 900, contrast: 50 }

/** Hard limit without Premium. A fix that pushes a post past it is not a fix. */
const LIMIT = 280
const size = (n: number) => ({ length: n, readable: n })
/** Below this there is no post to improve yet, only one to write. */
const MIN_WORDS = 5

export function suggest(post: Post, result: Result, audience: Audience, uiLang: PostLang): Suggestion[] {
  const f = result.features
  const has = (id: SignalId) => result.signals.find((s) => s.id === id)
  const out: Suggestion[] = []

  const consider = (id: FixId, basis: Basis, next: { text?: string; assume?: Partial<Features>; media?: Media[] }, extra: Partial<Suggestion> = {}) => {
    if (next.text !== undefined && (next.text === post.text || next.text.trim() === '')) return
    const media = next.media ?? post.media
    const features = { ...readPost({ text: next.text ?? post.text, media }), ...next.assume }
    // Taken from the two grades on screen, so the sum always checks out for the reader.
    const gain = Math.round((scoreFeatures(features, audience).grade - result.grade) * 10) / 10
    if (gain >= 0.1) out.push({ id, basis, gain, text: next.text, ...extra })
  }

  if (f.length === 0) {
    if (post.media.length) consider('sayMore', 'estimate', { assume: { ...size(120), words: 20 } })
    return out
  }

  // Problems that make every other fix pointless are reported alone.
  if (f.insult) {
    consider('removeInsult', 'code', { assume: { insult: null, hostile: false } })
    return out
  }
  const baits = Object.values(f.bait).flat()
  if (baits.length) {
    const rest = capitalize(dropSentences(post.text, baits))
    if (rest.split(/\s+/).length < MIN_WORDS) {
      const clean = { replies: [], shares: [], clicks: [], trading: [], farming: [] }
      consider('dropBait', 'code', { assume: { bait: clean, ...size(120) } })
      return out
    }
    consider('dropBait', 'code', { text: rest })
  }
  if (f.words < MIN_WORDS && !f.links) {
    consider('sayMore', 'estimate', { assume: { ...size(130), weakOpener: null } })
    if (post.media.length === 0) consider('addImage', 'estimate', { media: [GOOD_IMAGE] })
    return out
  }

  if (f.links) {
    const links = findLinks(post.text)
    const text = moveLink(post.text, links)
    const whole = text.split(/\s+/).length >= MIN_WORDS || text.length >= 15
    consider('moveLink', 'study', whole ? { text } : { assume: { links: 0, ...size(120) } }, { reply: links.join('\n') })
  }
  if (f.hashtags >= 2) consider('dropHashtags', f.hashtags >= 5 ? 'code' : 'estimate', { text: dropHashtags(post.text) })
  if (f.longestBlock > 150) consider('breakLines', 'estimate', { text: breakLines(post.text) })
  if (f.weakOpener) consider('cutOpener', 'estimate', { text: capitalize(post.text.slice(f.weakOpener[1])) })
  if (has('shouting')) consider('calmCaps', 'estimate', { text: calmCaps(post.text) })
  if (has('emojis')) consider('fewerEmojis', 'estimate', { text: keepFirst(post.text, EMOJI, 1) })
  if (has('exclamations')) consider('fewerExclamations', 'estimate', { text: tidy(post.text.replace(/!+/g, '.').replace(/\.{2,}/g, '.')) })

  if (f.question !== 'specific') {
    const lang = detectLang(post.text, uiLang)
    const added = QUESTIONS[lang][f.intent](subject(post.text), f.list)
    // The question goes above closing links and tags, so it is still the last thing read.
    const tail = /(?:\s*(?:https?:\/\/\S+|#[\p{L}\p{N}_]+))+\s*$/u.exec(post.text)
    const body = post.text.slice(0, tail?.index).replace(/[\s:\u2192>\u{1f447}\ufe0f]+$/u, '')
    const base = f.question === 'generic' ? tidy(body.replace(/[^.!?\n]*\?\s*$/, '')) : body
    const text = [base, added, tail?.[0].trim()].filter(Boolean).join('\n\n')
    const fits = f.length > LIMIT || weightedLength(text) <= LIMIT
    consider('askQuestion', 'estimate', fits ? { text } : { assume: { question: 'specific' } }, { added })
  }

  if (f.slop) consider('rewriteSlop', 'estimate', { assume: { slop: 0 } })
  if (f.promo) consider('softenPitch', 'estimate', { assume: { promo: 0 } })
  if (!f.numbers) consider('addNumber', 'estimate', { assume: { numbers: true } })
  if (!f.hook && !f.weakOpener) consider('openStronger', 'estimate', { assume: { hook: true, firstLineLength: Math.min(f.firstLineLength, 90) } })
  if (has('tooShort')) consider('sayMore', 'estimate', { assume: size(130) })
  if (post.media.length === 0) consider('addImage', 'estimate', { media: [GOOD_IMAGE] })
  if (has('lowRes') || has('extremeCrop') || has('flatImage')) {
    consider('sharperImage', 'estimate', { media: post.media.map((m) => (m.kind === 'image' ? GOOD_IMAGE : m)) })
  }

  return out.sort((a, b) => b.gain - a.gain)
}

/** Every mechanical fix, one after another, re-reading the post each time. */
export function applyAll(post: Post, audience: Audience, uiLang: PostLang): string {
  let text = post.text
  for (let i = 0; i < 10; i++) {
    const current = { ...post, text }
    const best = suggest(current, scoreFeatures(readPost(current), audience), audience, uiLang).find((s) => s.text !== undefined)
    if (!best) break
    text = best.text!
  }
  return text
}


