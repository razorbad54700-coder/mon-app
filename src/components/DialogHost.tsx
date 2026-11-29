import { useEffect, useState } from 'react'
import { closeDialog, getDialog, subscribeDialog } from '../lib/dialog'

export default function DialogHost() {
  const [, tick] = useState(0)
  const d = getDialog()
  const [val, setVal] = useState('')
  useEffect(() => subscribeDialog(() => { tick((n) => n + 1); setVal(getDialog()?.value ?? '') }), [])
  if (!d) return null
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && closeDialog(null)}>
      <form className="modal sm" onSubmit={(e) => { e.preventDefault(); closeDialog(val) }}>
        <h3>{d.title}</h3>
        {d.label && <p className="muted">{d.label}</p>}
        {d.multiline ? <textarea autoFocus rows={3} value={val} onChange={(e) => setVal(e.target.value)} /> : <input autoFocus value={val} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && closeDialog(null)} />}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
          <button type="button" className="ghost" onClick={() => closeDialog(null)}>Annuler</button>
          <button type="submit">OK</button>
        </div>
      </form>
    </div>
  )
}
