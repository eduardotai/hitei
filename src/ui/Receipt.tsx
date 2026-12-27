import { LINKS, day, grade as fmt, num, type Copy, type Lang } from '../copy'
import { SOURCE, isNegative, type Line, type Result } from '../engine/score'

/** 1.5%, 0.12%, 0.0012%: two meaningful digits however rare the action is. */
const percent = (lang: Lang, p: number) => {
  const value = p * 100
  const digits = value >= 10 ? 0 : value >= 1 ? 1 : Math.min(4, 1 - Math.floor(Math.log10(value)))
  return `${num(lang, value, digits)}%`
}

function chance(lang: Lang, { head, chance: c }: Line) {
  if (head === 'dwellTime' || head === 'videoContinuation') return `${num(lang, c, 1)} s`
  if (head === 'clickDwellTime') return `${num(lang, c * 120, 1)}/120 s` // the model's own scale
  return percent(lang, c)
}

const mil = (lang: Lang, value: number) =>
  new Intl.NumberFormat(lang === 'pt' ? 'pt-BR' : 'en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    .format(value * 1000)
    .replace('-', '\u2212')

export function receiptLines(result: Result) {
  const used = result.lines.filter((l) => l.chance > 0 && (l.zeroed || Math.abs(l.value) >= 0.00005))
  const size = (l: Line) => (l.zeroed ? l.chance * l.weight : Math.abs(l.value))
  return used.sort((a, b) => Number(isNegative(a.head)) - Number(isNegative(b.head)) || size(b) - size(a))
}

interface Props {
  result: Result
  text: string
  lang: Lang
  t: Copy
  onDownload: () => void
}

export function Receipt({ result, text, lang, t, onDownload }: Props) {
  const r = t.receipt
  const blank = result.features.length === 0 && result.features.media.length === 0
  return (
    <section className="receipt" aria-label={r.title}>
      <header>
        <strong>xpostnote</strong>
        <span>{r.title}</span>
        <a href={LINKS.weightsFile(SOURCE.commit)}>x-algorithm@{SOURCE.commit}, {day(lang, SOURCE.date)}</a>
      </header>
      <table>
        <thead>
          <tr><th>{r.item}</th><th>{r.chance}</th><th>{r.weight}</th><th>{r.value}</th></tr>
        </thead>
        <tbody>
          {!blank && receiptLines(result).map((l) => (
            <tr key={l.head} className={l.zeroed ? 'zeroed' : undefined}>
              <td>{t.heads[l.head]}</td>
              <td>{chance(lang, l)}</td>
              <td>{num(lang, l.weight, 4)}</td>
              <td>{l.zeroed ? <b>{r.zeroed}</b> : mil(lang, l.value)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr><td colSpan={3}>{r.subtotal}</td><td>{mil(lang, blank ? 0 : result.subtotal)}</td></tr>
          {result.factor !== 1 && <tr><td colSpan={3}>{r.outOfNetwork}</td><td>× {num(lang, result.factor)}</td></tr>}
          <tr className="sum"><td colSpan={3}>{r.total}</td><td>{mil(lang, blank ? 0 : result.total)}</td></tr>
          <tr><td colSpan={3}>{r.average}</td><td>{mil(lang, result.average)}</td></tr>
          <tr className="grade"><td colSpan={3}>{r.grade}</td><td>{fmt(lang, result.grade)}</td></tr>
        </tfoot>
      </table>
      {result.hidden && <p className="receipt-hidden">{r.hidden}</p>}
      <p>{r.note}</p>
      {!blank && (
        <div className="receipt-actions">
          <button type="button" onClick={onDownload}>{r.download}</button>
          {text.trim() && (
            <a href={`https://x.com/intent/post?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">{r.post}</a>
          )}
        </div>
      )}
    </section>
  )
}
