import { useEffect, useId, useRef, useState, type ClipboardEvent, type DragEvent, type ReactNode } from 'react'
import type { Copy } from '../copy'
import type { Span } from '../engine/features'
import type { Audience, Signal } from '../engine/score'
import { ACCEPT, MAX_MEDIA, readFile, type Attachment } from './media'

const AUDIENCES: Audience[] = ['out', 'in', 'mutual']

/** The text again, with every span a rule complained about wrapped in a mark. */
function marked(text: string, signals: Signal[]): ReactNode[] {
  const spans = signals
    .filter((s) => s.tone === 'bad')
    .flatMap((s) => s.spans ?? [])
    .sort((a, b) => a[0] - b[0])
    .reduce<Span[]>((merged, [from, to]) => {
      const last = merged.at(-1)
      if (last && from <= last[1]) last[1] = Math.max(last[1], to)
      else merged.push([from, to])
      return merged
    }, [])
  const out: ReactNode[] = []
  let at = 0
  for (const [from, to] of spans) {
    out.push(text.slice(at, from), <mark key={from}>{text.slice(from, to)}</mark>)
    at = to
  }
  out.push(text.slice(at), '\n')
  return out
}

interface Props {
  t: Copy
  text: string
  onText: (text: string) => void
  isExample: boolean
  media: Attachment[]
  onMedia: (media: Attachment[]) => void
  audience: Audience
  onAudience: (audience: Audience) => void
  length: number
  signals: Signal[]
  canUndo: boolean
  onUndo: () => void
  onSave: () => void
  children?: ReactNode
}

export function Composer(props: Props) {
  const { t, text, onText, isExample, media, onMedia, audience, onAudience, length, signals, canUndo, onUndo, onSave, children } = props
  const id = useId()
  const area = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [failed, setFailed] = useState(false)

  // Several files can finish loading out of order, so always add to the latest list.
  const latest = useRef(media)
  useEffect(() => void (latest.current = media), [media])

  const addFiles = async (files: Iterable<File>) => {
    const room = MAX_MEDIA - latest.current.length
    const results = await Promise.allSettled([...files].slice(0, Math.max(room, 0)).map(readFile))
    const good = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
    setFailed(good.length < results.length)
    if (good.length) onMedia([...latest.current, ...good].slice(0, MAX_MEDIA))
  }

  const onPaste = (event: ClipboardEvent) => {
    const files = [...event.clipboardData.files]
    if (!files.length) return
    // Copying from a page can carry both; keep the default text paste in that case.
    if (!event.clipboardData.getData('text')) event.preventDefault()
    void addFiles(files)
  }

  const onDrop = (event: DragEvent) => {
    if (!event.dataTransfer.files.length) return
    event.preventDefault()
    setDragging(false)
    void addFiles(event.dataTransfer.files)
  }

  return (
    <div
      className={dragging ? 'composer dragging' : 'composer'}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDragging(false)}
      onDrop={onDrop}
      onPaste={onPaste}
    >
      <div className="composer-top">
        <label htmlFor={`${id}-text`}>{t.composer.label}</label>
        {isExample && <span className="example">{t.composer.example}</span>}
        <span className="composer-actions">
          {canUndo && <button type="button" className="quiet" onClick={onUndo}>{t.composer.undo}</button>}
          {text && !isExample && <button type="button" className="quiet" onClick={onSave}>{t.composer.save}</button>}
          {(text || media.length > 0) && (
            <button
              type="button"
              className="quiet"
              onClick={() => {
                onText('')
                onMedia([])
                area.current?.focus()
              }}
            >
              {t.composer.clear}
            </button>
          )}
        </span>
      </div>

      <div className="paper">
        <div className="paper-marks" aria-hidden="true">{marked(text, signals)}</div>
        <textarea
          id={`${id}-text`}
          ref={area}
          value={text}
          placeholder={t.composer.placeholder}
          spellCheck
          onChange={(e) => onText(e.target.value.normalize('NFC'))}
          onFocus={(e) => isExample && e.target.select()}
        />
      </div>

      {media.length > 0 && (
        <ul className="media">
          {media.map((m, i) => (
            <li key={m.url}>
              {m.kind === 'video' ? <video src={m.url} muted playsInline loop autoPlay /> : <img src={m.url} alt="" />}
              <span>{m.width} × {m.height}</span>
              <button type="button" aria-label={t.composer.remove} onClick={() => onMedia(media.filter((_, j) => j !== i))}>
                <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" /></svg>
              </button>
            </li>
          ))}
        </ul>
      )}
      {failed && <p className="failed" role="alert">{t.composer.badFile}</p>}

      <div className="composer-bar">
        <button type="button" className="attach" onClick={() => picker.current?.click()} disabled={media.length >= MAX_MEDIA}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9.5h.01" /></svg>
          {t.composer.addMedia}
        </button>
        <input
          ref={picker}
          type="file"
          accept={ACCEPT}
          multiple
          hidden
          onChange={(e) => {
            void addFiles(e.target.files ?? [])
            e.target.value = ''
          }}
        />
        <fieldset className="audience">
          <legend className="sr">{t.composer.audience}</legend>
          {AUDIENCES.map((key) => (
            <label key={key}>
              <input type="radio" name={`${id}-audience`} checked={audience === key} onChange={() => onAudience(key)} />
              <span>{t.composer.audiences[key]}</span>
            </label>
          ))}
        </fieldset>
        <span className={length > 280 ? 'count over' : 'count'} aria-label={t.composer.chars(length)}>{length}/280</span>
      </div>

      {children}
      {dragging && <div className="drop-hint">{t.composer.drop}</div>}
    </div>
  )
}
