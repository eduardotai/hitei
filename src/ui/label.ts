import { day, grade as fmt, type Lang } from '../copy'
import { SOURCE, type Result } from '../engine/score'

const RED = '#d8290b'
const DEEP = '#a51d05'
const INK = '#131010'
const SANS = '"Archivo Variable", sans-serif'

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  return text.split('\n').flatMap((paragraph) => {
    const lines: string[] = []
    let line = ''
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word
      if (line && ctx.measureText(next).width > width) {
        lines.push(line)
        line = word
      } else line = next
    }
    return [...lines, line]
  })
}

/** Draws the shareable card: the dial, the grade and the post it belongs to. */
export async function drawLabel(text: string, result: Result, band: string, lang: Lang): Promise<Blob> {
  await document.fonts.ready
  const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 675 })
  const ctx = canvas.getContext('2d')!
  const font = (weight: number, size: number) => (ctx.font = `${weight} ${size}px ${SANS}`)

  ctx.fillStyle = RED
  ctx.fillRect(0, 0, 1200, 675)

  const cx = 325
  const cy = 480
  const r = 330
  const rad = (g: number) => ((g - 5) * 12 - 90) * (Math.PI / 180)
  const sector = (radius: number, from: number, to: number) => {
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, radius, rad(from), rad(to))
    ctx.closePath()
  }
  ctx.fillStyle = DEEP
  sector(r + 20, -0.25, 10.25)
  ctx.fill()
  ctx.fillStyle = '#fff'
  sector(r, 0, 10)
  ctx.fill()
  ctx.strokeStyle = INK
  for (let i = 1; i < 100; i++) {
    const len = i % 10 === 0 ? 28 : i % 5 === 0 ? 20 : 12
    ctx.lineWidth = i % 10 === 0 ? 4 : i % 5 === 0 ? 2.5 : 1.2
    const a = rad(i / 10)
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7))
    ctx.lineTo(cx + Math.cos(a) * (r - 7 - len), cy + Math.sin(a) * (r - 7 - len))
    ctx.stroke()
  }
  ctx.fillStyle = INK
  ctx.textAlign = 'center'
  font(750, 36)
  for (let i = 1; i < 10; i++) {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(((i - 5) * 12 * Math.PI) / 180)
    ctx.fillText(String(i), 0, -(r - 70))
    ctx.restore()
  }
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(((result.exact - 5) * 12 * Math.PI) / 180)
  ctx.fillStyle = RED
  ctx.beginPath()
  ctx.moveTo(-6, -60)
  ctx.lineTo(-1.2, -(r - 10))
  ctx.lineTo(1.2, -(r - 10))
  ctx.lineTo(6, -60)
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = INK
  ctx.beginPath()
  ctx.roundRect(cx - 135, cy - 158, 270, 190, 16)
  ctx.fill()
  ctx.fillStyle = '#fff'
  font(800, 124)
  ctx.fillText(fmt(lang, result.grade), cx, cy - 42)
  font(600, 24)
  ctx.fillText(band, cx, cy + 6)

  font(800, 40)
  ctx.fillText('xpostnote', cx, 578)
  font(500, 20)
  ctx.fillText(`x-algorithm@${SOURCE.commit}, ${day(lang, SOURCE.date, true)}`, cx, 612)

  // The post, as large as it fits, on a piece of paper cut to its size.
  const [x, width, height] = [680, 460, 555]
  let size = 46
  let lines: string[] = []
  for (; size >= 24; size -= 2) {
    font(550, size)
    lines = wrap(ctx, text.trim(), width - 72)
    if (lines.length * size * 1.35 <= height - 72 && lines.every((l) => ctx.measureText(l).width <= width - 72)) break
  }
  const step = size * 1.35
  const room = Math.floor((height - 72) / step)
  if (lines.length > room) lines = [...lines.slice(0, room - 1), `${lines[room - 1]!.replace(/[\s.,;:]+$/, '')}…`]
  const cut = lines.length * step + 64
  const y = (675 - cut) / 2
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.roundRect(x, y, width, cut, 10)
  ctx.fill()
  ctx.textAlign = 'left'
  ctx.fillStyle = INK
  lines.forEach((line, i) => ctx.fillText(line, x + 36, y + 32 + size * 0.98 + i * step, width - 72))

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Canvas export failed'))), 'image/png'))
}
