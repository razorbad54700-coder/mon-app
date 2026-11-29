import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import * as api from '../lib/api'
import { useAuth } from '../lib/auth'
import { askText } from '../lib/dialog'

type Tab = 'overview' | 'users' | 'servers' | 'reports' | 'announce'

const fmtUp = (s: number) => `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`

export default function AdminPage() {
  const { profile } = useAuth()
  const [tab, setTab] = useState<Tab>('overview')
  const [ov, setOv] = useState<api.AdminOverview | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const say = useCallback((ok: boolean, text: string) => setMsg({ ok, text }), [])
  const fail = useCallback((e: unknown) => say(false, e instanceof Error ? e.message : 'Erreur'), [say])

  useEffect(() => { api.adminOverview().then(setOv).catch(fail) }, [fail])
  if (!profile?.founder) return <Navigate to="/" replace />

  return (
    <div className="center" style={{ alignItems: 'start' }}>
      <div className="card wide admin">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h1 style={{ margin: 0 }}>👑 Panneau du Fondateur</h1>
          <Link to="/"><button className="ghost small">Retour</button></Link>
        </div>
        <div className="tabs">
          {([['overview', '📊 Aperçu'], ['users', '👥 Joueurs'], ['servers', '🏰 Serveurs'], ['reports', ov?.reports ? `🚩 Signalements (${ov.reports})` : '🚩 Signalements'], ['announce', '📢 Annonce']] as [Tab, string][]).map(([id, l]) => (
            <button key={id} className={tab === id ? 'on' : 'ghost'} onClick={() => { setTab(id); setMsg(null) }}>{l}</button>
          ))}
        </div>
        {msg && <p className={msg.ok ? 'ok' : 'error'} onClick={() => setMsg(null)}>{msg.text}</p>}
        {tab === 'overview' && ov && (
          <>
            <div className="stats">
              <div className="stat"><b>{ov.users}</b>comptes</div>
              <div className="stat"><b>{ov.online}</b>en ligne</div>
              <div className="stat"><b>{ov.servers}</b>serveurs</div>
              <div className="stat"><b>{ov.messages}</b>messages</div>
              <div className="stat"><b>{ov.voiceNow}</b>en vocal</div>
              <div className="stat"><b>{fmtUp(ov.uptimeSec)}</b>serveur allumé</div>
              <div className="stat"><b>{ov.reports ?? 0}</b>signalements</div>
            </div>
            <p className="muted">Code d’inscription : <b>{ov.signupCode ?? 'aucun'}</b></p>
            <p className="muted">Tu as toutes les permissions sur tous les serveurs où tu es entré, la boutique est gratuite pour toi, et personne ne peut te bannir, exclure ou mettre en pause.</p>
          </>
        )}
        {tab === 'users' && ov && <Users ov={ov} say={say} fail={fail} />}
        {tab === 'servers' && <Servers say={say} fail={fail} />}
        {tab === 'reports' && <Reports say={say} fail={fail} onCount={(n) => setOv((o) => (o ? { ...o, reports: n } : o))} />}
        {tab === 'announce' && <Announce say={say} fail={fail} />}
      </div>
    </div>
  )
}

type P = { say: (ok: boolean, t: string) => void; fail: (e: unknown) => void }

function Users({ ov, say, fail }: P & { ov: api.AdminOverview }) {
  const [q, setQ] = useState('')
  const [list, setList] = useState<api.AdminUser[]>([])
  const [sel, setSel] = useState<api.AdminUser | null>(null)
  const [coins, setCoins] = useState('')
  const [items, setItems] = useState<string[]>([])
  const [badges, setBadges] = useState<string[]>([])
  const [pw, setPw] = useState('')
  const load = useCallback(() => { api.adminUsers(q).then(setList).catch(fail) }, [q, fail])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load])
  const toggle = (arr: string[], set: (a: string[]) => void, id: string) => set(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id])

  async function run(fn: () => Promise<unknown>, ok: string) {
    try { await fn(); say(true, ok); load() } catch (e) { fail(e) }
  }
  return (
    <>
      <input placeholder="Chercher un joueur…" value={q} onChange={(e) => setQ(e.target.value)} />
      {list.map((u) => (
        <div key={u.id} className="urow">
          <div className="grow">
            <b>{u.founder && '👑 '}{u.username}</b> {u.disabled && <span className="error">(désactivé)</span>}
            <div className="muted">{u.status === 'offline' ? 'hors ligne' : u.status} · {u.coins.toLocaleString('fr-FR')} 🪙 · {u.items} objets · {u.badges} badges · {u.servers} serveurs</div>
          </div>
          {!u.founder && <button className="small" onClick={() => { setSel(sel?.id === u.id ? null : u); setItems([]); setBadges([]); setCoins('') }}>Gérer</button>}
        </div>
      ))}
      {sel && (
        <div className="box">
          <h3 style={{ marginTop: 0 }}>Gérer {sel.username}</h3>
          <div className="row">
            <input style={{ maxWidth: 140 }} type="number" placeholder="Pièces" value={coins} onChange={(e) => setCoins(e.target.value)} />
            <button className="small" onClick={() => void run(async () => { const r = await api.adminGrant(sel.id, { coins: Number(coins) || 0, items, badges }); say(true, 'Donné : ' + r.given.join(', ')) }, 'Fait ✅')}>🎁 Donner la sélection</button>
            <button className="small ghost" onClick={() => void run(() => api.adminRevoke(sel.id, { coins: Number(coins) || 0, items, badges }), 'Retiré ✅')}>Retirer la sélection</button>
          </div>
          <p className="muted" style={{ marginBottom: 4 }}>Objets (clique pour sélectionner) :</p>
          <div className="chips">
            <span className={'chip' + (items.length === ov.shop.length ? ' on' : '')} onClick={() => setItems(items.length === ov.shop.length ? [] : ov.shop.map((i) => i.id))}>★ Tout</span>
            {ov.shop.map((i) => <span key={i.id} className={'chip' + (items.includes(i.id) ? ' on' : '')} onClick={() => toggle(items, setItems, i.id)}>{i.emoji} {i.name}{i.exclusive ? ' ✦' : ''}</span>)}
          </div>
          <p className="muted" style={{ marginBottom: 4 }}>Badges :</p>
          <div className="chips">
            {ov.badges.map((b) => <span key={b.id} className={'chip' + (badges.includes(b.id) ? ' on' : '')} onClick={() => toggle(badges, setBadges, b.id)}>{b.emoji} {b.name}</span>)}
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <input style={{ maxWidth: 200 }} type="text" placeholder="Nouveau mot de passe" value={pw} onChange={(e) => setPw(e.target.value)} />
            <button className="small ghost" onClick={() => void run(() => api.adminPassword(sel.id, pw), 'Mot de passe changé (il est déconnecté)')}>Changer le mot de passe</button>
            <button className="small danger" onClick={() => { if (confirm(`${sel.disabled ? 'Réactiver' : 'Désactiver'} le compte de ${sel.username} ?`)) void run(async () => { await api.adminDisable(sel.id, !sel.disabled); setSel(null) }, 'Fait ✅') }}>{sel.disabled ? 'Réactiver le compte' : 'Désactiver le compte'}</button>
          </div>
        </div>
      )}
    </>
  )
}

function Servers({ say, fail }: P) {
  const [list, setList] = useState<api.AdminServer[]>([])
  const load = useCallback(() => { api.adminServers().then(setList).catch(fail) }, [fail])
  useEffect(load, [load])
  async function run(fn: () => Promise<unknown>, ok: string) {
    try { await fn(); say(true, ok); load() } catch (e) { fail(e) }
  }
  return (
    <>
      {list.map((s) => (
        <div key={s.id} className="urow">
          <div className="grow">
            <b>{s.name}</b> {s.lockdown && '🔒'}
            <div className="muted">par {s.owner} · {s.members} membres · {s.channels} salons · code {s.invite}</div>
          </div>
          <button className="small" onClick={() => void run(() => api.adminEnterServer(s.id), s.mine ? 'Entrée annoncée 👑' : 'Tu as rejoint le serveur 👑 (il apparaît dans ta liste)')}>{s.mine ? '👑 Refaire mon entrée' : 'Entrer'}</button>
          <button className="small ghost" title="Offrir des boosts à ce serveur" onClick={() => void (async () => {
            const n = await askText('Offrir des boosts', '5', { label: `Combien de boosts pour « ${s.name} » ? (1 à 20)` })
            if (n === null) return
            await run(async () => { const r = await api.adminBoostServer(s.id, Number(n) || 0); say(true, `🚀 ${r.count} boost(s) actifs, niveau ${r.level}`) }, 'Boosts offerts 🚀')
          })()}>🚀 Boosts</button>
          <button className="small ghost" onClick={() => void run(() => api.adminLockServer(s.id), 'Verrouillage inversé')}>🔒</button>
          <button className="small danger" onClick={() => { if (confirm(`Supprimer DÉFINITIVEMENT « ${s.name} » ?`)) void run(() => api.adminDeleteServer(s.id), 'Serveur supprimé') }}>Supprimer</button>
        </div>
      ))}
      {!list.length && <p className="muted">Aucun serveur.</p>}
    </>
  )
}

function Reports({ say, fail, onCount }: P & { onCount: (n: number) => void }) {
  const [list, setList] = useState<api.StreamReport[] | null>(null)
  const countRef = useRef(onCount)
  countRef.current = onCount
  const load = useCallback(() => { api.adminReports().then((r) => { setList(r); countRef.current(r.length) }).catch(fail) }, [fail])
  useEffect(load, [load])
  return (
    <>
      <p className="muted">Les problèmes signalés depuis le clic droit sur un stream. Tu peux effacer un signalement une fois traité.</p>
      {list?.length === 0 && <p className="muted">Aucun signalement 🎉</p>}
      {list?.map((r) => (
        <div key={r.id} className="urow">
          <div className="grow">
            <b>{r.targetName}</b> <span className="muted">signalé par {r.byName} · {r.serverName || '—'} · {new Date(r.at).toLocaleString('fr-FR')}</span>
            <div>{r.reason}</div>
          </div>
          <button className="small ghost" onClick={() => { api.adminDeleteReport(r.id).then(() => { say(true, 'Signalement effacé'); load() }).catch(fail) }}>Effacer</button>
        </div>
      ))}
    </>
  )
}

function Announce({ say, fail }: P) {
  const [text, setText] = useState('')
  return (
    <>
      <p className="muted">Affiche une notification à tous les joueurs actuellement connectés.</p>
      <textarea rows={3} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ton annonce…" />
      <button style={{ marginTop: 8 }} disabled={!text.trim()} onClick={() => { api.adminAnnounce(text).then((r) => { say(true, `Envoyée à ${r.reached} connexion(s) 📢`); setText('') }).catch(fail) }}>📢 Envoyer à tout le monde</button>
    </>
  )
}
