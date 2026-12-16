// Petites notifications qui apparaissent puis disparaissent (« Copié », « Enregistré », erreurs…)
export type ToastKind = 'ok' | 'error' | 'info'
export type ToastItem = { id: number; text: string; kind: ToastKind }
let items: ToastItem[] = []
let seq = 1
const subs = new Set<() => void>()
export const getToasts = () => items
export const subscribeToasts = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn) } }
const emit = () => subs.forEach((f) => f())
export function dismissToast(id: number) { items = items.filter((t) => t.id !== id); emit() }
export function toast(text: string, kind: ToastKind = 'info', ms = kind === 'error' ? 6000 : 3200) {
  const id = seq++
  items = [...items.slice(-3), { id, text, kind }]
  emit()
  window.setTimeout(() => dismissToast(id), ms)
}
export const toastError = (e: unknown) => toast(e instanceof Error ? e.message : 'Une erreur est survenue', 'error')
