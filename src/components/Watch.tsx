// Regarder une vidéo YouTube ensemble dans un salon vocal (lecture, pause et position synchronisées).
import { useEffect, useRef, useState } from 'react'
import * as api from '../lib/api'
import { subscribe } from '../lib/events'

type YTPlayer = {
  loadVideoById: (o: { videoId: string; startSeconds?: number }) => void
  getCurrentTime: () => number; getVideoData: () => { video_id?: string }
  seekTo: (s: number, allow: boolean) => void; playVideo: () => void; pauseVideo: () => void; getPlayerState: () => number; destroy: () => void
}
type YTNS = { Player: new (el: HTMLElement, o: Record<string, unknown>) => YTPlayer }
declare global { interface Window { YT?: YTNS; onYouTubeIframeAPIReady?: () => void } }

let apiLoading: Promise<YTNS> | null = null
function loadYT(): Promise<YTNS> {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT)
  if (!apiLoading) {
    apiLoading = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady
      window.onYouTubeIframeAPIReady = () => { prev?.(); if (window.YT) resolve(window.YT) }
      const s = document.createElement('script')
      s.src = 'https://www.youtube.com/iframe_api'
      s.onerror = () => { apiLoading = null; reject(new Error('YouTube injoignable')) }
      document.head.appendChild(s)
    })
  }
  return apiLoading
}

export function youtubeId(input: string): string | null {
  const t = input.trim()
  if (/^[\w-]{11}$/.test(t)) return t
  try {
    const u = new URL(t)
    if (u.hostname === 'youtu.be') return /^[\w-]{11}$/.test(u.pathname.slice(1, 12)) ? u.pathname.slice(1, 12) : null
    if (/(^|\.)youtube(-nocookie)?\.com$/.test(u.hostname)) {
      const v = u.searchParams.get('v')
      if (v && /^[\w-]{11}$/.test(v)) return v
      const m = /^\/(?:shorts|embed|live)\/([\w-]{11})/.exec(u.pathname)
      if (m) return m[1]
    }
  } catch { /* pas une adresse */ }
  return null
}

export default function Watch({ channelId, onClose }: { channelId: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const player = useRef<YTPlayer | null>(null)
  const want = useRef<api.WatchState | null>(null)
  const applying = useRef(0)
  const [st, setSt] = useState<api.WatchState | null>(null)
  const [url, setUrl] = useState('')
  const [err, setErr] = useState('')
  const [ready, setReady] = useState(false)

  const quiet = () => { applying.current = Date.now() + 1200 }
  const isQuiet = () => Date.now() < applying.current

  function apply(s: api.WatchState | null) {
    want.current = s
    const p = player.current
    if (!p || !s) return
    quiet()
    if (p.getVideoData().video_id !== s.videoId) { p.loadVideoById({ videoId: s.videoId, startSeconds: s.t }); if (!s.playing) window.setTimeout(() => p.pauseVideo(), 600); return }
    if (Math.abs(p.getCurrentTime() - s.t) > 1.5) p.seekTo(s.t, true)
    if (s.playing) p.playVideo(); else p.pauseVideo()
  }

  useEffect(() => {
    let alive = true
    api.getWatch().then((r) => { if (alive) setSt(r) }).catch(() => {})
    const off = subscribe((type, data) => {
      if (type !== 'watch') return
      const d = data as { channelId: string; state: api.WatchState | null }
      if (d.channelId !== channelId) return
      setSt(d.state)
      if (!d.state) onClose()
    })
    return () => { alive = false; off() }
  }, [channelId]) // eslint-disable-line react-hooks/exhaustive-deps

  // création du lecteur dès qu'une vidéo existe
  useEffect(() => {
    if (!st || player.current || !box.current) return
    let dead = false
    loadYT().then((YT) => {
      if (dead || !box.current) return
      const holder = document.createElement('div')
      box.current.appendChild(holder)
      player.current = new YT.Player(holder, {
        videoId: st.videoId, width: '100%', height: '100%', playerVars: { rel: 0, playsinline: 1, origin: location.protocol.startsWith('http') ? location.origin : undefined },
        events: {
          onReady: () => { setReady(true); apply(want.current ?? st) },
          onStateChange: (e: { data: number }) => {
            const p = player.current
            if (!p || isQuiet()) return
            if (e.data === 1) void api.watchDo('play', p.getCurrentTime()).catch(() => {})
            else if (e.data === 2) void api.watchDo('pause', p.getCurrentTime()).catch(() => {})
          },
          onError: () => setErr("Cette vidéo ne peut pas être lue ici (intégration refusée par son auteur ou YouTube injoignable)."),
        },
      })
    }).catch((e) => setErr(e instanceof Error ? e.message : 'Erreur'))
    return () => { dead = true }
  }, [st?.videoId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (st) apply(st) }, [st]) // eslint-disable-line react-hooks/exhaustive-deps

  // un saut de position fait par quelqu'un dans le lecteur est partagé
  useEffect(() => {
    if (!ready) return
    let last = 0
    const iv = window.setInterval(() => {
      const p = player.current
      const w = want.current
      if (!p || !w || isQuiet()) { last = p ? p.getCurrentTime() : 0; return }
      const now = p.getCurrentTime()
      if (Math.abs(now - last - 1) > 2.5 && p.getPlayerState() !== 3) void api.watchDo('seek', now).catch(() => {})
      last = now
    }, 1000)
    return () => window.clearInterval(iv)
  }, [ready])

  useEffect(() => () => { try { player.current?.destroy() } catch { /* déjà détruit */ } player.current = null }, [])

  async function launch() {
    setErr('')
    const id = youtubeId(url)
    if (!id) return setErr('Colle un lien YouTube (ex : https://youtu.be/…).')
    try { setSt(await api.watchLoad(id)); setUrl('') } catch (e) { setErr(e instanceof Error ? e.message : 'Erreur') }
  }

  return (
    <div className="watch">
      <div className="row" style={{ gap: 6, alignItems: 'center' }}>
        <b>📺 Regarder ensemble</b>
        <input style={{ flex: 1 }} placeholder="Colle un lien YouTube" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void launch() }} />
        <button onClick={() => void launch()} disabled={!url.trim()}>Lancer</button>
        {st && <button className="ghost" onClick={() => void api.watchDo('stop').catch(() => {})}>Arrêter pour tous</button>}
        <button className="ghost" onClick={onClose}>Réduire</button>
      </div>
      {st && <small className="muted">Tout le monde dans le salon contrôle la lecture. Dernière action : {st.by || '—'}</small>}
      {err && <div className="error">{err}</div>}
      <div className="watch-box" ref={box} style={{ display: st ? 'block' : 'none' }} />
    </div>
  )
}
