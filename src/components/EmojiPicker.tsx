import { useEffect, useMemo, useRef, useState } from 'react'
import * as api from '../lib/api'
import { EMOJI_CATS } from '../lib/emojiData'
import Icon from './Icon'

const TONES = ['', '\u{1F3FB}', '\u{1F3FC}', '\u{1F3FD}', '\u{1F3FE}', '\u{1F3FF}']
const K_RECENT = 'monapp.emoji.recent'
const K_TONE = 'monapp.emoji.tone'

const load = (k: string, d: string) => {
  try { return localStorage.getItem(k) ?? d } catch { return d }
}
const store = (k: string, v: string) => {
  try { localStorage.setItem(k, v) } catch { /* ignore */ }
}

// Vérifie que l'appareil sait dessiner l'emoji (sinon on verrait un carré vide)
const cache = new Map<string, boolean>()
let ctx: CanvasRenderingContext2D | null | undefined
function canDraw(e: string): boolean {
  const hit = cache.get(e)
  if (hit !== undefined) return hit
  if (ctx === undefined) {
    try { ctx = document.createElement('canvas').getContext('2d') } catch { ctx = null }
    if (ctx) ctx.font = '32px sans-serif'
  }
  if (!ctx) return true
  const w = ctx.measureText(e).width
  const tofu = ctx.measureText('\u{10FFFE}').width
  // un emoji non géré s'affiche en plusieurs carrés : largeur ≈ nombre de composants × carré
  const parts = [...e].filter((c) => c !== '️' && c !== '‍').length
  const ok = w > 0 && !(Math.abs(w - tofu * parts) < 0.5 && parts >= 1 && Math.abs(w - tofu) < 0.5)
  cache.set(e, ok)
  return ok
}

export default function EmojiPicker({
  onEmoji, onGif, allowGif = true, onClose,
}: { onEmoji: (e: string) => void; onGif?: (url: string) => void; allowGif?: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<'emoji' | 'gif'>('emoji')
  const [q, setQ] = useState('')
  const [tone, setTone] = useState(Number(load(K_TONE, '0')) || 0)
  const [recent, setRecent] = useState<string[]>(() => {
    try { return JSON.parse(load(K_RECENT, '[]')) as string[] } catch { return [] }
  })
  const [gifs, setGifs] = useState<api.Gif[] | null>(null)
  const [gifOn, setGifOn] = useState(true)
  const [gifErr, setGifErr] = useState<string | null>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const h = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) onClose() }
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    const t = setTimeout(() => document.addEventListener('mousedown', h), 0)
    document.addEventListener('keydown', k)
    return () => { clearTimeout(t); document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k) }
  }, [onClose])

  // GIFs : recherche avec un petit délai
  useEffect(() => {
    if (tab !== 'gif') return
    setGifErr(null)
    const t = setTimeout(() => {
      api.searchGifs(q.trim()).then((r) => { setGifOn(r.enabled); setGifs(r.gifs) }).catch((e) => { setGifErr(e instanceof Error ? e.message : 'Erreur'); setGifs([]) })
    }, q ? 350 : 0)
    return () => clearTimeout(t)
  }, [tab, q])

  const withTone = (e: string, can: 0 | 1) => {
    if (!can || !tone) return e
    // la teinte se place juste après le 1er caractère (avant un éventuel ️)
    const [first, ...rest] = [...e]
    return first + TONES[tone] + rest.filter((c) => c !== '️').join('')
  }

  const needle = q.trim().toLowerCase()
  const cats = useMemo(() => {
    const out = EMOJI_CATS.map((c) => ({
      ...c,
      list: c.list.filter((x) => (!needle || x[1].includes(needle)) && canDraw(x[0])),
    })).filter((c) => c.list.length)
    return out
  }, [needle])

  function pick(e: string) {
    const next = [e, ...recent.filter((x) => x !== e)].slice(0, 24)
    setRecent(next)
    store(K_RECENT, JSON.stringify(next))
    onEmoji(e)
  }
  const jump = (id: string) => scroller.current?.querySelector(`[data-cat="${id}"]`)?.scrollIntoView({ block: 'start' })

  return (
    <div className="picker" ref={boxRef}>
      <div className="picker-top">
        <div className="picker-tabs">
          <button type="button" className={tab === 'emoji' ? 'on' : ''} onClick={() => setTab('emoji')}>Emojis</button>
          {allowGif && onGif && <button type="button" className={tab === 'gif' ? 'on' : ''} onClick={() => setTab('gif')}>GIFs</button>}
        </div>
        <div className="picker-search">
          <Icon name="search" size={16} />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === 'gif' ? 'Rechercher un GIF…' : 'Rechercher un emoji (ex : coeur, chat, rire)…'} />
        </div>
      </div>

      {tab === 'emoji' ? (
        <>
          <div className="picker-cats">
            {recent.length > 0 && <button type="button" title="Récents" onClick={() => jump('recent')}>🕘</button>}
            {EMOJI_CATS.map((c) => <button type="button" key={c.id} title={c.label} onClick={() => jump(c.id)}>{c.icon}</button>)}
          </div>
          <div className="picker-body" ref={scroller}>
            {!needle && recent.length > 0 && (
              <div data-cat="recent">
                <div className="picker-label">Récents</div>
                <div className="picker-grid">{recent.map((e) => <button type="button" key={e} onClick={() => pick(e)}>{e}</button>)}</div>
              </div>
            )}
            {cats.map((c) => (
              <div key={c.id} data-cat={c.id}>
                <div className="picker-label">{c.label}</div>
                <div className="picker-grid">
                  {c.list.map((x) => {
                    const e = withTone(x[0], x[2])
                    return <button type="button" key={x[0]} title={x[1]} onClick={() => pick(e)}>{e}</button>
                  })}
                </div>
              </div>
            ))}
            {cats.length === 0 && <div className="muted" style={{ padding: 16 }}>Aucun emoji trouvé.</div>}
          </div>
          <div className="picker-foot">
            <span className="muted">Teinte de peau</span>
            {TONES.map((t, i) => (
              <button type="button" key={i} className={'tone' + (tone === i ? ' on' : '')} onClick={() => { setTone(i); store(K_TONE, String(i)) }}>{'👋' + t}</button>
            ))}
          </div>
        </>
      ) : (
        <div className="picker-body gifs">
          {!gifOn && (
            <div className="muted" style={{ padding: 16 }}>
              Les GIFs ne sont pas encore activés sur ton serveur. Pour les activer : crée une clé gratuite sur developers.giphy.com, puis ajoute <code>&quot;giphyKey&quot;: &quot;TA_CLE&quot;</code> dans <code>serveur/data/config.json</code> et relance le serveur.
            </div>
          )}
          {gifErr && <div className="error" style={{ padding: 12 }}>{gifErr}</div>}
          {gifOn && gifs === null && <div className="muted" style={{ padding: 16 }}>Chargement…</div>}
          {gifOn && gifs && gifs.length === 0 && !gifErr && <div className="muted" style={{ padding: 16 }}>Aucun GIF trouvé.</div>}
          <div className="gif-grid">
            {gifs?.map((g) => (
              <button type="button" key={g.id} onClick={() => onGif?.(g.url)}>
                <img src={g.preview} alt="" loading="lazy" />
              </button>
            ))}
          </div>
          {gifOn && <div className="muted" style={{ fontSize: 11, padding: 6 }}>Propulsé par GIPHY</div>}
        </div>
      )}
    </div>
  )
}
