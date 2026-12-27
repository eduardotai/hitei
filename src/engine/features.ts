import { findLinks, fold, weightedLength } from './text'

export interface Media {
  kind: 'image' | 'gif' | 'video'
  width: number
  height: number
  /** Video and gif only. */
  seconds?: number
  /** Standard deviation of brightness, 0 to 127. Images only. */
  contrast?: number
}

export interface Post {
  text: string
  media: Media[]
}

export type Span = [start: number, end: number]

export type Intent = 'launch' | 'howto' | 'data' | 'story' | 'opinion' | 'promo' | 'news' | 'question' | 'general'

/** Requests for engagement, grouped by the X policy each one falls under. */
export interface Bait {
  replies: Span[]
  shares: Span[]
  clicks: Span[]
  trading: Span[]
  farming: Span[]
}

export interface Features {
  /** Characters the way X counts them: a link is 23, most emoji are 2. */
  length: number
  /** The same count without links and hashtags, which nobody reads. */
  readable: number
  words: number
  newlines: number
  links: number
  hashtags: number
  mentions: number
  emojis: number
  shouting: boolean
  exclamations: number
  /** Longest stretch without a line break. */
  longestBlock: number
  firstLineLength: number
  weakOpener: Span | null
  hook: boolean
  question: 'specific' | 'generic' | null
  numbers: boolean
  list: boolean
  firsthand: boolean
  contrast: boolean
  promo: number
  slop: number
  hostile: boolean
  insult: Span | null
  explicit: Span | null
  bait: Bait
  intent: Intent
  media: Media[]
}

const spans = (text: string, patterns: RegExp[]): Span[] =>
  patterns.flatMap((re) => [...text.matchAll(re)].map((m): Span => [m.index, m.index + m[0].length]))

const first = (text: string, re: RegExp): Span | null => {
  const m = re.exec(text)
  return m ? [m.index, m.index + m[0].length] : null
}

const count = (text: string, re: RegExp) => text.match(re)?.length ?? 0

// Every pattern below runs on folded text: lowercase, no accents.

const BAIT_REPLIES = [
  /\bcoment(?:a|e|em|ar)\b[^.!?\n]{0,40}\b(?:aqui|ai|abaixo|embaixo|que (?:eu )?(?:te )?(?:mando|envio|passo))\b/g,
  /\bcoment(?:a|e|em) ?:? ?"[^"\n]{1,40}"/g,
  /\brespond(?:e|a|am)\b[^.!?\n]{0,30}\b(?:aqui|ai|abaixo|embaixo|com (?:um|uma|o seu|a sua|"))/g,
  /\b(?:deix[ae]|larg[ae]|mand[ae]|solt[ae])\b[^.!?\n]{0,40}\b(?:nos? comentarios?|nos? coments?|aqui embaixo|ai embaixo)\b/g,
  /\bmar(?:ca|que|quem)\b (?:um|uma|aquel[ae]|seus?|teus?|alguem|quem|os amigos)\b[^.!?\n]{0,30}/g,
  /\bcomment\b[^.!?\n]{0,40}\b(?:below|down)\b/g,
  /\bcomment ?:? ?"[^"\n]{1,40}"/g,
  /\b(?:reply|respond)\b[^.!?\n]{0,25}\b(?:with|below|and i'?ll|to get)\b/g,
  /\b(?:drop|leave)\b[^.!?\n]{0,30}\b(?:below|in the (?:comments|replies))\b/g,
  /\btag (?:a|your|someone|the) \w+/g,
]
// 'Comenta EU QUERO': the shouting is the tell, so this one reads the original.
const BAIT_KEYWORD = /\b(?:[Cc]oment[ae]|COMENT[AE]|[Cc]omment|COMMENT|[Rr]eply|[Dd]igita)\s+[A-ZÀ-Ý]{2,}(?:\s+[A-ZÀ-Ý]{2,})*/g

const BAIT_SHARES = [
  /\bcompartilh(?:a|e|em)\b[^.!?\n]{0,30}/g,
  /\b(?:rt|retweet|repost[ea]?|retuit[ea]|re-?post)\b (?:se|pra|para|if|to|this|and|e)\b[^.!?\n]{0,30}/g,
  /\bmand[ae] (?:esse|este|isso|isto)?[^.!?\n]{0,12}\b(?:pra|para) (?:um|uma|aquel[ae]|quem|alguem|seus?|teus?)\b[^.!?\n]{0,30}/g,
  /(?<=^|[.!?\n]\s*|please |pls )(?:share|send) this\b[^.!?\n]{0,30}/g,
  /\u267b\ufe0f?[^\n]{0,60}/g,
]

const BAIT_CLICKS = [
  /\b(?:clique|clica|clicar|clic) (?:aqui|no link|no primeiro|nesse|neste|abaixo)\b/g,
  /\bvo?ce? nao vai acreditar\b[^.!?\n]{0,40}/g,
  /\bvo?ce? vai se surpreender\b/g,
  /\b(?:le|leia|veja|assista|fica|fique) ate o (?:final|fim)\b/g,
  /\b(?:abr[ae]|clica) (?:a thread|o fio|o post)\b/g,
  /\bo que aconteceu (?:depois|a seguir|em seguida)\b/g,
  /\bclick (?:here|the link|below|to)\b/g,
  /\byou won'?t believe\b[^.!?\n]{0,40}/g,
  /\b(?:read|watch|wait)\b (?:until|till|to|for) the end\b/g,
  /\bopen (?:the|this) thread\b/g,
  /\bwhat happened next\b/g,
]

const TRADING = [
  /\bsdv\b/g,
  /\bf4f\b/g,
  /\bfollow ?(?:for|4) ?follow\b/g,
  /\b(?:sigo|seguindo|segue|seguir) de volta\b/g,
  /\bsegue que (?:eu )?sigo\b/g,
  /\btroco (?:likes?|follows?|curtidas?|seguidores)\b/g,
  /\bfollow(?:ing)? back\b/g,
]

const ASKS = [
  /\b(?:curt[ae]|curtam|da (?:um )?like|deix[ae] (?:o|seu|um) like|like (?:this|if)|smash (?:the )?like)\b/g,
  /\b(?:me sig[ao]|me segue|siga? (?:a gente|o perfil|a pagina|para mais|pra mais)|siga-me|follow (?:me|for more|us))\b/g,
  /\b(?:rt|retweet|repost[ea]?|retuit[ea]|compartilh(?:a|e|em))\b/g,
  /\b(?:coment[ae]|comentem|comment)\b/g,
]
const GIVEAWAY = /\b(?:sorteio|sorteando|giveaway|to win|pra ganhar|para ganhar|concorrer)\b/

const WEAK_OPENER =
  /^\s*(?:(?:gente|pessoal|galera|oi|ola|bom dia|boa tarde|boa noite|fala galera|hey guys|hey everyone|hi everyone|hello everyone|hi all|gm|good morning)\b[,!.:\s]*|passando (?:aqui )?(?:so )?(?:pra|para) (?:avisar|dizer|lembrar|contar|falar) (?:que )?|(?:eu )?so queria (?:dizer|avisar|contar|falar) (?:que )?|(?:eu )?(?:estou|to) muito feliz em anunciar (?:que )?|just wanted to (?:say|share|let you know) (?:that )?|(?:i'?m|we'?re) (?:so |very |super )?(?:excited|happy|thrilled|proud|humbled) to (?:announce|share) (?:that )?)/

const GENERIC_QUESTION =
  /(?:^|[.!?\n]\s*)(?:e (?:voce|vc|ai)|o que (?:voces |vcs |voce |vc )?(?:acham?|acha|pensam?)(?: disso)?|concordam?|quem mais|alguem mais|faz sentido|certo|ne|thoughts|agree|right|what do you think|who else|anyone else|makes sense|you)\s*\?\s*$/

const SLOP = [
  /\bno mundo (?:de hoje|atual|digital)\b/,
  /\bem um mundo (?:onde|em que)\b/,
  /\bvamos mergulhar\b/,
  /\bdivisor de aguas\b/,
  /\bvirada de chave\b/,
  /\bmud(?:a|ou|ando) o jogo\b/,
  /\bdesbloque(?:ie|ar|ando) (?:o|seu|todo)\b/,
  /\bpotencializ\w+/,
  /\balavan(?:car|que|cando)\b/,
  /\bnao (?:e|se trata) (?:so|apenas)\b[^.\n]{0,60}\be (?:sobre )?/,
  /\bin today'?s (?:fast-paced|digital|modern)\b/,
  /\blet'?s dive in\b/,
  /\bgame.?changer\b/,
  /\b(?:unlock|unleash|supercharge|elevate) (?:your|the)\b/,
  /\bdelve\b/,
  /\b(?:isn'?t|not) just\b[^.\n]{0,60}\bit'?s\b/,
  /\bhere'?s the (?:thing|kicker)\b/,
  /\bbuckle up\b/,
]

// A sales call is enough on its own; the vocabulary of selling needs company,
// because "we removed the coupon field" is a story, not an ad.
const PROMO_CALL =
  /\b(?:compre|vagas limitadas|ultimas vagas|garanta|aproveite|link na bio|inscreva-se|assine|matriculas? abertas?|imperdivel|buy now|limited (?:time|spots)|sign up|subscribe|link in bio|special offer|don'?t miss|pre-?order)\b/g
const PROMO_WORD = /\b(?:cupom|descontos?|promocao|oferta|frete gratis|discount|coupon|on sale)\b/g

const HOSTILE =
  /\b(?:odeio|nojo|nojento|vergonha|lixo|ridicul[oa]s?|patetic[oa]s?|canalhas?|hate|disgusting|shame|garbage|pathetic|ridiculous|idiotas?|idiots?|imbecil|imbecis|otari[oa]s?|moron|stupid|burr[oa]s?)\b/

const INSULT =
  /(?:\b(?:voce|vc|voces|seus?|suas?|tu|you|your|you're)\b|@\w+)[^.!?\n]{0,18}\b(?:idiotas?|imbecil|imbecis|burr[oa]s?|otari[oa]s?|lixo|verme|escoria|canalhas?|morons?|idiots?|scum|dumbass|losers?|trash|stupid)\b/

const EXPLICIT = /\b(?:onlyfans|nudes?|porn\w*|xxx|putaria|sex tape)\b/

const FIRSTHAND =
  /\b(?:fiz|criei|lancei|construi|perdi|ganhei|aprendi|testei|passei|larguei|vendi|quebrei|errei|descobri|comecei|medi|gastei|demiti|escrevi|tentei|parei|publiquei|i (?:just )?(?:built|made|lost|learned|tested|quit|sold|failed|found|started|spent|measured|shipped|wrote|fired|launched|tried|stopped|open.?sourced))\b/

const CONTRAST =
  /\b(?:na verdade|ninguem (?:fala|te conta|percebeu)|opiniao impopular|discordo|ao contrario|mito|pare de|parem de|nao precisa de?|superestimad[oa]|actually|unpopular opinion|hot take|nobody (?:talks|tells)|contrary|myth|stop \w+ing|overrated|underrated|you don'?t need)\b/

const INTENTS: [Intent, RegExp][] = [
  ['launch', /\b(?:lancei|lancamos|lancando|lancamento|acabei de (?:lancar|publicar)|no ar|open.?source|codigo aberto|launch(?:ed|ing)?|shipped|introducing|just released|now live|v\d+\.\d+)\b/g],
  ['howto', /\b(?:como (?:fazer|criar|usar|eu|configurar|resolver)|passo a passo|tutorial|guia|dicas?|checklist|how (?:to|i)|step.by.step|guide|tips?|cheat ?sheet)\b/g],
  ['data', /(?:\d+(?:[.,]\d+)?\s?%|\b\d+x\b|r\$\s?\d|\$\s?\d|\b(?:dados|pesquisa|estudo|grafico|benchmark|study|data|survey|chart)\b)/g],
  ['promo', PROMO_CALL],
  ['news', /\b(?:urgente|acaba de|anunci(?:ou|a|ado)|segundo (?:o|a)|breaking|announced|reported|according to|confirmed)\b/g],
  ['opinion', new RegExp(`${CONTRAST.source}|\\b(?:acho que|na minha opiniao|deveria|i think|imo|should)\\b`, 'g')],
  ['story', new RegExp(`${FIRSTHAND.source}|\\b(?:ano passado|quando eu|aos \\d+ anos|years ago|last year|when i)\\b`, 'g')],
]

const HASHTAGS = /(?<![\p{L}\p{N}_&/])#[\p{L}\p{N}_]*\p{L}[\p{L}\p{N}_]*/gu
const EMOJI = /\p{Extended_Pictographic}/gu
const LIST_LINE = /^\s*(?:[-\u2022\u2013*\u2192\u2705\u25b8]|\d{1,2}[.)])\s*\S/gm

export function readPost({ text, media }: Post): Features {
  const folded = fold(text)
  const trimmed = text.trim()
  const lines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean)
  const firstLine = lines[0] ?? ''

  // The ending that counts is the last thing said, not a trailing link or tag.
  const ending = fold(trimmed).replace(/(?:\s*(?:https?:\/\/\S+|#[\p{L}\p{N}_]+))+$/u, '').trimEnd()
  const generic = GENERIC_QUESTION.test(ending)
  const asks = !generic && (/\?["')]*$/.test(ending) || /\?/.test(firstLine))

  const numbers = /(?<![\w/#@.])\d[\d.,]*(?:%|x|k|h|ms|s)?(?!\w)/i.test(text.replace(/https?:\/\/\S+/g, ''))
  const firsthand = FIRSTHAND.test(folded)
  const contrast = CONTRAST.test(folded)
  const letters = trimmed.replace(/[^\p{L}]/gu, '')
  const upper = letters.replace(/[^\p{Lu}]/gu, '').length

  const askKinds = ASKS.map((re) => spans(folded, [re])).filter((found) => found.length > 0)
  const farmed = askKinds.length >= 3 || (askKinds.length >= 2 && GIVEAWAY.test(folded))

  const scores = INTENTS.map(([intent, re]) => [intent, count(folded, re)] as const)
  const best = scores.reduce((a, b) => (b[1] > a[1] ? b : a))

  return {
    length: weightedLength(trimmed),
    readable: weightedLength(findLinks(trimmed).reduce((s, link) => s.replace(link, ''), trimmed).replace(HASHTAGS, '').trim()),
    words: trimmed ? trimmed.split(/\s+/).length : 0,
    newlines: count(trimmed, /\n/g),
    links: findLinks(text).length,
    hashtags: count(text, HASHTAGS),
    mentions: count(text, /(?<![\w./])@\w{1,15}\b/g),
    emojis: count(text, EMOJI),
    shouting: letters.length >= 20 && upper / letters.length > 0.45,
    exclamations: count(text, /!/g),
    longestBlock: Math.max(0, ...lines.map(weightedLength)),
    firstLineLength: weightedLength(firstLine),
    weakOpener: first(folded, WEAK_OPENER),
    hook: firstLine.length > 0 && weightedLength(firstLine) <= 100 && (/\d/.test(firstLine) || firsthand || contrast || firstLine.includes('?')),
    question: generic ? 'generic' : asks ? 'specific' : null,
    numbers,
    list: count(text, LIST_LINE) >= 3,
    firsthand,
    contrast,
    promo: Math.floor((count(folded, PROMO_CALL) * 2 + count(folded, PROMO_WORD)) / 2),
    slop: SLOP.filter((re) => re.test(folded)).length,
    hostile: HOSTILE.test(folded),
    insult: first(folded, INSULT),
    explicit: first(folded, EXPLICIT),
    bait: {
      replies: [...spans(folded, BAIT_REPLIES), ...spans(text, [BAIT_KEYWORD])],
      shares: spans(folded, BAIT_SHARES),
      clicks: spans(folded, BAIT_CLICKS),
      trading: spans(folded, TRADING),
      farming: farmed ? askKinds.flat() : [],
    },
    intent: best[1] > 0 ? best[0] : asks || generic ? 'question' : 'general',
    media,
  }
}
