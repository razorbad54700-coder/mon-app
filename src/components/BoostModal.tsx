import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import Avatar from './Avatar'
import Icon from './Icon'

export default function BoostModal({ server, me, onClose, onChanged }: { server: api.ServerInfo; me: api.User; onClose: () => void; onChanged: () => void }) {
  const [info, setInfo] = useState<api.BoostInfo | null>(null)
  const [n, setN] = useState(1)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => { api.getBoosts(server.id).then(setInfo).catch((e) => setMsg({ ok: false, text: e instanceof Error ? e.message : 'Erreur' })) }, [server.id])
  useEffect(load, [load])

  async function pay(method: 'coins' | 'card') {
    setBusy(true)
    try {
      const r = await api.boostServer(server.id, n, method)
      setMsg({ ok: true, text: `Merci ! 🚀 Le serveur est niveau ${r.level}.` })
      load()
      onChanged()
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Erreur' }) }
    setBusy(false)
  }

  const steps = info?.steps ?? [2, 7, 14]
  const max = steps[steps.length - 1]
  const pct = info ? Math.min(100, (info.count / max) * 100) : 0
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal boost">
        <div className="boost-hero">
          <div className="boost-rocket"><Icon name="rocket" size={38} /></div>
          <h2>Boosts de {server.name}</h2>
          <p>Booste le serveur pour débloquer des avantages pour <b>tous</b> ses membres.</p>
          <button className="iconbtn boost-x" onClick={onClose}><Icon name="x" size={18} /></button>
        </div>
        {!info ? <p className="muted">Chargement…</p> : (
          <>
            <div className="boost-level">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <b>Niveau {info.level}</b><span className="muted">{info.count} boost{info.count > 1 ? 's' : ''}{info.next ? ` · prochain niveau à ${info.next}` : ' · niveau maximum 🎉'}</span>
              </div>
              <div className="boost-bar"><div style={{ width: pct + '%' }} />{steps.map((s, i) => <i key={s} className={info.count >= s ? 'on' : ''} style={{ left: (s / max) * 100 + '%' }}>{i + 1}</i>)}</div>
            </div>
            <div className="boost-perks">
              {info.perks.map((p) => (
                <div key={p.level} className={'perk' + (info.level >= p.level ? ' on' : '')}><span className="perk-lv">Niv. {p.level}</span><span>{p.text}</span>{info.level >= p.level && <Icon name="check" size={16} />}</div>
              ))}
            </div>
            <div className="boost-buy">
              <div className="row">
                <label className="muted" style={{ margin: 0 }}>Nombre de boosts</label>
                <select style={{ width: 'auto' }} value={n} onChange={(e) => setN(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((k) => <option key={k} value={k}>{k}</option>)}</select>
                <span className="grow" />
                <b>{me.founder ? 'Gratuit 👑' : `${info.price * n} 🪙`}</b>
              </div>
              <div className="row" style={{ marginTop: 10 }}>
                <button className="boostbtn" disabled={busy} onClick={() => void pay('coins')}><Icon name="coin" size={16} /> Booster avec mes pièces</button>
                <button className="ghost" disabled={busy} onClick={() => void pay('card')}>💳 Payer par carte</button>
              </div>
              <p className="muted small" style={{ margin: '8px 0 0' }}>Chaque boost dure {info.days} jours. Tu en as {info.mine} sur ce serveur. Le paiement par carte n’est pas encore branché : il faudra un compte de paiement et un serveur en https.</p>
            </div>
            {info.boosters.length > 0 && (
              <div className="boosters"><span className="muted">Merci à :</span>{info.boosters.map((b) => <span key={b.user.id} className="booster"><Avatar url={b.user.avatar_url} name={b.user.username} size={22} /> {b.user.username} ×{b.count}</span>)}</div>
            )}
          </>
        )}
        {msg && <div className={msg.ok ? 'ok' : 'error'} style={{ marginTop: 10 }} onClick={() => setMsg(null)}>{msg.text}</div>}
      </div>
    </div>
  )
}
