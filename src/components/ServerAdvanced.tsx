import { useEffect, useState } from 'react'
import * as api from '../lib/api'
import ColorsEditor from './ColorsEditor'

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Erreur')
const LANGS: [string, string][] = [['fr', 'Français'], ['en', 'English'], ['es', 'Español'], ['de', 'Deutsch'], ['it', 'Italiano'], ['pt', 'Português'], ['ja', '日本語'], ['other', 'Autre']]
const DEF: api.ServerSettings = {
  autoRole: null, welcomeChannel: null, joinMessages: false, joinText: '', minMemberMinutes: 0, bannedWords: [], blockLinks: false,
  allowGifs: true, maxMessageLength: 2000, retentionDays: 0, maxMembers: 500, voiceLimit: 8, spamPer5s: 6, tags: [], language: 'fr',
  colors: [], colorAngle: 135, bannerColors: [], bannerAngle: 135, inviteMaxUses: 0, inviteExpiresHours: 0, defaultSlowmode: 0, motto: '',
}

export default function ServerAdvanced({
  server, part, run,
}: { server: api.ServerInfo; part: 'advanced' | 'look' | 'invite' | 'audit'; run: (fn: () => Promise<unknown>, ok?: string) => Promise<void> }) {
  const [st, setSt] = useState<api.ServerSettings>({ ...DEF, ...server.settings })
  const [words, setWords] = useState((server.settings?.bannedWords ?? []).join(', '))
  const [tags, setTags] = useState((server.settings?.tags ?? []).join(', '))
  const [audit, setAudit] = useState<api.AuditEntry[]>([])
  const [err, setErr] = useState<string | null>(null)
  const set = <K extends keyof api.ServerSettings>(k: K, v: api.ServerSettings[K]) => setSt((x) => ({ ...x, [k]: v }))
  const num = (k: keyof api.ServerSettings) => (e: React.ChangeEvent<HTMLInputElement>) => set(k, Number(e.target.value) as never)
  const list = (v: string) => v.split(/[,\n]/).map((x) => x.trim()).filter(Boolean)

  useEffect(() => {
    if (part === 'audit') api.listAudit(server.id).then(setAudit).catch((e) => setErr(errMsg(e)))
  }, [part, server.id])

  const save = (keys: (keyof api.ServerSettings)[]) => {
    const patch: Record<string, unknown> = {}
    for (const k of keys) patch[k] = st[k]
    if (keys.includes('bannedWords')) patch.bannedWords = list(words)
    if (keys.includes('tags')) patch.tags = list(tags)
    return run(() => api.saveSettings(server.id, patch as Partial<api.ServerSettings>))
  }
  const textChans = server.channels.filter((c) => c.type === 'text')
  const mine = server.roles.filter((r) => server.isOwner || true)

  if (part === 'audit')
    return (
      <div>
        <p className="muted">Les 100 dernières actions de gestion.</p>
        {err && <div className="error">{err}</div>}
        <div className="audit">
          {audit.map((a) => <div key={a.id}><span className="muted">{new Date(a.at).toLocaleString('fr-FR')}</span> — {a.text}</div>)}
          {audit.length === 0 && !err && <div className="muted">Rien pour l&apos;instant.</div>}
        </div>
      </div>
    )

  if (part === 'look')
    return (
      <div>
        <label>Devise / phrase d&apos;accroche</label>
        <input maxLength={80} value={st.motto} onChange={(e) => set('motto', e.target.value)} />
        <label>Couleurs du serveur (l&apos;en-tête de la liste des salons) — 1 à 3 couleurs</label>
        <ColorsEditor colors={st.colors} angle={st.colorAngle} onChange={(c, a) => setSt((x) => ({ ...x, colors: c, colorAngle: a }))} />
        <label>Couleurs de bannière (pour « Découvrir ») — 1 à 3 couleurs</label>
        <ColorsEditor colors={st.bannerColors} angle={st.bannerAngle} onChange={(c, a) => setSt((x) => ({ ...x, bannerColors: c, bannerAngle: a }))} />
        <label>Étiquettes (séparées par des virgules, 8 max)</label>
        <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="jeux, amis, musique" />
        <label>Langue principale</label>
        <select value={st.language} onChange={(e) => set('language', e.target.value)}>{LANGS.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>
        <button className="full" onClick={() => void save(['motto', 'colors', 'colorAngle', 'bannerColors', 'bannerAngle', 'tags', 'language'])}>Enregistrer</button>
      </div>
    )

  if (part === 'invite')
    return (
      <div>
        <p className="muted">Code actuel : <code>{server.invite ?? '—'}</code> — utilisé {server.inviteInfo?.uses ?? 0} fois.</p>
        <label>Nombre d&apos;utilisations maximum (0 = illimité)</label>
        <input type="number" min={0} max={10000} value={st.inviteMaxUses} onChange={num('inviteMaxUses')} />
        <label>Expiration (en heures, 0 = jamais)</label>
        <input type="number" min={0} max={8760} value={st.inviteExpiresHours} onChange={num('inviteExpiresHours')} />
        <label>Membres maximum (2 à 500)</label>
        <input type="number" min={2} max={500} value={st.maxMembers} onChange={num('maxMembers')} />
        <label>Rôle donné automatiquement aux nouveaux</label>
        <select value={st.autoRole ?? ''} onChange={(e) => set('autoRole', e.target.value || null)}>
          <option value="">Aucun</option>
          {mine.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <label className="perm"><input type="checkbox" checked={st.joinMessages} onChange={(e) => set('joinMessages', e.target.checked)} /><span>Message de bienvenue automatique</span></label>
        {st.joinMessages && (
          <>
            <label>Salon de bienvenue</label>
            <select value={st.welcomeChannel ?? ''} onChange={(e) => set('welcomeChannel', e.target.value || null)}>
              <option value="">Premier salon texte</option>
              {textChans.map((c) => <option key={c.id} value={c.id}>#{c.name}</option>)}
            </select>
            <label>Message ({'{user}'} = pseudo du nouveau)</label>
            <input maxLength={300} value={st.joinText} onChange={(e) => set('joinText', e.target.value)} placeholder="Bienvenue {user} !" />
          </>
        )}
        <div className="row" style={{ marginTop: 14 }}>
          <button onClick={() => void save(['inviteMaxUses', 'inviteExpiresHours', 'maxMembers', 'autoRole', 'joinMessages', 'welcomeChannel', 'joinText'])}>Enregistrer</button>
          <button className="ghost" onClick={() => void run(() => api.resetInvite(server.id), 'Nouveau code créé ✅')}>Nouveau code (remet les compteurs à 0)</button>
        </div>
      </div>
    )

  return (
    <div>
      <div className="setting-grid">
        <div><label>Longueur max d&apos;un message</label><input type="number" min={50} max={2000} value={st.maxMessageLength} onChange={num('maxMessageLength')} /></div>
        <div><label>Messages max / 5 s (anti-spam)</label><input type="number" min={1} max={20} value={st.spamPer5s} onChange={num('spamPer5s')} /></div>
        <div><label>Mode lent par défaut (s)</label><input type="number" min={0} max={21600} value={st.defaultSlowmode} onChange={num('defaultSlowmode')} /></div>
        <div><label>Attente avant d&apos;écrire (min)</label><input type="number" min={0} max={10080} value={st.minMemberMinutes} onChange={num('minMemberMinutes')} /></div>
        <div><label>Garder les messages (jours, 0 = toujours)</label><input type="number" min={0} max={365} value={st.retentionDays} onChange={num('retentionDays')} /></div>
        <div><label>Personnes max par salon vocal (2-8)</label><input type="number" min={2} max={8} value={st.voiceLimit} onChange={num('voiceLimit')} /></div>
      </div>
      <label className="perm"><input type="checkbox" checked={st.blockLinks} onChange={(e) => set('blockLinks', e.target.checked)} /><span>Interdire les liens (sauf pour les modérateurs)</span></label>
      <label className="perm"><input type="checkbox" checked={st.allowGifs} onChange={(e) => set('allowGifs', e.target.checked)} /><span>Autoriser les GIFs</span></label>
      <label>Mots interdits (séparés par des virgules)</label>
      <textarea rows={2} value={words} onChange={(e) => setWords(e.target.value)} />
      <button className="full" onClick={() => void save(['maxMessageLength', 'spamPer5s', 'defaultSlowmode', 'minMemberMinutes', 'retentionDays', 'voiceLimit', 'blockLinks', 'allowGifs', 'bannedWords'])}>Enregistrer</button>
    </div>
  )
}
