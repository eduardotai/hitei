import { useState } from 'react'
import { SIGNAL_SOURCE, grade as fmt, type Copy, type Lang } from '../copy'
import type { Basis, Result, SignalId } from '../engine/score'
import type { Suggestion } from '../engine/suggest'

function BasisTag({ basis, t, href }: { basis: Basis; t: Copy; href?: string }) {
  const text = t.basis[basis]
  return href ? <a className={`basis ${basis}`} href={href}>{text}</a> : <span className={`basis ${basis}`}>{text}</span>
}

function CopyButton({ value, t }: { value: string; t: Copy }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(value)
        setDone(true)
        setTimeout(() => setDone(false), 1600)
      }}
    >
      {done ? t.fixes.copied : t.fixes.copy}
    </button>
  )
}

interface Props {
  t: Copy
  lang: Lang
  result: Result
  fixes: Suggestion[]
  reply: string | null
  onApply: (fix: Suggestion) => void
  onApplyAll: () => void
}

export function Fixes({ t, lang, result, fixes, reply, onApply, onApplyAll }: Props) {
  const f = t.fixes
  const blank = result.features.length === 0 && result.features.media.length === 0
  const good = result.signals.filter((s) => s.tone === 'good')
  const bad = result.signals.filter((s) => s.tone === 'bad')
  const source = (id: SignalId) => SIGNAL_SOURCE[id]

  return (
    <section className="fixes">
      <header>
        <h2>{f.title}</h2>
        {fixes.filter((x) => x.text !== undefined).length > 1 && (
          <button type="button" className="solid" onClick={onApplyAll}>{f.applyAll}</button>
        )}
      </header>
      <p className="fixes-note">{blank ? f.empty : fixes.length ? f.note : result.grade >= 5 ? f.none : f.stuck}</p>

      {reply && (
        <div className="reply">
          <span>{f.replyWith}</span>
          <code>{reply}</code>
          <CopyButton value={reply} t={t} />
        </div>
      )}

      <ol className="fix-list">
        {fixes.map((fix) => {
          const [title, why] = t.fix[fix.id]
          const hint = fix.id === 'addImage' ? t.imageHint[result.features.intent] : ''
          return (
            <li key={fix.id}>
              <span className="gain">+{fmt(lang, fix.gain)}</span>
              <div>
                <h3>{title}</h3>
                {fix.added && <blockquote>{fix.added}</blockquote>}
                <p>
                  {why} {hint} <BasisTag basis={fix.basis} t={t} />
                </p>
              </div>
              {fix.text !== undefined && <button type="button" onClick={() => onApply(fix)}>{f.apply}</button>}
            </li>
          )
        })}
      </ol>

      {!blank && (good.length > 0 || bad.length > 0) && (
        <dl className="read">
          {good.length > 0 && (
            <div>
              <dt>{f.inFavor}</dt>
              {good.map((s) => <dd key={s.id}>{t.signals[s.id]}</dd>)}
            </div>
          )}
          {bad.length > 0 && (
            <div>
              <dt>{f.against}</dt>
              {bad.map((s) => (
                <dd key={s.id}>
                  {t.signals[s.id]} {s.basis !== 'estimate' && <BasisTag basis={s.basis} t={t} href={source(s.id)} />}
                </dd>
              ))}
            </div>
          )}
        </dl>
      )}
    </section>
  )
}
