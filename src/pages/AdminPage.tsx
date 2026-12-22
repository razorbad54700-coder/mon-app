import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import * as api from '../lib/api'
import { useAuth } from '../lib/auth'
import { askText, askConfirm } from '../lib/dialog'

type Tab = 'overview' | 'users' | 'servers' | 'reports' | 'announce' | 'host'

const fmtUp = (s: number) => `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`

export default function AdminPage() {
  const { profile } = useAuth()
  const [tab, setTab] = useState<Tab>('overview')
  const [ov, setOv] = useState<api.AdminOverview | null>(null)
  const [log, setLog] = useState<api.AdminLogRow[]>([])
  const [health, setHealth] = useState<api.AdminHealth | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const say = useCallback((ok: boolean, text: string) => setMsg({ ok, text }), [])
  const fail = useCallback((e: unknown) => say(false, e instanceof Error ? e.message : 'Erreur'), [say])

  useEffect(() => { api.adminOverview().then(setOv).catch(fail) }, [fail])
  useEffect(() => {
    if (tab !== 'overview') return
    api.adminLog().then(setLog).catch(() => {})
    api.adminHealth().then(setHealth).catch(() => {})
  }, [tab])
  if (!profile?.founder) return <Navigate to="/" replace />

  return (
    <div className="center" style={{ alignItems: 'start' }}>
      <div className="card wide admin">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h1 style={{ margin: 0 }} className="god-title">👑 Panneau du Fondateur <span className="god-pill">MODE DIEU</span></h1>
          <Link to="/"><button className="ghost small">Retour</button></Link>
        </div>
        <div className="tabs">
          {([['overview', '📊 Aperçu'], ['users', '👥 Joueurs'], ['servers', '🏰 Serveurs'], ['reports', ov?.reports ? `🚩 Signalements (${ov.reports})` : '🚩 Signalements'], ['announce', '📢 Annonce'], ['host', '🖥 Hébergement']] as [Tab, string][]).map(([id, l]) => (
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
            {health && health.alertes.length > 0 && (
              <div className="god-list" style={{ borderColor: 'var(--danger)' }}>
                <b style={{ color: 'var(--danger)' }}>⚠ À régler</b>
                <ul>{health.alertes.map((a, i) => <li key={i}>{a}</li>)}</ul>
              </div>
            )}
            {health && (
              <div className="god-list">
                <b>Santé du serveur</b>
                <ul>
                  <li>Version du serveur : {health.version}{health.version !== api.APP_VERSION ? <span className="muted"> (ton appli est en {api.APP_VERSION})</span> : null}</li>
                  <li>Mémoire utilisée : {health.memoireMo} Mo · {health.connectes} connecté{health.connectes > 1 ? 's' : ''} · {health.comptes} comptes</li>
                  <li>Base de données : {health.baseMo ?? '?'} Mo{health.disque ? ` · disque libre : ${health.disque.libreMo} Mo sur ${health.disque.totalMo} Mo` : ''}</li>
                  <li>
                    Sauvegarde GitHub :{' '}
                    {health.sauvegarde
                      ? <>{health.sauvegarde.ok ? '✅ en marche' : '❌ en panne'}{health.sauvegarde.dernierEnvoiSec != null ? ` · dernier envoi il y a ${Math.max(1, Math.round(health.sauvegarde.dernierEnvoiSec / 60))} min` : ''}{health.sauvegarde.jetonExpireLe ? ` · jeton valable jusqu’au ${new Date(health.sauvegarde.jetonExpireLe).toLocaleDateString('fr-FR')}` : ''}{' '}
                          <button className="small ghost" onClick={() => void api.adminSyncNow().then(() => api.adminHealth().then(setHealth)).then(() => say(true, 'Sauvegarde envoyée')).catch(fail)}>Envoyer maintenant</button></>
                      : <span className="muted">pas utilisée sur ce serveur</span>}
                  </li>
                </ul>
              </div>
            )}
            <p className="muted">Code d’inscription : <b>{ov.signupCode ?? 'aucun'}</b></p>
            <div className="god-list">
              <b>Ce que le Mode Dieu te donne :</b>
              <ul>
                <li>Toutes les permissions sur tous les serveurs où tu es entré ; personne ne peut te bannir, exclure ou mettre en pause.</li>
                <li>Pièces illimitées, les {ov.shop.length} objets de la boutique (gratuits, équipables sans limite) et tous les badges.</li>
                <li>Toutes les quêtes comptent comme accomplies.</li>
                <li>Onglet « Joueurs » : donner ou retirer n’importe quoi à n’importe qui, y compris des pièces illimitées ou « tout le catalogue » en un clic.</li>
              </ul>
            </div>
            <div className="god-list">
              <b>Journal de tes actions d’administration</b>
              {log.length === 0 && <p className="muted">Rien pour l’instant.</p>}
              <ul>{log.slice(0, 30).map((l, i) => <li key={i}><span className="muted">{new Date(l.at).toLocaleString('fr-FR')}</span> · {l.text}</li>)}</ul>
            </div>
          </>
        )}
        {tab === 'users' && ov && <Users ov={ov} say={say} fail={fail} />}
        {tab === 'servers' && <Servers say={say} fail={fail} />}
        {tab === 'reports' && <Reports say={say} fail={fail} onCount={(n) => setOv((o) => (o ? { ...o, reports: n } : o))} />}
        {tab === 'announce' && <Announce say={say} fail={fail} />}
        {tab === 'host' && <Host say={say} fail={fail} />}
      </div>
    </div>
  )
}

function Host({ say, fail }: P) {
  const [st, setSt] = useState<Awaited<ReturnType<typeof api.adminStatus>> | null>(null)
  const [bk, setBk] = useState<api.BackupInfo | null>(null)
  const load = useCallback(() => {
    api.adminStatus().then(setSt).catch(fail)
    api.adminBackups().then(setBk).catch(fail)
  }, [fail])
  useEffect(() => { load() }, [load])
  const mo = (b: number) => (b / 1048576).toFixed(1) + ' Mo'
  return (
    <div>
      {st && (
        <div className="stats">
          <div className="stat"><b>{st.online}</b>en ligne</div>
          <div className="stat"><b>{st.inVoice}</b>en vocal</div>
          <div className="stat"><b>{st.users}</b>comptes</div>
          <div className="stat"><b>{st.servers}</b>serveurs</div>
          <div className="stat"><b>{st.filesMo} Mo</b>{st.quotaMo ? `sur ${st.quotaMo} Mo` : 'fichiers'}</div>
          <div className="stat"><b>{fmtUp(st.uptime)}</b>allumé</div>
        </div>
      )}
      <p className="muted">Page d’état publique à partager avec tes amis : <a href={api.serverStatusUrl()} target="_blank" rel="noreferrer">{api.serverStatusUrl()}</a></p>

      <div className="section-title"><span>Sauvegardes</span></div>
      <p className="muted">
        {bk ? `Une sauvegarde automatique est faite toutes les ${bk.everyHours} h. ` : ''}
        {bk?.last ? `Dernière : ${new Date(bk.last.at).toLocaleString('fr-FR')} (${bk.last.reason}).` : 'Aucune sauvegarde faite depuis le démarrage.'}
      </p>
      <div className="row">
        <button className="small" onClick={() => void api.adminBackupNow().then(() => { say(true, 'Sauvegarde faite'); load() }).catch(fail)}>Sauvegarder maintenant</button>
      </div>
      {bk?.backups.map((b) => <div key={b.file} className="modline"><span>{b.file}</span><span className="muted">{mo(b.bytes)}</span></div>)}
      <p className="muted">Pour restaurer une sauvegarde : ferme le serveur, puis lance <code>node outils/restaurer.js</code> dans le dossier du serveur (voir LISEZMOI.txt).</p>

      <div className="section-title"><span>Redémarrage</span></div>
      <p className="muted">Coupe puis relance le serveur (utile après une mise à jour des fichiers). Ça ne marche que si tu l’as lancé avec <code>lancer-serveur.bat</code> : sinon il s’éteint simplement.</p>
      <button className="small danger" onClick={() => { void (async () => { if ((await askConfirm('Redémarrer le serveur ? Tout le monde sera déconnecté quelques secondes.'))) void api.adminRestart().then(() => say(true, 'Redémarrage en cours…')).catch(fail) })()}}>Redémarrer le serveur</button>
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
  const [allItems, setAllItems] = useState(false)
  const [allBadges, setAllBadges] = useState(false)
  const [maxCoins, setMaxCoins] = useState(false)
  const [iq, setIq] = useState('')
  const [islot, setIslot] = useState('')
  const [shown, setShown] = useState(80)
  const [badges, setBadges] = useState<string[]>([])
  const [pw, setPw] = useState('')
  const load = useCallback(() => { api.adminUsers(q).then(setList).catch(fail) }, [q, fail])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load])
  const toggle = (arr: string[], set: (a: string[]) => void, id: string) => set(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id])
  const needle = iq.trim().toLowerCase()
  const matches = ov.shop.filter((i) => (!islot || i.slot === islot) && (!needle || i.name.toLowerCase().includes(needle) || i.id.includes(needle)))
  const reset = () => { setItems([]); setBadges([]); setCoins(''); setAllItems(false); setAllBadges(false); setMaxCoins(false); setIq(''); setIslot(''); setShown(80) }
  const payload = () => ({ coins: maxCoins ? ('max' as const) : Number(coins) || 0, items: allItems ? ('all' as const) : items, badges: allBadges ? ('all' as const) : badges })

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
          {!u.founder && <button className="small" onClick={() => { setSel(sel?.id === u.id ? null : u); reset() }}>Gérer</button>}
        </div>
      ))}
      {sel && (
        <div className="box">
          <h3 style={{ marginTop: 0 }}>Gérer {sel.username}</h3>
          <div className="row">
            <input style={{ maxWidth: 140 }} type="number" placeholder="Pièces" value={coins} disabled={maxCoins} onChange={(e) => setCoins(e.target.value)} />
            <span className={'chip' + (maxCoins ? ' on' : '')} onClick={() => setMaxCoins(!maxCoins)} title="Remplit le porte-monnaie jusqu'au maximum (999 999 999)">∞ Pièces illimitées</span>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <button className="small" onClick={() => void run(async () => { const r = await api.adminGrant(sel.id, payload()); say(true, 'Donné : ' + (r.given.length > 8 ? `${r.given.length} choses (${r.given.slice(0, 4).join(', ')}…)` : r.given.join(', '))) }, 'Fait')}>🎁 Donner la sélection</button>
            <button className="small ghost" onClick={() => void run(() => api.adminRevoke(sel.id, { ...payload(), coins: maxCoins ? 0 : Number(coins) || 0 }), 'Retiré')}>Retirer la sélection</button>
            <button className="small gold" onClick={() => { void (async () => { if ((await askConfirm(`MODE DIEU : donner à ${sel.username} les pièces illimitées, tous les objets et tous les badges ?`))) void run(async () => { const r = await api.adminGrant(sel.id, { coins: 'max', items: 'all', badges: 'all' }); say(true, `Tout donné à ${sel.username} (${r.given.length} choses)`) }, 'Fait') })()}}>👑 Tout donner</button>
          </div>
          <p className="muted" style={{ marginBottom: 4 }}>Objets : {allItems ? `tout le catalogue (${ov.shop.length})` : `${items.length} sélectionné${items.length > 1 ? 's' : ''}`}</p>
          <div className="row">
            <input style={{ flex: '1 1 160px' }} placeholder="Chercher un objet (nom, couleur…)" value={iq} onChange={(e) => { setIq(e.target.value); setShown(80) }} />
            <select value={islot} onChange={(e) => { setIslot(e.target.value); setShown(80) }}>
              <option value="">Tous les types</option><option value="name_fx">Pseudos</option><option value="frame">Cadres</option><option value="banner_fx">Bannières</option><option value="title">Titres</option>
            </select>
          </div>
          <div className="chips" style={{ marginTop: 6 }}>
            <span className={'chip' + (allItems ? ' on' : '')} onClick={() => setAllItems(!allItems)}>★ Tout le catalogue</span>
            {!allItems && <span className="chip" onClick={() => { const ids = matches.map((i) => i.id); const all = ids.every((id) => items.includes(id)); setItems(all ? items.filter((id) => !ids.includes(id)) : [...new Set([...items, ...ids])]) }}>☑ {matches.length} résultat{matches.length > 1 ? 's' : ''} : tout cocher / décocher</span>}
          </div>
          {!allItems && (
            <div className="chips" style={{ marginTop: 6, maxHeight: 220, overflowY: 'auto' }}>
              {matches.slice(0, shown).map((i) => <span key={i.id} className={'chip' + (items.includes(i.id) ? ' on' : '')} onClick={() => toggle(items, setItems, i.id)}>{i.emoji} {i.name}{i.exclusive ? ' ✦' : ''}</span>)}
              {matches.length > shown && <span className="chip" onClick={() => setShown(shown + 120)}>… +{matches.length - shown} (afficher plus)</span>}
              {matches.length === 0 && <span className="muted">Aucun objet.</span>}
            </div>
          )}
          <p className="muted" style={{ marginBottom: 4 }}>Badges :</p>
          <div className="chips">
            <span className={'chip' + (allBadges ? ' on' : '')} onClick={() => setAllBadges(!allBadges)}>★ Tous</span>
            {!allBadges && ov.badges.map((b) => <span key={b.id} className={'chip' + (badges.includes(b.id) ? ' on' : '')} onClick={() => toggle(badges, setBadges, b.id)}>{b.emoji} {b.name}</span>)}
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <input style={{ maxWidth: 200 }} type="text" placeholder="Nouveau mot de passe" value={pw} onChange={(e) => setPw(e.target.value)} />
            <button className="small ghost" onClick={() => void run(() => api.adminPassword(sel.id, pw), 'Mot de passe changé (il est déconnecté)')}>Changer le mot de passe</button>
            <button className="small danger" onClick={() => { void (async () => { if ((await askConfirm(`${sel.disabled ? 'Réactiver' : 'Désactiver'} le compte de ${sel.username} ?`))) void run(async () => { await api.adminDisable(sel.id, !sel.disabled); setSel(null) }, 'Fait') })()}}>{sel.disabled ? 'Réactiver le compte' : 'Désactiver le compte'}</button>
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
            await run(async () => { const r = await api.adminBoostServer(s.id, Number(n) || 0); say(true, `${r.count} boost(s) actifs, niveau ${r.level}`) }, 'Boosts offerts')
          })()}>Boosts</button>
          <button className="small ghost" onClick={() => void run(() => api.adminLockServer(s.id), 'Verrouillage inversé')}>🔒</button>
          <button className="small danger" onClick={() => { void (async () => { if ((await askConfirm(`Supprimer DÉFINITIVEMENT « ${s.name} » ?`))) void run(() => api.adminDeleteServer(s.id), 'Serveur supprimé') })()}}>Supprimer</button>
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
      {list?.length === 0 && <p className="muted">Aucun signalement</p>}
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
