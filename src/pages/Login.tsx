import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { getServerAddress, googleFlow, isHosted, ping, serverLocked, setServerAddress } from '../lib/api'

export default function Login() {
  const { login, retry } = useAuth()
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
      setError(err instanceof Error ? err.message : 'Erreur')
    }
    setGoogleMsg(null)
    setLoading(false)
  }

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
