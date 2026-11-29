// prompt() n'existe pas dans Electron : on utilise nos propres boîtes de dialogue.
type Req = { title: string; label?: string; value: string; resolve: (v: string | null) => void; multiline?: boolean }
let current: Req | null = null
const subs = new Set<() => void>()
export const getDialog = () => current
export const subscribeDialog = (fn: () => void) => {
  subs.add(fn)
  return () => { subs.delete(fn) }
}
export function askText(title: string, value = '', opts: { label?: string; multiline?: boolean } = {}): Promise<string | null> {
  return new Promise((resolve) => {
    current = { title, value, resolve, ...opts }
    subs.forEach((f) => f())
  })
}
export function closeDialog(v: string | null) {
  const c = current
  current = null
  subs.forEach((f) => f())
  c?.resolve(v)
}
