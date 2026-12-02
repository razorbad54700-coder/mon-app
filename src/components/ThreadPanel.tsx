// Panneau d'un fil de discussion (réponses regroupées sous un message).
import { useEffect, useRef, useState } from 'react'
import * as api from '../lib/api'
import { subscribe } from '../lib/events'
import Avatar from './Avatar'
import Icon from './Icon'
import { fxClass, styleOf } from '../lib/nameStyle'
import { AudioNote } from './MessageExtras'

export default function ThreadPanel({ channelId, root, me, canWrite, renderText, onClose }: {
  channelId: string; root: api.Message; me: api.User; canWrite: boolean
  renderText: (t: string) => React.ReactNode; onClose: () => void
}) {
  const [rootMsg, setRootMsg] = useState(root)
  const [list, setList] = useState<api.Message[]>([])
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [sending, setSending] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let live = true
    api.getThread(channelId, root.id).then((r) => { if (live) { setRootMsg(r.root); setList(r.messages) } }).catch((e) => setErr(e instanceof Error ? e.message : 'Erreur'))
    const off = subscribe((type, data) => {
      if (!data || data.channelId !== channelId) return
      if (type === 'message' && data.thread === root.id) { const m = api.fixMessage(data as api.Message); setList((p) => (p.some((x) => x.id === m.id) ? p : [...p, m])) }
      else if (type === 'message_deleted') setList((p) => p.filter((x) => x.id !== data.id))
      else if (type === 'message_edited' && data.thread === root.id) { const m = api.fixMessage(data as api.Message); setList((p) => p.map((x) => (x.id === m.id ? m : x))) }
    })
    return () => { live = false; off() }
  }, [channelId, root.id])
  useEffect(() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight }, [list])
  async function send() {
    const t = text.trim()
    if (!t || sending) return
    setSending(true)
    try {
      const r = await api.sendMessageEx(channelId, t, null, null, null, root.id)
      if (r.message) setList((p) => (p.some((x) => x.id === r.message!.id) ? p : [...p, r.message!]))
      setText('')
      setErr('')
    } catch (e) { setErr(e instanceof Error ? e.message : 'Erreur') }
    setSending(false)
  }
  const line = (m: api.Message) => (
    <div key={m.id} className="th-msg">
      <Avatar url={m.author.avatar_url} name={m.author.username} size={28} frame={m.author.frame} />
      <div style={{ minWidth: 0 }}>
        <div><span className={fxClass(m.author.name_fx)} style={styleOf(m.author, m.author.role_color)}>{api.displayName(m.author)}</span> <span className="muted">{new Date(m.created).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span></div>
        {m.content && <div className="msg-text">{renderText(m.content)}</div>}
        {m.audio_url && <AudioNote url={m.audio_url} wave={m.wave} dur={m.dur} />}
      </div>
    </div>
  )
  return (
    <div className="sidepanel thread">
      <div className="row" style={{ justifyContent: 'space-between' }}><b>🧵 Fil de discussion</b><button className="iconbtn" onClick={onClose}><Icon name="x" size={18} /></button></div>
      <div className="th-root">{line(rootMsg)}</div>
      <div className="th-list" ref={box}>
        {list.length === 0 && <div className="muted">Aucune réponse pour l&apos;instant.</div>}
        {list.map(line)}
      </div>
      {err && <div className="error">{err}</div>}
      {canWrite && me && (
        <div className="row th-compose">
          <textarea rows={1} placeholder="Répondre dans le fil…" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }} />
          <button className="small" disabled={sending || !text.trim()} onClick={() => void send()}>Envoyer</button>
        </div>
      )}
    </div>
  )
}
