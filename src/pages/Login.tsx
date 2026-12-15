import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { getServerAddress, googleFlow, isHosted, NeedTwoFactor, ping, serverLocked, setServerAddress } from '../lib/api'

export default function Login() {
  const { login, login2fa, retry } = useAuth()
  const [ticket, setTicket] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [googleMsg, setGoogleMsg] = useState<string | null>(null)
  const [address, setAddress] = useState(getServerAddress())
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      setServerAddress(address)
      await login(username, password)
    } catch (err) {
      if (err instanceof NeedTwoFactor) setTicket(err.ticket)
      else setError(err instanceof Error ? err.message : 'Erreur')
      setLoading(false)
    }
  }

  async function onCode(e: React.FormEvent) {
    e.preventDefault()
    if (!ticket) return
    setLoading(true)
    setError(null)
    try {
      await login2fa(ticket, code)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur')
      setLoading(false)
    }
  }

  async function onGoogle() {
    setError(null)
    setLoading(true)
    try {
      setServerAddress(address)
      const info = await ping(address)
      if (!info.google) throw new Error("La connexion Google n'est pas activée sur ce serveur.")
      await googleFlow({ onWait: () => setGoogleMsg('Une page Google s\'est ouverte dans ton navigateur : connecte-toi, puis reviens ici…') })
      retry()
    } catch (err) {
      if (err instanceof NeedTwoFactor) setTicket(err.ticket)
      else setError(err instanceof Error ? err.message : 'Erreur')
    }
    setGoogleMsg(null)
    setLoading(false)
  }

  if (ticket)
    return (
      <div className="center">
        <form className="card auth-card" onSubmit={onCode}>
          <div className="brand"><span className="brand-mark" aria-hidden="true">M</span><span className="brand-name">MonApp</span></div>
          <h1>Double sécurité</h1>
          <p className="muted lead">Entre le code à 6 chiffres de ton appli d&apos;authentification (ou un code de secours).</p>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="123 456" inputMode="numeric" autoComplete="one-time-code" autoFocus required />
          {error && <div className="error">{error}</div>}
          <button className="full" disabled={loading}>{loading ? '…' : 'Valider'}</button>
          <button type="button" className="full ghost" onClick={() => { setTicket(null); setCode(''); setError(null) }}>Retour</button>
        </form>
      </div>
    )

  return (
    <div className="center">
      <form className="card auth-card" onSubmit={onSubmit}>
        <div className="brand"><span className="brand-mark" aria-hidden="true">M</span><span className="brand-name">MonApp</span></div>
        <h1>Content de te revoir !</h1>
        <p className="muted lead">Connecte-toi pour retrouver tes amis.</p>
        {!serverLocked && !isHosted && (
          <>
            <label>Adresse du serveur</label>
            <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="http://localhost:3000" required autoCapitalize="none" autoCorrect="off" />
          </>
        )}
        <label>Pseudo</label>
        <input value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="username" />
        <label>Mot de passe</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        {error && <div className="error">{error}</div>}
        <button className="full" disabled={loading}>{loading ? '…' : 'Connexion'}</button>
        <button type="button" className="full ghost" disabled={loading || !address} onClick={() => void onGoogle()}>🔵 Continuer avec Google</button>
        {googleMsg && <div className="muted" style={{ marginTop: 8 }}>{googleMsg}</div>}
        <div className="links">
          <span className="muted">Pas de compte ?</span>
          <Link to="/signup">Créer un compte</Link>
        </div>
      </form>
    </div>
  )
}
