// Petits éléments d'interface partagés : état vide, chargement, aide à la lecture.
import type { ReactNode } from 'react'

export function Empty({ icon = '✨', title, text, action }: { icon?: string; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-ic" aria-hidden="true">{icon}</div>
      <b>{title}</b>
      {text && <span className="muted">{text}</span>}
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  )
}

export function Skeleton({ lines = 3, height = 14 }: { lines?: number; height?: number }) {
  return (
    <div className="skeleton" aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => <span key={i} className="sk" style={{ height, width: `${92 - ((i * 17) % 38)}%` }} />)}
    </div>
  )
}

export function Spinner({ label }: { label?: string }) {
  return <span className="inline-spin" role="status">{<span className="spinner" aria-hidden="true" />}{label}</span>
}
