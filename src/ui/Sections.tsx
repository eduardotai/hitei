import type { CSSProperties } from 'react'
import { LINKS, X_REPO, day, num, type Copy, type Lang } from '../copy'
import { HISTORY, PARAMS, WEIGHTS, isNegative, type Head } from '../engine/score'

export const REPO: string | undefined = import.meta.env.VITE_REPO_URL

// Seconds and per-second weights do not share a unit with the rest, so the
// line-up only shows actions that either happen or don't.
const PER_SECOND: Head[] = ['dwellTime', 'clickDwellTime', 'videoContinuation']
const EVENTS = (Object.keys(WEIGHTS) as Head[]).filter((h) => !PER_SECOND.includes(h) && WEIGHTS[h] !== 0)
const UP = EVENTS.filter((h) => !isNegative(h)).sort((a, b) => WEIGHTS[b] - WEIGHTS[a])
const DOWN = EVENTS.filter((h) => isNegative(h) && Math.abs(WEIGHTS[h]) > 1).sort((a, b) => WEIGHTS[b] - WEIGHTS[a])

/** A cast weight whose area is proportional to the number stamped on it. */
function Weight({ head, lang, t, note }: { head: Head; lang: Lang; t: Copy; note?: string }) {
  const w = WEIGHTS[head]
  const side = Math.sqrt(Math.abs(w))
  const label = num(lang, w)
  return (
    <li className={side < 1.5 ? 'tiny' : undefined} style={{ '--side': side, '--chars': label.length } as CSSProperties}>
      <div className="iron">
        <svg viewBox="0 0 100 112" aria-hidden="true">
          <path className="iron-body" d="M34 0h32a9 9 0 0 1 9 9v7a9 9 0 0 1-9 9h-6v9h24a14 14 0 0 1 14 14v50a14 14 0 0 1-14 14H16a14 14 0 0 1-14-14V48a14 14 0 0 1 14-14h24v-9h-6a9 9 0 0 1-9-9V9a9 9 0 0 1 9-9Z" />
          <path className="iron-shine" d="M8 90V49q0-9 9-9h23M31 14v-4q0-4 4-4h18" />
        </svg>
        <b>{label}</b>
      </div>
      <span className="iron-name">
        {t.heads[head]}
        {note && <small>{note}</small>}
      </span>
    </li>
  )
}

export function Weights({ lang, t }: { lang: Lang; t: Copy }) {
  const w = t.weights
  return (
    <>
      <section className="weights" id="pesos">
        <header>
          <h2>{w.title}</h2>
          <p>{w.lead}</p>
        </header>
        <ul className="shelf">
          {UP.map((head) => <Weight key={head} head={head} lang={lang} t={t} note={head === 'reply' ? w.mutual : undefined} />)}
        </ul>
      </section>
      <section className="weights down">
        <header>
          <h2>{w.down}</h2>
          <p>
            <strong>{w.caveatLead}</strong> {w.caveat} <a href={LINKS.weightsWarning}>{w.caveatLink}</a>
          </p>
        </header>
        <ul className="shelf">
          {DOWN.map((head) => <Weight key={head} head={head} lang={lang} t={t} />)}
        </ul>
      </section>
    </>
  )
}

export function Traps({ t, onTest }: { t: Copy; onTest: (text: string) => void }) {
  if (!PARAMS.excludeBaitHeads) return null
  return (
    <section className="traps">
      <h2>{t.traps.title}</h2>
      <p>{t.traps.lead}</p>
      <ul>
        {t.traps.items.map(({ text, result }) => (
          <li key={text}>
            <s>{text}</s>
            <p>{result}</p>
            <button type="button" onClick={() => onTest(text)}>{t.traps.test}</button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function History({ lang, t }: { lang: Lang; t: Copy }) {
  const days = [...Map.groupBy(HISTORY, (h) => h.date)].reverse()
  const value = (v: number | boolean) => (typeof v === 'number' ? num(lang, v, 4) : v ? t.history.on : t.history.off)
  return (
    <section className="history">
      <header>
        <h2>{t.history.title(days.length)}</h2>
        <p>{t.history.lead}</p>
      </header>
      <ol>
        {days.map(([date, changes]) => (
          <li key={date}>
            <a href={LINKS.commit(changes[0]!.commit)}><time dateTime={date}>{day(lang, date)}</time></a>
            <ul>
              {changes.map((c) => (
                <li key={c.key}>
                  <span>{t.heads[c.key as Head] ?? t.params[c.key] ?? c.key}</span>
                  <s>{value(c.from)}</s>
                  <b>{value(c.to)}</b>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  )
}

export function Facts({ t }: { t: Copy }) {
  return (
    <section className="facts" id="metodo">
      <h2>{t.facts.title}</h2>
      <div>
        {t.facts.columns.map(({ name, items }) => (
          <div key={name}>
            <h3>{name}</h3>
            <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        ))}
      </div>
      <p>
        {t.facts.unknown} <strong>{t.facts.limit}</strong>{' '}
        {REPO && <a href={`${REPO}/blob/HEAD/docs/METHODOLOGY.md`}>{t.facts.method}</a>}
      </p>
    </section>
  )
}

export function Footer({ t }: { t: Copy }) {
  return (
    <footer>
      <h2>{t.footer.title}</h2>
      <div>
        <p>{t.footer.body}</p>
        <p>{t.footer.improve}</p>
        <nav>
          {REPO && <a className="solid" href={REPO}>{t.footer.contribute}</a>}
          <a className="solid ghost" href={X_REPO}>{t.footer.source}</a>
        </nav>
        <small>{t.footer.license}</small>
      </div>
    </footer>
  )
}
