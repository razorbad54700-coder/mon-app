// Réglages > Sécurité : double sécurité par code + appareils connectés
import { useEffect, useState } from 'react'
import * as api from '../lib/api'

const when = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000)
  if (m < 2) return 'à l’instant'
  if (m < 60) return `il y a ${m} min`
  if (m < 1440) return `il y a ${Math.round(m / 60)} h`
  return `il y a ${Math.round(m / 1440)} j`
}
const group = (s: string) => s.replace(/(.{4})/g, '$1 ').trim()

export default function SecurityTab() {
  const [tf, setTf] = useState<{ enabled: boolean; backupLeft: number } | null>(null)
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null)
  const [code, setCode] = useState('')
  const [pwd, setPwd] = useState('')
  const [mode, setMode] = useState<'off' | 'regen' | 'disable'>('off')
  const [codes, setCodes] = useState<string[] | null>(null)
  const [devs, setDevs] = useState<api.DeviceSession[]>([])
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [pw, setPw] = useState({ old: '', next: '', again: '' })
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const loadTf = () => void api.twoFaState().then(setTf).catch(() => {})
  const loadDevs = () => void api.listSessions().then(setDevs).catch(() => {})
  useEffect(() => { loadTf(); loadDevs() }, [])
  const fail = (e: unknown) => setMsg({ ok: false, text: e instanceof Error ? e.message : 'Erreur' })

  async function savePassword() {
    setPwMsg(null)
    if (pw.next !== pw.again) return setPwMsg({ ok: false, text: 'Les deux nouveaux mots de passe ne sont pas identiques.' })
    setBusy(true)
    try {
      await api.changePassword(pw.old, pw.next)
      setPw({ old: '', next: '', again: '' })
      setPwMsg({ ok: true, text: 'Mot de passe changé. Tes autres appareils ont été déconnectés.' })
      loadDevs()
    } catch (e) { setPwMsg({ ok: false, text: e instanceof Error ? e.message : 'Erreur' }) }
    setBusy(false)
  }
  async function start() {
    setBusy(true); setMsg(null)
    try { setSetup(await api.twoFaSetup()); setCode('') } catch (e) { fail(e) }
    setBusy(false)
  }
  async function enable() {
    setBusy(true); setMsg(null)
    try { const r = await api.twoFaEnable(code); setCodes(r.backupCodes); setSetup(null); setCode(''); loadTf() } catch (e) { fail(e) }
    setBusy(false)
  }
  async function regen() {
    setBusy(true); setMsg(null)
    try { const r = await api.twoFaBackup(code); setCodes(r.backupCodes); setMode('off'); setCode(''); loadTf() } catch (e) { fail(e) }
    setBusy(false)
  }
  async function disable() {
    setBusy(true); setMsg(null)
    try { await api.twoFaDisable(pwd, code); setMode('off'); setCode(''); setPwd(''); setMsg({ ok: true, text: 'Double sécurité désactivée.' }); loadTf() } catch (e) { fail(e) }
    setBusy(false)
  }

  return (
    <div>
      <label>Changer mon mot de passe</label>
      <p className="muted">8 caractères minimum, pas un mot de passe trop courant. Les autres appareils connectés à ton compte seront déconnectés.</p>
      <input type="password" autoComplete="current-password" placeholder="Mot de passe actuel" value={pw.old} onChange={(e) => setPw({ ...pw, old: e.target.value })} />
      <input type="password" autoComplete="new-password" placeholder="Nouveau mot de passe" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} style={{ marginTop: 6 }} />
      <input type="password" autoComplete="new-password" placeholder="Nouveau mot de passe, encore une fois" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} style={{ marginTop: 6 }} />
      <button style={{ marginTop: 8 }} disabled={busy || !pw.old || !pw.next || !pw.again} onClick={() => void savePassword()}>Changer le mot de passe</button>
      {pwMsg && <p className={pwMsg.ok ? 'ok' : 'error'}>{pwMsg.text}</p>}
      <hr style={{ margin: '18px 0', border: 0, borderTop: '1px solid var(--line)' }} />

      <label>Double sécurité (code à 6 chiffres)</label>
      <p className="muted">Même si quelqu&apos;un trouve ton mot de passe ou vole ta session, il ne pourra pas entrer sans le code de ton téléphone.</p>

      {tf && !tf.enabled && !setup && !codes && <button disabled={busy} onClick={() => void start()}>Activer la double sécurité</button>}

      {setup && (
        <div className="card-inner" style={{ marginTop: 8 }}>
          <p><b>1.</b> Ouvre une appli d&apos;authentification sur ton téléphone (Google Authenticator, Microsoft Authenticator, Aegis, 2FAS…) et ajoute un compte avec cette clé :</p>
          <p style={{ fontFamily: 'monospace', fontSize: 18, letterSpacing: 1, userSelect: 'all', wordBreak: 'break-all' }}>{group(setup.secret)}</p>
          <p className="muted">Sur le téléphone, tu peux aussi toucher : <a href={setup.uri}>ouvrir dans mon appli d&apos;authentification</a></p>
          <p><b>2.</b> Tape le code à 6 chiffres affiché par l&apos;appli :</p>
          <div className="row">
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="123 456" inputMode="numeric" autoComplete="one-time-code" style={{ maxWidth: 160 }} />
            <button disabled={busy || code.replace(/\s/g, '').length !== 6} onClick={() => void enable()}>Valider</button>
            <button className="ghost" onClick={() => setSetup(null)}>Annuler</button>
          </div>
        </div>
      )}

      {codes && (
        <div className="card-inner" style={{ marginTop: 8 }}>
          <p><b>Codes de secours</b> : si tu perds ton téléphone, chacun de ces codes te laisse entrer <b>une seule fois</b>. Note-les maintenant, ils ne seront plus affichés.</p>
          <p style={{ fontFamily: 'monospace', fontSize: 16, columnCount: 2, userSelect: 'all' }}>{codes.map((c) => <span key={c} style={{ display: 'block' }}>{c}</span>)}</p>
          <div className="row">
            <button className="ghost" onClick={() => void navigator.clipboard?.writeText(codes.join('\n'))}>Copier</button>
            <button onClick={() => setCodes(null)}>J&apos;ai noté mes codes</button>
          </div>
        </div>
      )}

      {tf?.enabled && !codes && (
        <>
          <p className="success">✓ Active. Codes de secours restants : {tf.backupLeft}</p>
          {mode === 'off' && (
            <div className="row">
              <button className="ghost" onClick={() => { setMode('regen'); setMsg(null) }}>Nouveaux codes de secours</button>
              <button className="danger" onClick={() => { setMode('disable'); setMsg(null) }}>Désactiver</button>
            </div>
          )}
          {mode !== 'off' && (
            <div className="row" style={{ flexWrap: 'wrap' }}>
              {mode === 'disable' && <input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} placeholder="Mot de passe" autoComplete="current-password" style={{ maxWidth: 200 }} />}
              <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code à 6 chiffres" inputMode="numeric" style={{ maxWidth: 170 }} />
              <button disabled={busy || !code} className={mode === 'disable' ? 'danger' : ''} onClick={() => void (mode === 'disable' ? disable() : regen())}>{mode === 'disable' ? 'Désactiver' : 'Générer'}</button>
              <button className="ghost" onClick={() => { setMode('off'); setCode(''); setPwd('') }}>Annuler</button>
            </div>
          )}
        </>
      )}

      <label style={{ marginTop: 22 }}>Appareils connectés</label>
      <p className="muted">Si tu vois un appareil que tu ne reconnais pas, déconnecte-le et change ton mot de passe.</p>
      {devs.map((d) => (
        <div key={d.id} className="row" style={{ justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid var(--line, #ffffff14)' }}>
          <div>
            <b>{d.name}</b> {d.current && <span className="pill" style={{ marginLeft: 6, background: '#3ba55d33', color: '#3ba55d' }}>cet appareil</span>}
            <div className="muted" style={{ fontSize: 13 }}>Dernière activité {when(d.last)}{d.ip ? ` · réseau ${d.ip}` : ''} · connecté {when(d.created)}</div>
          </div>
          {!d.current && <button className="ghost" onClick={() => void api.revokeSession(d.id).then(loadDevs).catch(fail)}>Déconnecter</button>}
        </div>
      ))}
      {devs.length > 1 && <button className="ghost" style={{ marginTop: 10 }} onClick={() => void api.revokeOtherSessions().then(loadDevs).catch(fail)}>Déconnecter tous les autres appareils</button>}
      {msg && <div className={msg.ok ? 'success' : 'error'} style={{ marginTop: 10 }}>{msg.text}</div>}
    </div>
  )
}
