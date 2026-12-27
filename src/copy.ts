import { HISTORY, PARAMS, WEIGHTS, type Head, type SignalId } from './engine/score'
import type { FixId } from './engine/suggest'

export type Lang = 'pt' | 'en'

const LOCALE: Record<Lang, string> = { pt: 'pt-BR', en: 'en-US' }

export const num = (lang: Lang, value: number, digits = 3) =>
  new Intl.NumberFormat(LOCALE[lang], { maximumFractionDigits: digits }).format(value).replace('-', '\u2212')
export const grade = (lang: Lang, value: number) =>
  new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)
export const day = (lang: Lang, iso: string, long = false) =>
  new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: long ? 'long' : 'short', ...(long && { year: 'numeric' }), timeZone: 'UTC' }).format(new Date(iso))

// Every weight quoted in a sentence is read from weights.json, so the daily sync
// can never leave the page saying something the ranker no longer does.
const facts = (lang: Lang) => {
  const w = (value: number, digits?: number) => num(lang, value, digits)
  const { reply, favorite, report, notInterested, shareViaCopyLink } = WEIGHTS
  return {
    copyLink: w(shareViaCopyLink),
    like: w(favorite, 1),
    reply: w(reply),
    replyVsLike: w(Math.round(reply / favorite)),
    replyMutual: w(reply + PARAMS.mutualReplyBoost),
    boost: w(PARAMS.mutualReplyBoost),
    reportVsLike: w(Math.round(-report / favorite / 10) * 10),
    notInterested: w(notInterested, 1),
    discount: w((1 - PARAMS.outOfNetworkFactor) * 100, 0),
    postVideo: w(PARAMS.postVideo),
    baitSince: day(lang, HISTORY.findLast((h) => h.key === 'excludeBaitHeads')?.date ?? '2026-12-04', true),
  }
}
const f = facts('pt')
const g = facts('en')

const pt = {
  title: ['Pese o post', 'antes de', 'postar.'],
  lead: 'Cole o texto, solte a imagem. A nota de 0 a 10 sai com os pesos que o X publicou no GitHub.',
  synced: (date: string) => `Pesos de ${date}`,
  nav: { weights: 'Os pesos', method: 'O que é estimado', code: 'Código' },
  langLabel: 'Idioma',

  bands: ['flopou', 'abaixo da média', 'acima da média', 'forte', 'hitou'],
  hiddenBand: 'some da recomendação',
  dialNote: ['máx. 10', 'd = 0,1'],
  emptyBand: 'nada no prato',
  gradeAria: (grade: string, band: string) => `Nota ${grade} de 10, ${band}`,

  composer: {
    label: 'Seu post',
    placeholder: 'Cole aqui o post que você vai publicar',
    example: 'Exemplo. Cole o seu por cima.',
    addMedia: 'Imagem ou vídeo',
    drop: 'Solte para pesar junto',
    remove: 'Remover mídia',
    clear: 'Limpar',
    undo: 'Desfazer',
    save: 'Guardar versão',
    audience: 'Quem vai ver',
    audiences: { out: 'Quem não te segue', in: 'Seguidores', mutual: 'Mútuos' },
    chars: (n: number) => `${n} de 280 caracteres`,
    badFile: 'Esse arquivo não abriu. Use JPG, PNG, WebP, GIF, MP4 ou WebM.',
  },
  versions: 'Versões guardadas',
  restore: 'Voltar para esta versão',
  dropVersion: 'Apagar versão',

  fixes: {
    title: 'O que muda a nota',
    note: 'Cada ganho vem de pesar de novo o post já corrigido.',
    none: 'Nada a corrigir. Pode postar.',
    stuck: 'Trocar palavras não resolve este. Falta um motivo para o leitor reagir.',
    empty: 'Cole um post para ver o que muda a nota.',
    apply: 'Aplicar',
    applyAll: 'Aplicar tudo',
    applied: 'Aplicado',
    best: 'Maior ganho',
    replyWith: 'Primeira resposta, pronta para colar:',
    copy: 'Copiar',
    copied: 'Copiado',
    inFavor: 'A favor deste post',
    against: 'Pesando contra',
  },
  basis: { code: 'regra do X', study: 'estudo', estimate: 'estimativa' },

  receipt: {
    title: 'Nota do post',
    item: 'Ação do leitor',
    chance: 'Chance',
    weight: 'Peso',
    value: 'Valor',
    zeroed: 'zerado',
    subtotal: 'Soma',
    outOfNetwork: 'Quem não te segue',
    total: 'Total',
    average: 'Post médio',
    grade: 'Nota',
    hidden: 'O X esconde este tipo de post de quem não te segue. A nota para em 1,5.',
    note: 'Valores multiplicados por mil. Os pesos são do X, as chances são estimativa.',
    download: 'Baixar imagem',
    post: 'Abrir no X',
  },

  weights: {
    title: `Copiar o link pesa ${f.copyLink}. Curtir pesa ${f.like}.`,
    lead: 'O X soma a chance de cada leitor fazer cada uma destas coisas, vezes o peso. A área de cada peça está em escala.',
    mutual: `vira ${f.replyMutual} entre mútuos`,
    down: 'O que derruba, na mesma escala',
    caveatLead: `Uma denúncia não anula ${f.reportVsLike} curtidas.`,
    caveat:
      'O peso multiplica a chance prevista de alguém agir, nunca a contagem. E a chance de uma denúncia é mais de mil vezes menor que a de uma curtida. O aviso é do próprio X, dentro do código.',
    caveatLink: 'Ler no código',
  },

  traps: {
    title: 'Três pedidos que zeram a conta',
    lead: `Desde ${f.baitSince}, o ranking joga fora as ações que o post pede.`,
    items: [
      { text: 'Comenta GUIA que eu te mando', result: 'Respostas e cliques deixam de contar.' },
      { text: 'Compartilha com quem precisa ler isso', result: 'Nenhum compartilhamento conta, e o post some para quem não te segue.' },
      { text: 'Você não vai acreditar no que vem depois', result: 'Os cliques e o tempo depois deles deixam de contar.' },
    ],
    test: 'Pesar este',
  },

  history: {
    title: (n: number) => `O X mudou os pesos ${n} vezes desde agosto`,
    lead: 'Tabela copiada da internet envelhece rápido. Este projeto relê o repositório do X todo dia e abre um pull request quando um número muda.',
    on: 'ligado',
    off: 'desligado',
  },

  facts: {
    title: 'O que é do X e o que é nosso',
    columns: [
      {
        name: 'Vem do código do X',
        items: [
          'Todos os pesos, positivos e negativos',
          `A soma e o desconto de ${f.discount}% para quem não te segue`,
          `O bônus de ${f.boost} na resposta entre pessoas que se seguem`,
          'O que acontece com bait, spam de hashtag e ofensa',
          'O jeito de contar caracteres e links',
        ],
      },
      {
        name: 'É estimativa nossa',
        items: [
          'A chance de cada ação. No X, um modelo prevê isso para cada leitor, com base no histórico dele',
          'Quanto uma pergunta, um número ou uma parede de texto muda essa chance',
          'Reconhecer um pedido de comentário pelas palavras, e quantas hashtags são demais. O X usa um modelo de linguagem para isso',
          'A nota 5 como post médio',
        ],
      },
      {
        name: 'Procuramos e não está na soma',
        items: [
          'Salvar o post',
          'Selo de verificado ou Premium',
          'Punição por colocar link. Links perdem porque rendem menos interação, segundo a Buffer',
          'Horário. O limite é a idade: depois de 48 horas o post sai do Para você',
        ],
      },
    ],
    unknown: `Existe um peso de ${f.postVideo} chamado post_video. O X não explica o que ele mede, então ele fica fora da nota.`,
    limit: 'Por isso a nota compara versões do seu post. Ela não promete alcance.',
    method: 'Metodologia completa',
  },

  footer: {
    title: 'Aberto, grátis e sem servidor',
    body: 'A nota é calculada no seu navegador. A página publicada proíbe qualquer conexão para fora, então o seu rascunho não tem como sair daqui.',
    license: 'Licença MIT. Projeto independente, sem ligação com a X Corp.',
    improve: 'Achou uma frase que a balança leu errado? É uma linha em um arquivo.',
    contribute: 'Contribuir no GitHub',
    source: 'Algoritmo do X',
  },

  heads: {
    shareViaCopyLink: 'Copiar o link', quote: 'Citar', reply: 'Responder', shareViaDm: 'Mandar por DM', followAuthor: 'Seguir você',
    share: 'Compartilhar', retweet: 'Repostar', favorite: 'Curtir', click: 'Abrir o post', openLink: 'Abrir o link', photoExpand: 'Ampliar a foto',
    videoContinuation: 'Assistir ao vídeo', dwell: 'Parar no post', dwellTime: 'Tempo na tela', clickDwellTime: 'Tempo depois de abrir',
    notInterested: 'Não tenho interesse', muteAuthor: 'Silenciar você', blockAuthor: 'Bloquear você', report: 'Denunciar', notDwelled: 'Passar direto',
  } as Record<Head, string>,
  params: { excludeBaitHeads: 'Zerar ações pedidas', postVideo: 'post_video' } as Record<string, string>,

  signals: {
    baitReplies: 'Pede comentário', baitShares: 'Pede compartilhamento', baitClicks: 'Isca de clique', trading: 'Troca de seguidores',
    farming: 'Pede várias ações de uma vez', hashtagAbuse: 'Excesso de hashtags', mentionAbuse: 'Excesso de menções', explicit: 'Conteúdo adulto',
    insult: 'Ofensa direta', link: 'Link no post', overLimit: 'Mais de 280, só com Premium',
    hook: 'Primeira linha forte', slowStart: 'Primeira frase longa', weakOpener: 'Abertura vazia', tooShort: 'Curto demais', wall: 'Bloco de texto sem respiro',
    airy: 'Fácil de ler', question: 'Pergunta específica', genericQuestion: 'Pergunta genérica', numbers: 'Tem número', list: 'Lista para guardar',
    firsthand: 'Experiência própria', contrast: 'Contraria o senso comum', launch: 'Novidade', howto: 'Ensina algo',
    promo: 'Tom de anúncio', slop: 'Frase pronta de IA', shouting: 'Tudo em maiúsculas', exclamations: 'Muitas exclamações', emojis: 'Muitos emojis',
    hashtags: 'Hashtags', hostile: 'Tom agressivo', image: 'Tem imagem', gallery: 'Várias imagens', lowRes: 'Imagem pequena', extremeCrop: 'Imagem vai ser cortada',
    flatImage: 'Imagem sem contraste', video: 'Tem vídeo', lowResVideo: 'Vídeo abaixo de 720p',
  } as Record<SignalId, string>,

  fix: {
    dropBait: ['Tire o pedido', 'O X identifica posts que pedem comentário, clique ou compartilhamento e não conta essas ações.'],
    moveLink: ['Leve o link para a primeira resposta', 'Posts com link têm 2,25% de engajamento mediano no X. Posts só de texto, 3,56%.'],
    dropHashtags: ['Tire as hashtags', 'Nenhum peso premia hashtag, e em excesso o post cai na regra de spam.'],
    breakLines: ['Quebre em parágrafos', 'Primeira frase sozinha, o resto em blocos curtos. Segura quem está rolando.'],
    cutOpener: ['Corte a abertura', 'A primeira linha decide se a pessoa para. Comece pelo assunto.'],
    askQuestion: ['Termine com uma pergunta de verdade', `Uma resposta pesa ${f.replyVsLike} vezes uma curtida. Pergunta que exige opinião rende mais que “o que acham?”.`],
    calmCaps: ['Saia das maiúsculas', `Texto gritado aumenta o "não tenho interesse", que pesa ${f.notInterested}.`],
    fewerEmojis: ['Deixe um emoji só', 'Muitos emojis dão cara de anúncio.'],
    fewerExclamations: ['Corte as exclamações', 'Várias seguidas soam como propaganda.'],
    removeInsult: ['Critique a ideia, sem ofender a pessoa', 'Ofensa direta esconde o post de quem não te segue e puxa bloqueio e denúncia.'],
    rewriteSlop: ['Troque a frase pronta', 'O X calcula uma nota de texto genérico para cada post. Diga com as suas palavras.'],
    softenPitch: ['Conte o que é, sem vender', 'Tom de anúncio puxa "não tenho interesse". Mostre o resultado e deixe a oferta para a resposta.'],
    addNumber: ['Coloque um número real', 'Quanto custou, quanto tempo levou, quanto mudou. Dado concreto é o que mais se copia e cita.'],
    addImage: ['Junte uma imagem', 'Ela segura o olho por mais tempo e abre mais uma ação que conta, ampliar a foto.'],
    sharperImage: ['Troque a imagem', 'Use pelo menos 1200 px de largura, entre quadrada e 16:9, com bom contraste.'],
    sayMore: ['Desenvolva um pouco', 'Falta motivo para alguém parar, responder ou guardar.'],
    openStronger: ['Abra com o mais interessante', 'Puxe para a primeira linha o número, a virada ou a pergunta.'],
  } as Record<FixId, [string, string]>,

  imageHint: {
    launch: 'Aqui, a tela do produto funcionando.', howto: 'Aqui, a tela do passo mais difícil.', data: 'Aqui, o gráfico com o número principal.',
    story: 'Aqui, uma foto do momento.', opinion: 'Aqui, a prova do que você está dizendo.', promo: 'Aqui, o produto em uso.',
    news: 'Aqui, o documento ou a tela da notícia.', question: 'Aqui, o que gerou a dúvida.', general: '',
  },

  samples: ['Passei 3 meses testando prompts e separei os 12 melhores num guia. Comenta GUIA que eu te mando.'],
}

export type Copy = typeof pt

const en: Copy = {
  title: ['Weigh it,', 'then post.'],
  lead: 'Paste the text, drop the image. The 0 to 10 grade uses the weights X published on GitHub.',
  synced: (date) => `Weights from ${date}`,
  nav: { weights: 'The weights', method: 'What is estimated', code: 'Code' },
  langLabel: 'Language',

  bands: ['weak', 'below average', 'above average', 'strong', 'rare'],
  hiddenBand: 'hidden from strangers',
  dialNote: ['max. 10', 'd = 0.1'],
  emptyBand: 'nothing on it',
  gradeAria: (grade, band) => `Grade ${grade} out of 10, ${band}`,

  composer: {
    label: 'Your post',
    placeholder: 'Paste the post you are about to publish',
    example: 'Example. Paste yours over it.',
    addMedia: 'Image or video',
    drop: 'Drop to weigh it too',
    remove: 'Remove media',
    clear: 'Clear',
    undo: 'Undo',
    save: 'Keep version',
    audience: 'Who will see it',
    audiences: { out: 'Non-followers', in: 'Followers', mutual: 'Mutuals' },
    chars: (n) => `${n} of 280 characters`,
    badFile: "That file didn't open. Use JPG, PNG, WebP, GIF, MP4 or WebM.",
  },
  versions: 'Kept versions',
  restore: 'Go back to this version',
  dropVersion: 'Delete version',

  fixes: {
    title: 'What moves the grade',
    note: 'Each gain comes from weighing the fixed post again.',
    none: 'Nothing to fix. Post it.',
    stuck: 'Rewording will not save this one. It needs a reason for the reader to react.',
    empty: 'Paste a post to see what moves the grade.',
    apply: 'Apply',
    applyAll: 'Apply all',
    applied: 'Applied',
    best: 'Biggest gain',
    replyWith: 'First reply, ready to paste:',
    copy: 'Copy',
    copied: 'Copied',
    inFavor: 'Working for this post',
    against: 'Working against it',
  },
  basis: { code: 'X rule', study: 'study', estimate: 'estimate' },

  receipt: {
    title: 'Post receipt',
    item: 'Reader action',
    chance: 'Chance',
    weight: 'Weight',
    value: 'Value',
    zeroed: 'zeroed',
    subtotal: 'Sum',
    outOfNetwork: 'Non-followers',
    total: 'Total',
    average: 'Average post',
    grade: 'Grade',
    hidden: 'X hides this kind of post from people who do not follow you. The grade stops at 1.5.',
    note: 'Values times one thousand. The weights are from X, the chances are estimates.',
    download: 'Download image',
    post: 'Open in X',
  },

  weights: {
    title: `Copying the link weighs ${g.copyLink}. A like weighs ${g.like}.`,
    lead: 'X adds up the chance of each reader doing each of these things, times its weight. The area of every piece is to scale.',
    mutual: `becomes ${g.replyMutual} between mutuals`,
    down: 'What drags it down, same scale',
    caveatLead: `One report does not cancel ${g.reportVsLike} likes.`,
    caveat:
      'A weight multiplies the predicted chance of someone acting, never the count. And a report is more than a thousand times less likely than a like. The warning is from X itself, inside the code.',
    caveatLink: 'Read it in the code',
  },

  traps: {
    title: 'Three requests that zero the sum',
    lead: `Since ${g.baitSince}, ranking throws away the actions a post begs for.`,
    items: [
      { text: "Comment GUIDE and I'll send it to you", result: 'Replies and clicks stop counting.' },
      { text: 'Share this with someone who needs it', result: 'No share counts, and the post disappears for non-followers.' },
      { text: "You won't believe what comes next", result: 'Clicks, and the time after them, stop counting.' },
    ],
    test: 'Weigh this one',
  },

  history: {
    title: (n) => `X changed the weights ${n} times since August`,
    lead: "Tables copied around the internet go stale fast. This project rereads X's repository every day and opens a pull request when a number moves.",
    on: 'on',
    off: 'off',
  },

  facts: {
    title: "What is X's and what is ours",
    columns: [
      {
        name: "From X's code",
        items: [
          'Every weight, positive and negative',
          `The sum, and the ${g.discount}% discount for non-followers`,
          `The +${g.boost} on replies between people who follow each other`,
          'What happens to bait, hashtag spam and insults',
          'How characters and links are counted',
        ],
      },
      {
        name: 'Our estimate',
        items: [
          'The chance of each action. At X, a model predicts it for every reader from their own history',
          'How much a question, a number or a wall of text moves that chance',
          'Spotting a request for comments by its wording, and how many hashtags are too many. X uses a language model for this',
          'Grade 5 as the average post',
        ],
      },
      {
        name: 'We looked, and it is not in the sum',
        items: [
          'Bookmarking the post',
          'A verified badge or Premium',
          'A penalty for links. Link posts lose because they earn less engagement, per Buffer',
          'Time of day. The limit is age: after 48 hours a post leaves For You',
        ],
      },
    ],
    unknown: `There is a weight of ${g.postVideo} called post_video. X does not say what it measures, so it stays out of the grade.`,
    limit: 'So the grade compares versions of your post. It does not promise reach.',
    method: 'Full methodology',
  },

  footer: {
    title: 'Open, free and serverless',
    body: 'The grade is computed in your browser. The published page forbids every outgoing connection, so your draft has no way to leave.',
    license: 'MIT license. Independent project, not affiliated with X Corp.',
    improve: 'Found a phrase the scale misread? It is one line in one file.',
    contribute: 'Contribute on GitHub',
    source: "X's algorithm",
  },

  heads: {
    shareViaCopyLink: 'Copy the link', quote: 'Quote', reply: 'Reply', shareViaDm: 'Send by DM', followAuthor: 'Follow you',
    share: 'Share', retweet: 'Repost', favorite: 'Like', click: 'Open the post', openLink: 'Open the link', photoExpand: 'Expand the photo',
    videoContinuation: 'Watch the video', dwell: 'Stop on the post', dwellTime: 'Time on screen', clickDwellTime: 'Time after opening',
    notInterested: 'Not interested', muteAuthor: 'Mute you', blockAuthor: 'Block you', report: 'Report', notDwelled: 'Scroll past',
  },
  params: { excludeBaitHeads: 'Zero begged actions', postVideo: 'post_video' },

  signals: {
    baitReplies: 'Begs for comments', baitShares: 'Begs for shares', baitClicks: 'Clickbait', trading: 'Follow trading',
    farming: 'Asks for several actions at once', hashtagAbuse: 'Too many hashtags', mentionAbuse: 'Too many mentions', explicit: 'Adult content',
    insult: 'Direct insult', link: 'Link in the post', overLimit: 'Over 280, Premium only',
    hook: 'Strong first line', slowStart: 'Long first sentence', weakOpener: 'Empty opener', tooShort: 'Too short', wall: 'Wall of text',
    airy: 'Easy to read', question: 'Specific question', genericQuestion: 'Generic question', numbers: 'Has a number', list: 'List worth saving',
    firsthand: 'First-hand experience', contrast: 'Goes against the grain', launch: 'Something new', howto: 'Teaches something',
    promo: 'Reads like an ad', slop: 'Stock AI phrase', shouting: 'All caps', exclamations: 'Many exclamation marks', emojis: 'Many emoji',
    hashtags: 'Hashtags', hostile: 'Hostile tone', image: 'Has an image', gallery: 'Several images', lowRes: 'Small image', extremeCrop: 'Image will be cropped',
    flatImage: 'Low-contrast image', video: 'Has a video', lowResVideo: 'Video under 720p',
  },

  fix: {
    dropBait: ['Drop the request', 'X spots posts that beg for comments, clicks or shares and stops counting those actions.'],
    moveLink: ['Move the link to the first reply', 'Link posts have a 2.25% median engagement on X. Text-only posts, 3.56%.'],
    dropHashtags: ['Remove the hashtags', 'No weight rewards a hashtag, and too many trip the spam rule.'],
    breakLines: ['Break it into paragraphs', 'First sentence alone, the rest in short blocks. It holds people who are scrolling.'],
    cutOpener: ['Cut the opener', 'The first line decides whether someone stops. Start with the point.'],
    askQuestion: ['End on a real question', `A reply weighs ${g.replyVsLike} times a like. A question that needs an opinion beats “thoughts?”.`],
    calmCaps: ['Drop the caps', `Shouting raises "not interested", which weighs ${g.notInterested}.`],
    fewerEmojis: ['Keep a single emoji', 'Too many make it look like an ad.'],
    fewerExclamations: ['Cut the exclamation marks', 'Several in a row sound like advertising.'],
    removeInsult: ['Criticize the idea, not the person', 'A direct insult hides the post from non-followers and invites blocks and reports.'],
    rewriteSlop: ['Replace the stock phrase', 'X computes a slop score for every post. Say it in your own words.'],
    softenPitch: ['Tell, do not sell', 'Ad talk invites "not interested". Show the result and leave the offer for the reply.'],
    addNumber: ['Add a real number', 'What it cost, how long it took, how much it changed. Hard facts get copied and quoted most.'],
    addImage: ['Add an image', 'It holds the eye longer and opens one more action that counts, expanding the photo.'],
    sharperImage: ['Swap the image', 'Use at least 1200 px wide, between square and 16:9, with good contrast.'],
    sayMore: ['Say a little more', 'There is no reason yet to stop, answer or save it.'],
    openStronger: ['Open with the best part', 'Pull the number, the twist or the question up to the first line.'],
  },

  imageHint: {
    launch: 'Here, the product running on screen.', howto: 'Here, the screen of the hardest step.', data: 'Here, the chart with the main number.',
    story: 'Here, a photo of the moment.', opinion: 'Here, the proof of what you are saying.', promo: 'Here, the product in use.',
    news: 'Here, the document or screen behind the news.', question: 'Here, whatever raised the question.', general: '',
  },

  samples: ["I spent 3 months testing prompts and kept the 12 best ones in a guide. Comment GUIDE and I'll send it to you."],
}

export const COPY: Record<Lang, Copy> = { pt, en }

// Permalinks, so the line numbers stay true after X changes the files.
const X_CODE = 'https://github.com/xai-org/x-algorithm/blob/303c941'
const LABELS = `${X_CODE}/under-the-hood/strato/lib/underTheHoodLabels.strato`
const SPAM_RULE = `${X_CODE}/grox/flows/ptos/task_write_safety_post_annotations_result_sink.py#L236-L263`
export const BUFFER_STUDY = 'https://buffer.com/resources/state-of-social-media-engagement-2026/'
export const X_REPO = 'https://github.com/xai-org/x-algorithm'

export const LINKS = {
  weightsWarning: `${X_CODE}/home-mixer/params/param.rs#L474-L501`,
  weightsFile: (commit: string) => `${X_REPO}/blob/${commit}/vm-ranker/params.rs`,
  commit: (commit: string) => `${X_REPO}/commit/${commit}`,
}

export const SIGNAL_SOURCE: Partial<Record<SignalId, string>> = {
  baitReplies: `${LABELS}#L111-L115`,
  baitShares: `${LABELS}#L116-L120`,
  baitClicks: `${LABELS}#L121-L126`,
  trading: SPAM_RULE,
  farming: SPAM_RULE,
  hashtagAbuse: SPAM_RULE,
  mentionAbuse: SPAM_RULE,
  explicit: LABELS,
  insult: LABELS,
  link: BUFFER_STUDY,
  video: BUFFER_STUDY,
}
