// Outils du champ de message : sondage, message vocal, envoi programmé, jeux, rappels.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Arcade from './arcade/Arcade'
import * as api from '../lib/api'
import Icon from './Icon'
import { startRecording, type Recorder, type Recording } from '../lib/recorder'

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Erreur')
const fmtDate = (t: number) => new Date(t).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
// <input type="datetime-local"> attend « AAAA-MM-JJThh:mm » dans l'heure locale
const localInput = (t: number) => { const d = new Date(t - new Date(t).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16) }

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  // Rendue dans <body> : dans le panneau de discussion d'un salon vocal (étroit, avec ses propres couches), la fenêtre était coupée.
  return createPortal(
    <div className="overlay" onMouseDown={onClose}>
      <div className="modal sm" onMouseDown={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        {children}
      </div>
    </div>,
    document.body,
  )
}

// ---------- Sondage ----------
function PollModal({ channelId, onClose, onDone }: { channelId: string; onClose: () => void; onDone: (m: api.Message) => void }) {
  const [q, setQ] = useState('')
  const [opts, setOpts] = useState(['', ''])
  const [multi, setMulti] = useState(false)
  const [hours, setHours] = useState(24)
  const [err, setErr] = useState('')
  async function go() {
    try { onDone(await api.createPoll(channelId, q, opts.filter((o) => o.trim()), multi, hours)); onClose() } catch (e) { setErr(errMsg(e)) }
  }
  return (
    <Modal title="📊 Nouveau sondage" onClose={onClose}>
      <input autoFocus placeholder="Ta question" maxLength={200} value={q} onChange={(e) => setQ(e.target.value)} />
      {opts.map((o, i) => <input key={i} style={{ marginTop: 6 }} placeholder={`Choix ${i + 1}`} maxLength={80} value={o} onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))} />)}
      {opts.length < 10 && <button type="button" className="small ghost" style={{ marginTop: 6 }} onClick={() => setOpts([...opts, ''])}>+ Ajouter un choix</button>}
      <label className="perm" style={{ marginTop: 10 }}><input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} /><span>Autoriser plusieurs réponses</span></label>
      <label>Durée</label>
      <select value={hours} onChange={(e) => setHours(Number(e.target.value))}>
        <option value={1}>1 heure</option><option value={24}>24 heures</option><option value={72}>3 jours</option><option value={168}>7 jours</option><option value={0}>Sans fin</option>
      </select>
      {err && <div className="error">{err}</div>}
      <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}><button className="ghost" onClick={onClose}>Annuler</button><button onClick={() => void go()}>Publier</button></div>
    </Modal>
  )
}

// ---------- Recherche de joueurs ----------
function LfgModal({ channelId, onClose, onDone }: { channelId: string; onClose: () => void; onDone: (m: api.Message) => void }) {
  const [game, setGame] = useState('')
  const [slots, setSlots] = useState(4)
  const [note, setNote] = useState('')
  const [minutes, setMinutes] = useState(120)
  const [err, setErr] = useState('')
  async function go() {
    try { onDone(await api.createLfg(channelId, game, slots, note, minutes)); onClose() } catch (e) { setErr(errMsg(e)) }
  }
  return (
    <Modal title="🎮 Chercher des joueurs" onClose={onClose}>
      <input autoFocus placeholder="Quel jeu ? (ex : Minecraft)" maxLength={60} value={game} onChange={(e) => setGame(e.target.value)} />
      <input style={{ marginTop: 6 }} placeholder="Précision (facultatif) : niveau, heure, ambiance…" maxLength={140} value={note} onChange={(e) => setNote(e.target.value)} />
      <label>Nombre de places (toi compris)</label>
      <input type="number" min={2} max={20} value={slots} onChange={(e) => setSlots(Number(e.target.value))} />
      <label>L'annonce reste ouverte</label>
      <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
        <option value={30}>30 minutes</option><option value={60}>1 heure</option><option value={120}>2 heures</option><option value={360}>6 heures</option><option value={1440}>24 heures</option>
      </select>
      {err && <div className="error">{err}</div>}
      <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}><button className="ghost" onClick={onClose}>Annuler</button><button disabled={!game.trim()} onClick={() => void go()}>Publier</button></div>
    </Modal>
  )
}

// ---------- Envoi programmé ----------
function ScheduleModal({ channelId, text, onClose, notice }: { channelId: string; text: string; onClose: () => void; notice: (s: string) => void }) {
  const [msg, setMsg] = useState(text)
  const [when, setWhen] = useState(localInput(Date.now() + 3600e3))
  const [err, setErr] = useState('')
  async function go() {
    try { await api.addScheduled(channelId, msg, new Date(when).getTime()); notice(`⏱ Message programmé pour le ${fmtDate(new Date(when).getTime())}`); onClose() } catch (e) { setErr(errMsg(e)) }
  }
  return (
    <Modal title="⏱ Programmer un message" onClose={onClose}>
      <textarea autoFocus rows={3} placeholder="Ton message" value={msg} onChange={(e) => setMsg(e.target.value)} />
      <label>Envoyer le</label>
      <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
      <div className="muted" style={{ marginTop: 6 }}>Il part tout seul, même si tu fermes l&apos;appli (tant que le serveur est allumé).</div>
      {err && <div className="error">{err}</div>}
      <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}><button className="ghost" onClick={onClose}>Annuler</button><button disabled={!msg.trim()} onClick={() => void go()}>Programmer</button></div>
    </Modal>
  )
}

// ---------- Jeux ----------
function GameModal({ channelId, members, me, onClose, onDone, notice }: { channelId: string; members: api.Member[]; me: string; onClose: () => void; onDone: (m: api.Message) => void; notice: (s: string) => void }) {
  const [who, setWho] = useState('')
  const [err, setErr] = useState('')
  const others = members.filter((m) => m.id !== me)
  async function start(cmd: string) {
    try {
      const r = await api.sendMessageEx(channelId, cmd, null)
      if (r.message) onDone(r.message)
      if (r.notice) notice(r.notice)
      onClose()
    } catch (e) { setErr(errMsg(e)) }
  }
  return (
    <Modal title="Jeux rapides" onClose={onClose}>
      <div className="muted" style={{ marginBottom: 8 }}>Les victoires rapportent des pièces (100 🪙 max par jour avec les jeux).</div>
      <button style={{ width: '100%' }} onClick={() => void start('/quiz')}>🧠 Lancer un quiz (le plus rapide gagne)</button>
      <label>Défier quelqu&apos;un</label>
      <select value={who} onChange={(e) => setWho(e.target.value)}>
        <option value="">— choisis un membre —</option>
        {others.map((m) => <option key={m.id} value={m.id}>{api.displayName(m)}</option>)}
      </select>
      <div className="row" style={{ marginTop: 8 }}>
        <button className="ghost" disabled={!who} onClick={() => void start(`/morpion <@${who}>`)}>⭕ Morpion</button>
        <button className="ghost" disabled={!who} onClick={() => void start(`/pfc <@${who}>`)}>✊ Pierre-feuille-ciseaux</button>
      </div>
      {err && <div className="error">{err}</div>}
      <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}><button className="ghost" onClick={onClose}>Fermer</button></div>
    </Modal>
  )
}

// ---------- Mes rappels et messages programmés ----------
function ListModal({ onClose }: { onClose: () => void }) {
  const [rem, setRem] = useState<api.Reminder[]>([])
  const [sch, setSch] = useState<api.Scheduled[]>([])
  const [err, setErr] = useState('')
  const load = () => { void api.listReminders().then(setRem).catch((e) => setErr(errMsg(e))); void api.listScheduled().then(setSch).catch(() => undefined) }
  useEffect(load, [])
  return (
    <Modal title="⏰ Mes rappels et envois programmés" onClose={onClose}>
      <b>Rappels</b>
      {rem.length === 0 && <div className="muted">Aucun rappel. Astuce : survole un message et clique sur la cloche, ou écris /rappel 10m quelque chose.</div>}
      {rem.map((r) => <div key={r.id} className="urow"><span className="ellipsis" style={{ flex: 1 }}>{fmtDate(r.at)} — {r.text}</span><button className="small danger" onClick={() => void api.deleteReminder(r.id).then(load)}>×</button></div>)}
      <b style={{ display: 'block', marginTop: 12 }}>Messages programmés</b>
      {sch.length === 0 && <div className="muted">Aucun message programmé.</div>}
      {sch.map((r) => <div key={r.id} className="urow"><span className="ellipsis" style={{ flex: 1 }}>{fmtDate(r.at)} — {r.content}</span><button className="small danger" onClick={() => void api.deleteScheduled(r.id).then(load)}>×</button></div>)}
      {err && <div className="error">{err}</div>}
      <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}><button className="ghost" onClick={onClose}>Fermer</button></div>
    </Modal>
  )
}

// ---------- Menu « + » du champ de message ----------
export function ComposerMenu({ channelId, members, me, text, onMessage, notice, onVoice }: {
  channelId: string; members: api.Member[]; me: string; text: string
  onMessage: (m: api.Message) => void; notice: (s: string) => void; onVoice: () => void
}) {
  const [open, setOpen] = useState(false)
  const [modal, setModal] = useState<null | 'poll' | 'schedule' | 'game' | 'list' | 'arcade' | 'lfg'>(null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  const item = (icon: string, label: string, fn: () => void) => <button type="button" onClick={() => { setOpen(false); fn() }}><Icon name={icon} size={18} /> {label}</button>
  return (
    <div className="cmenu-wrap" ref={ref}>
      <button type="button" className="iconbtn" title="Sondage, vocal, jeux, programmer…" onClick={() => setOpen((x) => !x)}><Icon name="more" size={22} /></button>
      {open && (
        <div className="cmenu">
          {item('grid', 'Sondage', () => setModal('poll'))}
          {item('gamepad', 'Chercher des joueurs', () => setModal('lfg'))}
          {item('mic', 'Message vocal', onVoice)}
          {item('gamepad', 'Salle de jeux', () => setModal('arcade'))}
          {item('gamepad', 'Jeux rapides (message)', () => setModal('game'))}
          {item('calendar', 'Programmer ce message', () => setModal('schedule'))}
          {item('bell', 'Mes rappels / programmés', () => setModal('list'))}
          <div className="muted cmenu-hint">Commandes : /aide</div>
        </div>
      )}
      {modal === 'lfg' && <LfgModal channelId={channelId} onClose={() => setModal(null)} onDone={onMessage} />}
      {modal === 'poll' && <PollModal channelId={channelId} onClose={() => setModal(null)} onDone={onMessage} />}
      {modal === 'schedule' && <ScheduleModal channelId={channelId} text={text} onClose={() => setModal(null)} notice={notice} />}
      {modal === 'game' && <GameModal channelId={channelId} members={members} me={me} onClose={() => setModal(null)} onDone={onMessage} notice={notice} />}
      {modal === 'arcade' && <Arcade channelId={channelId} meId={me} onClose={() => setModal(null)} />}
      {modal === 'list' && <ListModal onClose={() => setModal(null)} />}
    </div>
  )
}

// ---------- Barre d'enregistrement d'un vocal ----------
export function VoiceRecorderBar({ onSend, onCancel }: { onSend: (r: Recording) => Promise<void>; onCancel: () => void }) {
  const rec = useRef<Recorder | null>(null)
  const [secs, setSecs] = useState(0)
  const [lvl, setLvl] = useState(0)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    const t0 = Date.now()
    startRecording(() => void finish()).then((r) => { if (live) rec.current = r; else r.cancel() }).catch(() => { if (live) setErr('Micro refusé ou introuvable.') })
    const iv = window.setInterval(() => { setSecs((Date.now() - t0) / 1000); setLvl(rec.current?.level() ?? 0) }, 80)
    return () => { live = false; window.clearInterval(iv); rec.current?.cancel() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  async function finish() {
    const r = rec.current
    if (!r || busy) return
    setBusy(true)
    try { const out = await r.stop(); rec.current = null; await onSend(out) } catch (e) { setErr(errMsg(e)); setBusy(false) }
  }
  return (
    <div className="recbar">
      <span className="rec-dot" />
      <span>{Math.floor(secs / 60)}:{String(Math.floor(secs) % 60).padStart(2, '0')}</span>
      <div className="rec-level"><i style={{ width: Math.round(lvl * 100) + '%' }} /></div>
      {err && <span className="error">{err}</span>}
      <button type="button" className="small ghost" onClick={onCancel}>Annuler</button>
      <button type="button" className="small" disabled={busy || secs < 0.6} onClick={() => void finish()}>{busy ? 'Envoi…' : 'Envoyer'}</button>
    </div>
  )
}
