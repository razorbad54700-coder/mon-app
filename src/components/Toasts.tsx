import { useEffect, useState } from 'react'
import { dismissToast, getToasts, subscribeToasts } from '../lib/toast'

export default function Toasts() {
  const [, tick] = useState(0)
  useEffect(() => subscribeToasts(() => tick((n) => n + 1)), [])
  const list = getToasts()
  if (!list.length) return null
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <button key={t.id} className={'app-toast ' + t.kind} onClick={() => dismissToast(t.id)} title="Fermer">
          <span className="app-toast-ic" aria-hidden="true">{t.kind === 'ok' ? '✓' : t.kind === 'error' ? '!' : 'i'}</span>
          <span>{t.text}</span>
        </button>
      ))}
    </div>
  )
}
