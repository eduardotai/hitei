import { describe, expect, test } from 'vitest'
import type { Media } from './features'
import { PARAMS, WEIGHTS, score, toGrade, toTotal, type Audience } from './score'
import { applyAll, suggest } from './suggest'
import { findLinks, weightedLength } from './text'

const post = (text: string, media: Media[] = []) => ({ text, media })
const grade = (text: string, media?: Media[]) => score(post(text, media)).exact
const ids = (text: string) => score(post(text)).signals.map((s) => s.id)
const fixes = (text: string, audience: Audience = 'out') => suggest(post(text), score(post(text), audience), audience, 'pt')
const fix = (text: string, id: string) => fixes(text).find((s) => s.id === id)
const line = (text: string, head: string, audience: Audience = 'out') => score(post(text), audience).lines.find((l) => l.head === head)!

describe('weighted length matches the cases in X\'s content_features.rs', () => {
  test.each([
    ['', 0],
    ['hello world', 11],
    ['日本語', 6],
    ['see https://t.co/abc123 now', 3 + 1 + 23 + 1 + 3],
    ['ok 👍🏽', 2 + 1 + 2],
    ['日本\u3000語', 4 + 2 + 2],
  ])('%s', (text, expected) => expect(weightedLength(text)).toBe(expected))
})

describe('links', () => {
  test('finds bare domains, ignores versions, decimals and emails', () => {
    expect(findLinks('veja meuapp.com.br/planos e https://x.dev/a.')).toEqual(['meuapp.com.br/planos', 'https://x.dev/a'])
    expect(findLinks('v2.0 rodou em 3.5s, e.g. aqui. oi@site.com')).toEqual([])
  })
})

describe('the sum is the one X publishes', () => {
  test('total is every chance times its weight, discounted for strangers', () => {
    const r = score(post('Passei 30 dias medindo o checkout. Alguém mediu algo diferente?'))
    const sum = r.lines.reduce((acc, l) => acc + l.chance * l.weight, 0)
    expect(r.subtotal).toBeCloseTo(sum, 10)
    expect(r.total).toBeCloseTo(sum * PARAMS.outOfNetworkFactor, 10)
  })

  test('mutuals add the published boost to the reply weight, nobody else does', () => {
    const text = 'O que você teria feito no meu lugar?'
    expect(line(text, 'reply', 'mutual').weight).toBe(WEIGHTS.reply + PARAMS.mutualReplyBoost)
    expect(line(text, 'reply', 'in').weight).toBe(WEIGHTS.reply)
  })

  test('grade is monotonic, 5 at the average, and toTotal inverts it', () => {
    for (const audience of ['out', 'in', 'mutual'] as const) {
      expect(toGrade(toTotal(5, audience), audience)).toBeCloseTo(5)
      expect(toGrade(toTotal(8.2, audience), audience)).toBeCloseTo(8.2)
    }
    expect(toGrade(-1, 'out')).toBe(0)
  })
})

describe('bait', () => {
  test('asking for replies zeroes replies and clicks, as the PROMOTES_REPLIES label does', () => {
    const text = 'Separei os 12 melhores prompts num guia. Comenta GUIA que eu te mando.'
    expect(line(text, 'reply')).toMatchObject({ value: 0, zeroed: true })
    expect(line(text, 'click').zeroed).toBe(true)
    expect(line(text, 'shareViaCopyLink').zeroed).toBe(false)
  })

  test('asking for shares zeroes shares and hides the post from strangers only', () => {
    const text = 'RT se você também acha que reunião devia ser email'
    expect(line(text, 'shareViaCopyLink').zeroed).toBe(true)
    expect(score(post(text), 'out').hidden).toBe(true)
    expect(score(post(text), 'in').hidden).toBe(false)
  })

  test.each([
    ['Comenta "quero" aqui embaixo', 'baitReplies'],
    ['Comment GUIDE and I will send it', 'baitReplies'],
    ['Marca um amigo que precisa ver isso', 'baitReplies'],
    ['Drop your startup below', 'baitReplies'],
    ['Compartilha com quem precisa', 'baitShares'],
    ['♻️ Repost to help someone', 'baitShares'],
    ['Você não vai acreditar no que vem depois', 'baitClicks'],
    ['Clique aqui para ver', 'baitClicks'],
    ['sdv galera', 'trading'],
    ['SORTEIO! Curta, comente e me segue pra ganhar', 'farming'],
  ])('%s -> %s', (text, id) => expect(ids(text)).toContain(id))

  test.each([
    'Li todos os comentários do post de ontem e mudei de ideia.',
    'I share an office with two designers and it changed how I work.',
    'O cliente comentou que a página ficou lenta depois do deploy.',
    'Respondi 200 emails hoje. O que mais aparece é dúvida de preço.',
    'My manager left a comment on the pull request.',
    'Quem aqui já migrou de React para outra coisa?',
  ])('leaves honest writing alone: %s', (text) => {
    expect(ids(text).filter((id) => id.startsWith('bait') || id === 'trading' || id === 'farming')).toEqual([])
  })
})

describe('better posts score higher', () => {
  const strong =
    'Passei 30 dias medindo por que nosso checkout perdia vendas.\n\n1. 41% saíam no frete\n2. 22% no cadastro\n3. 9% no cupom\n\nTiramos o cadastro e a conversão subiu 18%. Alguém mediu algo diferente?'
  const plain = 'Acabei de almoçar e agora vou voltar ao trabalho, bora terminar essa semana.'
  const ad = 'Compre agora com 50% de desconto! Vagas limitadas! Link na bio 🔥🔥🔥🔥🔥 https://loja.com'

  test('strong > plain > ad > insult', () => {
    expect(grade(strong)).toBeGreaterThan(7)
    expect(grade(plain)).toBeGreaterThan(3.5)
    expect(grade(plain)).toBeLessThan(5.5)
    expect(grade(ad)).toBeLessThan(2.5)
    expect(grade('Você é um idiota')).toBeLessThan(1)
  })

  test('a link costs points, a good image adds them, a blurry one adds less', () => {
    expect(grade(`${plain} https://site.com`)).toBeLessThan(grade(plain))
    const sharp = grade(plain, [{ kind: 'image', width: 1600, height: 900, contrast: 50 }])
    const blurry = grade(plain, [{ kind: 'image', width: 320, height: 240, contrast: 50 }])
    expect(sharp).toBeGreaterThan(blurry)
    expect(sharp).toBeGreaterThan(grade(plain))
  })

  test('nothing scores zero, and the same post always scores the same', () => {
    expect(grade('')).toBe(0)
    expect(score(post(strong))).toEqual(score(post(strong)))
  })
})

describe('suggestions', () => {
  const launch =
    "I'm excited to announce that we just launched Lumen, our open source code editor. It took us two years of work and we rewrote the renderer from scratch three times. Check it out at https://lumen.dev and let me know what you think! #opensource #dev #buildinpublic"

  test('the promised gain is the gain you get', () => {
    for (const s of fixes(launch)) {
      if (s.text === undefined) continue
      expect(score(post(s.text)).grade - score(post(launch)).grade).toBeCloseTo(s.gain, 5)
    }
  })

  test('applying everything leaves clean text and a higher grade', () => {
    const text = applyAll(post(launch), 'out', 'en')
    expect(text).toMatch(/^We just launched Lumen/)
    expect(text).toContain('Lumen')
    expect(text).not.toMatch(/https|#|excited/)
    expect(text).not.toMatch(/[.!?]\p{L}/u) // sentences never end up glued
    expect(grade(text)).toBeGreaterThan(grade(launch) + 2)
  })

  test('moving a link hands it back as the first reply', () => {
    expect(fix('Lancei meu app hoje: https://meuapp.com', 'moveLink')).toMatchObject({ text: 'Lancei meu app hoje', reply: 'https://meuapp.com' })
  })

  test('bait goes as a whole sentence and the rest stays', () => {
    const text = 'Testei 40 prompts em 3 meses e separei os 12 melhores.\n\nComenta GUIA que eu te mando.\n\nO melhor deles cabe em uma linha.'
    expect(fix(text, 'dropBait')?.text).toBe('Testei 40 prompts em 3 meses e separei os 12 melhores.\n\nO melhor deles cabe em uma linha.')
  })

  test('a post that is only bait gets advice instead of an empty rewrite', () => {
    const only = fixes('Comenta EU QUERO que eu te mando')
    expect(only.map((s) => s.id)).toEqual(['dropBait'])
    expect(only[0]!.text).toBeUndefined()
  })

  test('questions follow the language and the subject of the post', () => {
    expect(fix('Lancei hoje o Lumen, nosso editor de código, depois de dois anos', 'askQuestion')?.added).toContain('Lumen')
    expect(fix('Hot take: most startups do not need Kubernetes at all', 'askQuestion')?.added).toMatch(/^What/)
  })

  test('a closing question goes above trailing tags', () => {
    expect(fix('Escrevi sobre foco no trabalho remoto essa semana #foco', 'askQuestion')?.text).toMatch(/\?\n\n#foco$/)
  })
})
