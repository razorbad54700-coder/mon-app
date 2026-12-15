// Nouveautés v0.18 : résumé de l'année, Minecraft, Steam, défi du jour, accueil.
import { useEffect, useState } from 'react'
import * as api from '../lib/api'

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Erreur')

// ---------- Résumé de l'année ----------
export function YearTab() {
  const [y, setY] = useState(new Date().getFullYear())
  const [w, setW] = useState<api.Wrapped | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { setW(null); setErr(''); api.getWrapped(y).then(setW).catch((e) => setErr(errMsg(e))) }, [y])
  const h = (n: number | null) => (n === null ? '–' : `${String(n).padStart(2, '0')} h`)
  return (
    <div className="year">
      <div className="row" style={{ alignItems: 'center', gap: 8 }}>
        <label style={{ margin: 0 }}>Année</label>
        <select value={y} onChange={(e) => setY(Number(e.target.value))} style={{ width: 100 }}>
          {[0, 1, 2].map((i) => { const v = new Date().getFullYear() - i; return <option key={v} value={v}>{v}</option> })}
        </select>
      </div>
      {err && <div className="error">{err}</div>}
      {!w && !err && <p className="muted">Calcul en cours…</p>}
      {w && !w.messages && <p className="muted">Aucun message envoyé en {w.year} (ou plus conservé sur le serveur).</p>}
      {w && w.messages > 0 && (
        <>
          <div className="year-hero"><b>{w.messages.toLocaleString('fr-FR')}</b><span>messages écrits en {w.year}</span></div>
          <div className="year-grid">
            <div><b>{w.activeDays}</b><span>jours actifs</span></div>
            <div><b>{w.longestRun}</b><span>jours d&apos;affilée (record)</span></div>
            <div><b>{w.words.toLocaleString('fr-FR')}</b><span>mots</span></div>
            <div><b>{w.images}</b><span>images envoyées</span></div>
            <div><b>{h(w.busiestHour)}</b><span>heure préférée</span></div>
            <div><b>{w.busiestDay ?? '–'}</b><span>jour préféré</span></div>
            <div><b>{w.reactionsReceived}</b><span>réactions reçues</span></div>
            <div><b>{w.privateMessages}</b><span>messages privés</span></div>
          </div>
          {w.topChannels.length > 0 && (
            <div className="year-block"><label>Tes salons préférés</label>
              {w.topChannels.map((c, i) => <div key={i}>{i + 1}. #{c.name} <span className="muted">({c.server}) · {c.count} messages</span></div>)}
            </div>
          )}
          {w.topEmojis.length > 0 && <div className="year-block"><label>Réactions les plus reçues</label><div style={{ fontSize: 24 }}>{w.topEmojis.map((e) => <span key={e.emoji} style={{ marginRight: 14 }}>{e.emoji} <small className="muted">{e.count}</small></span>)}</div></div>}
          {w.bestMessage && <div className="year-block"><label>Ton message le plus aimé</label><blockquote>« {w.bestMessage.text || '(image)'} »<br /><span className="muted">#{w.bestMessage.channel} · {w.bestMessage.reactions} réaction{w.bestMessage.reactions > 1 ? 's' : ''}</span></blockquote></div>}
          <div className="year-block"><label>Boutique</label><div>🪙 {w.coinsEarned.toLocaleString('fr-FR')} pièces gagnées · 🏅 {w.badges} badges · 🔥 série record de {w.bestDailyStreak} jour{w.bestDailyStreak > 1 ? 's' : ''}</div></div>
          <p className="muted" style={{ fontSize: 12 }}>{w.note}</p>
        </>
      )}
    </div>
  )
}

// ---------- Minecraft : petit encart dans la colonne du serveur ----------
export function McWidget({ serverId }: { serverId: string }) {
  const [s, setS] = useState<api.McStatus | null>(null)
  useEffect(() => {
    let alive = true
    const load = () => api.minecraftStatus(serverId).then((r) => { if (alive) setS(r) }).catch(() => { if (alive) setS(null) })
    void load()
    const t = window.setInterval(load, 60000)
    return () => { alive = false; window.clearInterval(t) }
  }, [serverId])
  if (!s || !s.configured) return null
  return (
    <div className="mc-widget" title={s.up ? (s.players?.length ? 'Connectés : ' + s.players.join(', ') : 'Personne en ligne') : s.error}>
      <span className={'mc-dot' + (s.up ? ' on' : '')} />
      <div>
        <b>⛏ {s.host}{s.port && s.port !== 25565 ? ':' + s.port : ''}</b>
        <small className="muted">{s.up ? `${s.online}/${s.max} en ligne · ${s.version}` : 'Hors ligne'}</small>
        {s.up && s.motd && <small className="muted">{s.motd}</small>}
      </div>
    </div>
  )
}

export function McSettings({ serverId }: { serverId: string }) {
  const [host, setHost] = useState('')
  const [st, setSt] = useState<api.McStatus | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { api.minecraftStatus(serverId).then((r) => { setSt(r); if (r.host) setHost(r.host + (r.port && r.port !== 25565 ? ':' + r.port : '')) }).catch(() => {}) }, [serverId])
  async function save(clear?: boolean) {
    setErr('')
    try {
      if (clear) { await api.minecraftSet(serverId, ''); setHost(''); setSt({ configured: false }); return }
      const [h, p] = host.trim().split(':')
      setSt(await api.minecraftSet(serverId, h, p ? Number(p) : undefined))
    } catch (e) { setErr(errMsg(e)) }
  }
  return (
    <div>
      <label>Serveur Minecraft (affiche qui est en ligne)</label>
      <div className="row">
        <input placeholder="mc.monserveur.fr  ou  mc.monserveur.fr:25566" value={host} onChange={(e) => setHost(e.target.value)} />
        <button onClick={() => void save()} disabled={!host.trim()}>Enregistrer</button>
        {st?.configured && <button className="ghost" onClick={() => void save(true)}>Retirer</button>}
      </div>
      {st?.configured && <p className={st.up ? 'success' : 'muted'}>{st.up ? `✓ En ligne : ${st.online}/${st.max} joueurs (${st.version})` : `Hors ligne ou injoignable${st.error ? ' : ' + st.error : ''}`}</p>}
      {err && <div className="error">{err}</div>}
      <p className="muted" style={{ fontSize: 12 }}>Une adresse de ton propre PC (ou de ton réseau local) n&apos;est acceptée que pour le fondateur de l&apos;application.</p>
    </div>
  )
}

// ---------- Steam ----------
export function SteamSettings() {
  const [st, setSt] = useState<{ available: boolean; steamId: string | null } | null>(null)
  const [id, setId] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const load = () => api.steamState().then(setSt).catch(() => {})
  useEffect(() => { void load() }, [])
  if (!st || !st.available) return null
  return (
    <div style={{ marginTop: 22 }}>
      <label>Steam : afficher automatiquement « joue à… »</label>
      {st.steamId ? (
        <div className="row" style={{ alignItems: 'center' }}>
          <span>Compte lié : <b>{st.steamId}</b></span>
          <button className="ghost" onClick={async () => { try { await api.steamUnlink(); setMsg({ ok: true, text: 'Steam délié.' }); void load() } catch (e) { setMsg({ ok: false, text: errMsg(e) }) } }}>Délier</button>
        </div>
      ) : (
        <>
          <div className="row">
            <input placeholder="Identifiant Steam (17 chiffres)" value={id} onChange={(e) => setId(e.target.value)} />
            <button disabled={!id.trim()} onClick={async () => { try { await api.steamLink(id.trim()); setMsg({ ok: true, text: 'Steam lié.' }); setId(''); void load() } catch (e) { setMsg({ ok: false, text: errMsg(e) }) } }}>Lier</button>
          </div>
          <p className="muted" style={{ fontSize: 12 }}>Pour trouver ton identifiant : steamid.io, colle l&apos;adresse de ton profil Steam et copie « steamID64 ». Dans Steam, ton profil et tes « détails de jeu » doivent être publics.</p>
        </>
      )}
      {msg && <div className={msg.ok ? 'success' : 'error'}>{msg.text}</div>}
    </div>
  )
}

// ---------- Défi du jour (salle de jeux) ----------
export function DailyBanner({ onPlay, busy }: { onPlay: (game: string) => void; busy: boolean }) {
  const [d, setD] = useState<api.DailyChallenge | null>(null)
  useEffect(() => { api.dailyChallenge().then(setD).catch(() => {}) }, [])
  if (!d) return null
  return (
    <div className="ar-daily">
      <div>
        <b>🔥 Défi du jour : {d.name}</b>
        <small className="muted">{d.done ? `Bonus déjà récupéré · ton meilleur score : ${d.mine}` : `Joue une partie pour gagner +${d.bonus} 🪙 (une fois par jour)`}</small>
        {d.rows.length > 0 && <small className="muted">Aujourd&apos;hui : {d.rows.map((r, i) => `${i + 1}. ${r.name} (${r.score})`).join(' · ')}</small>}
      </div>
      <button disabled={busy} onClick={() => onPlay('solo:' + d.game)}>Jouer</button>
    </div>
  )
}

// ---------- Accueil des nouveaux ----------
export function Welcome({ userId, hasServer, hasFriend, onClose }: { userId: string; hasServer: boolean; hasFriend: boolean; onClose: () => void }) {
  const steps = [
    { ok: true, t: 'Ton compte est créé', d: 'Bienvenue ! Voici quatre idées pour bien démarrer.' },
    { ok: hasServer, t: 'Rejoins ou crée un serveur', d: 'Avec un code d\'invitation, ou le bouton « + » à gauche.' },
    { ok: hasFriend, t: 'Ajoute un ami', d: 'Onglet « Amis » : cherche son pseudo et envoie la demande.' },
    { ok: false, t: 'Personnalise ton profil', d: 'Avatar, bannière, couleur du pseudo : ton nom en bas à gauche > Profil.' },
    { ok: false, t: 'Essaie un salon vocal', d: 'Clique sur un salon vocal : le micro se règle dans Profil > Audio.' },
  ]
  return (
    <div className="welcome" role="dialog" aria-label="Bienvenue">
      <b>👋 Bienvenue sur MonApp</b>
      {steps.map((s) => <div key={s.t} className="welcome-step"><span>{s.ok ? '✅' : '⬜'}</span><div><b>{s.t}</b><small className="muted">{s.d}</small></div></div>)}
      <button onClick={() => { try { localStorage.setItem('welcome:' + userId, '1') } catch { /* stockage indisponible */ } onClose() }}>Compris</button>
    </div>
  )
}
