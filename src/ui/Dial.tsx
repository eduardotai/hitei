import { useRef } from 'react'
import { grade as fmt, type Copy, type Lang } from '../copy'
import type { Result } from '../engine/score'
import { useSpring } from './useSpring'

const CX = 600
const CY = 640
const FACE = 584
const SWEEP = 12 // degrees per point: 0 sits at -60, 10 at +60
const BANDS = [0, 3, 5, 7, 8.5, 10]

const angle = (grade: number) => (grade - 5) * SWEEP
const at = (r: number, degrees: number): [number, number] => {
  const a = (degrees * Math.PI) / 180
  return [CX + r * Math.sin(a), CY - r * Math.cos(a)]
}
const p = (r: number, degrees: number) => at(r, degrees).map((n) => n.toFixed(2)).join(' ')
const arc = (r: number, from: number, to: number) => `M${p(r, from)}A${r} ${r} 0 0 1 ${p(r, to)}`
const wedge = (r: number, half: number) => `M${CX} ${CY}L${p(r, -half)}A${r} ${r} 0 0 1 ${p(r, half)}Z`

const ticks = Array.from({ length: 101 }, (_, i) => {
  const [len, width] = i % 10 === 0 ? [48, 6] : i % 5 === 0 ? [34, 3.5] : [20, 1.8]
  const a = angle(i / 10)
  return <path key={i} d={`M${p(FACE - 10, a)}L${p(FACE - 10 - len, a)}`} strokeWidth={width} />
})

const bandOf = (grade: number) => BANDS.findLastIndex((from, i) => i < 5 && grade >= from)

/** The words under the number. */
export function bandName({ grade, hidden, features }: Result, t: Copy): string {
  if (features.length === 0 && features.media.length === 0) return t.emptyBand
  return hidden ? t.hiddenBand : t.bands[bandOf(grade)]!
}

export function Dial({ grade, band, lang, t }: { grade: number; band: string; lang: Lang; t: Copy }) {
  const needle = useRef<SVGGElement>(null)
  const digits = useRef<SVGTextElement>(null)

  useSpring(grade, (value) => {
    const shown = Math.min(Math.max(value, -0.25), 10.25)
    needle.current?.setAttribute('transform', `rotate(${angle(shown)} ${CX} ${CY})`)
    if (digits.current) digits.current.textContent = fmt(lang, Math.min(Math.max(value, 0), 10))
  })

  return (
    <svg className="dial" viewBox="0 0 1200 640" role="img" aria-label={t.gradeAria(fmt(lang, grade), band)}>
      <path className="dial-shadow" d={wedge(FACE + 8, 61)} transform="translate(16 18)" />
      <path className="dial-case" d={wedge(FACE + 8, 61)} />
      <path className="dial-shine" d={arc(FACE + 26, -61, 18)} />
      <path className="dial-face" d={wedge(FACE, 60.6)} />

      <g className="dial-ticks">{ticks}</g>
      <g className="dial-numbers">
        {Array.from({ length: 11 }, (_, i) => (
          <text key={i} x={CX} y={CY - 462} transform={`rotate(${i === 0 ? -56.8 : i === 10 ? 56.2 : angle(i)} ${CX} ${CY})`}>
            {i}
          </text>
        ))}
      </g>

      <path className="dial-rule" d={arc(438, -60, 60)} />
      <path className="dial-rule" d={arc(394, -60, 60)} />
      {BANDS.slice(1, 5).map((g) => (
        <path key={g} className="dial-rule" d={`M${p(438, angle(g))}L${p(394, angle(g))}`} />
      ))}
      {t.bands.map((name, i) => (
        <g key={i} className="dial-band">
          <path id={`band-${i}`} d={arc(409, angle(BANDS[i]!), angle(BANDS[i + 1]!))} fill="none" />
          <text>
            <textPath href={`#band-${i}`} startOffset="50%">
              {name}
            </textPath>
          </text>
        </g>
      ))}
      {t.dialNote.map((note, i) => (
        <text key={note} className="dial-spec" x={CX + (i ? 236 : -236)} y={CY - 196}>{note}</text>
      ))}

      <g ref={needle} transform={`rotate(-60 ${CX} ${CY})`}>
        <path className="needle-shadow" d={`M${CX - 1} ${CY - 100}L${CX + 9} ${CY - 552}L${CX + 17} ${CY - 100}Z`} />
        <path className="needle" d={`M${CX - 9} ${CY - 100}L${CX - 1.6} ${CY - 566}H${CX + 1.6}L${CX + 9} ${CY - 100}Z`} />
      </g>

      <rect className="plate" x={CX - 165} y={CY - 246} width="330" height="260" rx="20" />
      <text ref={digits} className="plate-digits" x={CX} y={CY - 118} />
      <text className="plate-band" x={CX} y={CY - 64}>{band}</text>
    </svg>
  )
}
