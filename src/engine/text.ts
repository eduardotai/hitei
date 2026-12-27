// Weighted length and link detection, ported line by line from X:
// home-mixer/models/content_features.rs (Apache-2.0, see LICENSES/). Everything else in this folder that
// reads text starts from these numbers.

const URL_WEIGHT = 23
const SINGLE_WEIGHT_RANGES = [
  [0, 4351],
  [8192, 8205],
  [8208, 8223],
  [8242, 8247],
] as const

const isUrl = (token: string) => token.startsWith('https://') || token.startsWith('http://')

function charWeight(cp: number): number {
  if (cp <= 4351) return 1
  if (cp === 0xfe0e || cp === 0xfe0f) return 0
  if (cp >= 0x1f3fb && cp <= 0x1f3ff) return 0
  if (cp >= 0xe0020 && cp <= 0xe007f) return 0
  return SINGLE_WEIGHT_RANGES.some(([lo, hi]) => cp >= lo && cp <= hi) ? 1 : 2
}

const weigh = (s: string) => [...s].reduce((sum, ch) => sum + charWeight(ch.codePointAt(0)!), 0)

export function weightedLength(text: string): number {
  return text
    .split(/(\s+)/)
    .reduce((sum, token) => sum + (isUrl(token) ? URL_WEIGHT : weigh(token)), 0)
}

// X counts links after t.co has rewritten them, so a bare "site.com" is a link
// too by the time the ranker sees it. The short list of endings keeps "e.g." and
// "v2.0" out.
const LINK =
  /\bhttps?:\/\/[^\s]+|(?<![\w@./-])(?:[a-z0-9-]+\.)+(?:com|org|net|io|dev|app|ai|co|br|me|gg|tv|xyz|site|blog|shop|store|link|news|info)(?:\/[^\s]*)?(?![\w@-])/gi

export const findLinks = (text: string) => [...text.matchAll(LINK)].map((m) => m[0].replace(/[.,;:!?)\]]+$/, ''))

/**
 * Lowercases and drops accents without moving any character, so a match in the
 * folded text points at the same position in the original.
 */
export const fold = (text: string) =>
  text
    .replace(/[\u00c0-\u024f]/g, (ch) => ch.normalize('NFD')[0]!)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .toLowerCase()

export type PostLang = 'pt' | 'en'

const STOPWORDS: Record<PostLang, RegExp> = {
  pt: /\b(que|nao|uma?|voce|vc|para|pra|com|isso|esse|essa|mais|meu|minha|seu|sua|foi|sao|eu|os|da|dos|das|na|em|por|se|ao|ou|ja|tem|ate|como|quem|e|o)\b/g,
  en: /\b(the|and|you|your|is|are|was|to|of|in|it|for|on|with|that|this|my|i|we|not|have|be|at|from|what|how|if|but|just|most|an|do|does|can|will|they|all|so|by|per|our|get)\b/g,
}

export function detectLang(text: string, fallback: PostLang): PostLang {
  const folded = fold(text)
  const pt = folded.match(STOPWORDS.pt)?.length ?? 0
  const en = folded.match(STOPWORDS.en)?.length ?? 0
  return pt === en ? fallback : pt > en ? 'pt' : 'en'
}
