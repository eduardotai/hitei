import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { COPY, X_REPO, LINKS, day, grade as fmt, type Lang } from '../copy'
import { SOURCE, score, type Audience } from '../engine/score'
import { applyAll, suggest, type Suggestion } from '../engine/suggest'
import { findLinks } from '../engine/text'
import { Composer } from './Composer'
import { Dial, bandName } from './Dial'
import { Fixes } from './Fixes'
import { Receipt } from './Receipt'
import { Facts, Footer, History, REPO, Traps, Weights } from './Sections'
import { drawLabel } from './label'
import type { Attachment } from './media'

interface Version {
  text: string
  grade: number
}

const SAMPLES = Object.values(COPY).flatMap((c) => c.samples)

// Storage can be missing or blocked; the page works the same without it.
const store = {
  get<T>(key: string, fallback: T): T {
    try {
      return (JSON.parse(localStorage.getItem(`xpostnote.${key}`) ?? 'null') as T | null) ?? fallback
    } catch {
      return fallback
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(`xpostnote.${key}`, JSON.stringify(value))
    } catch {
      // Nothing to do: the draft simply won't be remembered.
    }
  },
}

export function App() {
  const [lang, setLang] = useState<Lang>(() => store.get<Lang | null>('lang', null) ?? (navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en'))
  const t = COPY[lang]
  const [text, setText] = useState(() => store.get('draft', '') || t.samples[0]!)
  const [media, setMedia] = useState<Attachment[]>([])
  const [audience, setAudience] = useState<Audience>('out')
  const [undo, setUndo] = useState<{ text: string; reply: string | null }[]>([])
  const [reply, setReply] = useState<string | null>(null)
  const [versions, setVersions] = useState<Version[]>(() => store.get('versions', []))

  const result = useMemo(() => score({ text, media }, audience), [text, media, audience])
  const fixes = useMemo(() => suggest({ text, media }, result, audience, lang), [text, media, result, audience, lang])
  const isExample = SAMPLES.includes(text)
  const best = fixes.find((f) => f.text !== undefined)

  useEffect(() => store.set('draft', isExample ? '' : text), [text, isExample])
  useEffect(() => store.set('versions', versions), [versions])
  useEffect(() => {
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en'
  }, [lang])

  const switchLang = (next: Lang) => {
    setLang(next)
    store.set('lang', next)
    if (isExample) setText(COPY[next].samples[0]!)
  }
  const write = (next: string) => {
    setText(next)
    setUndo([])
    setReply(null)
  }
  const rewrite = (next: string) => {
    setUndo([...undo, { text, reply }])
    const moved = findLinks(text).filter((link) => !next.includes(link))
    if (moved.length) setReply([reply, ...moved].filter(Boolean).join('\n'))
    setText(next)
  }
  const apply = (fix: Suggestion) => fix.text !== undefined && rewrite(fix.text)
  const stepBack = () => {
    const last = undo.at(-1)
    if (!last) return
    setText(last.text)
    setReply(last.reply)
    setUndo(undo.slice(0, -1))
  }
  const weighTrap = (sample: string) => {
    write(sample)
    scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  const download = async () => {
    const blob = await drawLabel(text, result, bandName(result, t), lang)
    const url = URL.createObjectURL(blob)
    Object.assign(document.createElement('a'), { href: url, download: 'xpostnote.png' }).click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <>
      <div className="hero">
        <nav className="top">
          <a className="logo" href="./" aria-label="XpostNote">
            <svg viewBox="0 0 64 64" aria-hidden="true">
              <path d="M32 55 5.5 24.5A40 40 0 0 1 58.5 24.5Z" />
              <path className="logo-needle" d="M30 50 41 17l2.5.8L34.5 51.5Z" />
            </svg>
            xpostnote
          </a>
          <a href="#pesos">{t.nav.weights}</a>
          <a href="#metodo">{t.nav.method}</a>
          <a href={REPO ?? X_REPO}>{REPO ? t.nav.code : t.footer.source}</a>
          <div className="langs" role="group" aria-label={t.langLabel}>
            {(['pt', 'en'] as const).map((l) => (
              <button key={l} type="button" aria-pressed={lang === l} onClick={() => switchLang(l)}>{l.toUpperCase()}</button>
            ))}
          </div>
        </nav>

        <h1 className={lang}>{t.title.map((part) => <span key={part}>{part} </span>)}</h1>
        <div className="lead">
          <p>{t.lead}</p>
          <a href={LINKS.weightsFile(SOURCE.commit)}>{t.synced(day(lang, SOURCE.date, true))}</a>
        </div>

        <div className="scale" style={{ '--grade': result.exact } as CSSProperties}>
          <Dial grade={result.grade} band={bandName(result, t)} lang={lang} t={t} />
          <div className="tray">
            <Composer
              t={t}
              text={text}
              onText={write}
              isExample={isExample}
              media={media}
              onMedia={setMedia}
              audience={audience}
              onAudience={setAudience}
              length={result.features.length}
              signals={result.signals}
              canUndo={undo.length > 0}
              onUndo={stepBack}
              onSave={() => setVersions([{ text, grade: result.grade }, ...versions.filter((v) => v.text !== text)].slice(0, 6))}
            >
              {best && (
                <div className="best">
                  <span className="gain">+{fmt(lang, best.gain)}</span>
                  <span>{t.fix[best.id][0]}</span>
                  <button type="button" onClick={() => apply(best)}>{t.fixes.apply}</button>
                </div>
              )}
            </Composer>
          </div>
        </div>
      </div>

      <main>
        <div className="base">
          {versions.length > 0 && (
            <section className="versions" aria-label={t.versions}>
              <h2>{t.versions}</h2>
              <ul>
                {versions.map((v) => (
                  <li key={v.text}>
                    <button type="button" title={t.restore} onClick={() => rewrite(v.text)}>
                      <b>{fmt(lang, v.grade)}</b>
                      <span>{v.text}</span>
                    </button>
                    <button type="button" className="drop" aria-label={t.dropVersion} onClick={() => setVersions(versions.filter((x) => x !== v))}>
                      <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" /></svg>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="base-columns">
            <Receipt result={result} lang={lang} t={t} text={text} onDownload={() => void download()} />
            <Fixes t={t} lang={lang} result={result} fixes={fixes} reply={reply} onApply={apply} onApplyAll={() => rewrite(applyAll({ text, media }, audience, lang))} />
          </div>
        </div>
        <Weights lang={lang} t={t} />
        <Traps t={t} onTest={weighTrap} />
        <History lang={lang} t={t} />
        <Facts t={t} />
      </main>
      <Footer t={t} />
    </>
  )
}
