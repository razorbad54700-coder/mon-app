import { useEffect, useState } from 'react'
import { askConfirm } from '../lib/dialog'
import * as api from '../lib/api'
import { getServerAddress } from '../lib/api'
import { McSettings } from './Social'

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Erreur')

// Onglet « Niveaux & bots » des réglages du serveur : rôles par niveau + webhooks.
export default function ServerExtras({ server, run }: { server: api.ServerInfo; run: (fn: () => Promise<unknown>, ok?: string) => Promise<void> }) {
  const [lv, setLv] = useState<api.Levels | null>(null)
  const [roles, setRoles] = useState<{ level: number; roleId: string }[]>([])
  const [hooks, setHooks] = useState<api.Webhook[]>([])
  const [hName, setHName] = useState('')
  const [hChan, setHChan] = useState(server.channels.find((c) => c.type === 'text')?.id ?? '')
  const [err, setErr] = useState<string | null>(null)
  const [shown, setShown] = useState<string | null>(null)

  const loadH = () => api.listWebhooks(server.id).then(setHooks).catch((e) => setErr(errMsg(e)))
  useEffect(() => {
    api.getLevels(server.id).then((l) => { setLv(l); setRoles(l.levelRoles) }).catch((e) => setErr(errMsg(e)))
    void loadH()
  }, [server.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const assignable = server.roles.filter((r) => r.rank > 0 || r.name !== '@everyone')
  const full = (h: api.Webhook) => `${getServerAddress()}${h.url}`

  return (
    <div>
      {err && <div className="error">{err}</div>}
      <div className="section-title"><span>Niveaux (XP)</span></div>
      <p className="muted">Chaque message et chaque minute de vocal rapportent de l’XP aux membres. Tu peux offrir un rôle automatiquement à un certain niveau.</p>
      {lv && (
        <>
          <label className="perm"><input type="checkbox" checked={lv.enabled} onChange={(e) => void run(async () => { await api.saveLevels(server.id, { enabled: e.target.checked }); setLv({ ...lv, enabled: e.target.checked }) })} /><span>Activer les niveaux sur ce serveur</span></label>
          <div className="muted">Ton niveau : <b>{lv.me.level}</b> ({lv.me.xp} XP, prochain niveau à {lv.me.next} XP)</div>
          <label>Rôles par palier</label>
          {roles.map((r, i) => (
            <div key={i} className="row" style={{ marginBottom: 6 }}>
              <span>Niveau</span>
              <input type="number" min={1} max={100} style={{ width: 80 }} value={r.level} onChange={(e) => setRoles(roles.map((x, j) => j === i ? { ...x, level: Number(e.target.value) } : x))} />
              <select value={r.roleId} onChange={(e) => setRoles(roles.map((x, j) => j === i ? { ...x, roleId: e.target.value } : x))}>
                {assignable.map((ro) => <option key={ro.id} value={ro.id}>{ro.name}</option>)}
              </select>
              <button className="iconbtn" title="Retirer" onClick={() => setRoles(roles.filter((_, j) => j !== i))}>×</button>
            </div>
          ))}
          <div className="row">
            <button className="small ghost" disabled={roles.length >= 15 || assignable.length === 0} onClick={() => setRoles([...roles, { level: (roles.at(-1)?.level ?? 0) + 5, roleId: assignable[0].id }])}>+ Ajouter un palier</button>
            <button className="small" onClick={() => void run(() => api.saveLevels(server.id, { levelRoles: roles }))}>Enregistrer les paliers</button>
          </div>
        </>
      )}

      <div className="section-title" style={{ marginTop: 22 }}><span>Webhooks (bots)</span></div>
      <p className="muted">Un webhook permet à un programme (ou un site, un jeu, un script…) de poster des messages dans un salon. Envoie une requête <code>POST</code> en JSON avec <code>{'{"content":"Bonjour !"}'}</code> à l’adresse du webhook.</p>
      <div className="row">
        <input placeholder="Nom du bot" maxLength={32} value={hName} onChange={(e) => setHName(e.target.value)} />
        <select value={hChan} onChange={(e) => setHChan(e.target.value)}>
          {server.channels.filter((c) => c.type === 'text').map((c) => <option key={c.id} value={c.id}># {c.name}</option>)}
        </select>
        <button className="small" disabled={!hName.trim() || !hChan} onClick={() => void run(async () => { const h = await api.createWebhook(server.id, hChan, hName.trim()); setHName(''); setShown(h.id); await loadH() }, 'Webhook créé')}>Créer</button>
      </div>
      {hooks.map((h) => (
        <div key={h.id} className="modline" style={{ display: 'block' }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span><b>🤖 {h.name}</b> <span className="muted">→ #{server.channels.find((c) => c.id === h.channelId)?.name ?? '?'}</span></span>
            <span>
              <button className="small ghost" onClick={() => setShown(shown === h.id ? null : h.id)}>{shown === h.id ? 'Masquer' : 'Afficher l’adresse'}</button>{' '}
              <button className="small danger" onClick={() => { void (async () => { if ((await askConfirm(`Supprimer le webhook ${h.name} ?`))) void run(async () => { await api.deleteWebhook(server.id, h.id); await loadH() }, 'Webhook supprimé') })()}}>Supprimer</button>
            </span>
          </div>
          {shown === h.id && (
            <input readOnly value={full(h)} onFocus={(e) => e.currentTarget.select()} style={{ marginTop: 6, fontFamily: 'monospace', fontSize: 12 }} />
          )}
        </div>
      ))}
      {hooks.length === 0 && <p className="muted">Aucun webhook pour l’instant.</p>}
      <div style={{ marginTop: 18 }}><McSettings serverId={server.id} /></div>
      <p className="muted" style={{ marginTop: 14 }}>
        <b>Commandes slash</b> disponibles dans tous les salons : <code>/dé</code>, <code>/pile</code>, <code>/choisir</code>, <code>/8ball</code>, <code>/shrug</code>, <code>/sondage</code>, <code>/rappel</code>, <code>/pfc</code>, <code>/morpion</code>, <code>/quiz</code>… Tape <code>/aide</code> dans un salon pour voir la liste complète.
      </p>
    </div>
  )
}
