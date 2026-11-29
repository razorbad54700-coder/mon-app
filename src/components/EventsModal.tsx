import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import Icon from './Icon'

const fmt = (t: number) => new Date(t).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
const inMin = (min: number) => { const d = new Date(Date.now() + min * 60000); d.setSeconds(0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }

export default function EventsModal({ server, me, onClose }: { server: api.ServerInfo; me: api.User; onClose: () => void }) {
  const [list, setList] = useState<api.ServerEvent[] | null>(null)
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [desc, setDesc] = useState('')
  const [when, setWhen] = useState(inMin(60))
  const [chan, setChan] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const load = useCallback(() => { api.listEvents(server.id).then(setList).catch((e) => setErr(e instanceof Error ? e.message : 'Erreur')) }, [server.id])
  useEffect(load, [load])
  const voice = server.channels.filter((c) => c.type === 'voice')

  async function create(e: React.FormEvent) {
    e.preventDefault()
    try {
      await api.createEvent(server.id, { title, description: desc, start: new Date(when).getTime(), channelId: chan || null })
      setAdding(false); setTitle(''); setDesc(''); setErr(null); load()
    } catch (x) { setErr(x instanceof Error ? x.message : 'Erreur') }
  }

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0 }}><Icon name="calendar" size={20} /> Événements</h3>
          <div className="row">
            {server.perms.manage_server && <button className="small" onClick={() => setAdding(!adding)}>{adding ? 'Annuler' : '+ Créer'}</button>}
            <button className="iconbtn" onClick={onClose}><Icon name="x" size={18} /></button>
          </div>
        </div>
        {err && <div className="error" style={{ marginTop: 8 }}>{err}</div>}
        {adding && (
          <form onSubmit={(e) => void create(e)} className="event-form">
            <input placeholder="Titre de l’événement" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
            <textarea rows={2} placeholder="Description (facultatif)" maxLength={500} value={desc} onChange={(e) => setDesc(e.target.value)} />
            <div className="row">
              <input type="datetime-local" value={when} min={inMin(0)} onChange={(e) => setWhen(e.target.value)} required />
              <select value={chan} onChange={(e) => setChan(e.target.value)}><option value="">Sans salon</option>{voice.map((c) => <option key={c.id} value={c.id}>🔊 {c.name}</option>)}</select>
            </div>
            <button>Créer l’événement</button>
          </form>
        )}
        <div className="event-list">
          {list?.length === 0 && <p className="muted" style={{ padding: 16, textAlign: 'center' }}>Aucun événement prévu.{server.perms.manage_server ? ' Crées-en un avec « + Créer ».' : ''}</p>}
          {list?.map((e) => (
            <div key={e.id} className={'event' + (e.start < Date.now() ? ' live' : '')}>
              <div className="event-date">{e.start < Date.now() ? '🔴 En cours' : fmt(e.start)}</div>
              <b>{e.title}</b>
              {e.description && <div className="muted">{e.description}</div>}
              <div className="row" style={{ marginTop: 8 }}>
                <span className="muted small">{e.interested} intéressé{e.interested > 1 ? 's' : ''} · par {e.creatorName}{e.channelId ? ` · 🔊 ${server.channels.find((c) => c.id === e.channelId)?.name ?? ''}` : ''}</span>
                <span className="grow" />
                <button className={'small' + (e.mine ? '' : ' ghost')} onClick={() => void api.toggleInterest(server.id, e.id).then(load)}>{e.mine ? '★ Intéressé' : '☆ Ça m’intéresse'}</button>
                {(e.creator === me.id || server.perms.manage_server) && <button className="small danger" onClick={() => void api.deleteEvent(server.id, e.id).then(load)}>Supprimer</button>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
