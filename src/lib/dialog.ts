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

// Confirmation stylée (remplace confirm() du navigateur, moche et bloquant)
export type ConfirmReq = { text: string; ok: string; danger: boolean; resolve: (v: boolean) => void }
let curConfirm: ConfirmReq | null = null
export const getConfirm = () => curConfirm
export function askConfirm(text: string, opts: { ok?: string; danger?: boolean } = {}): Promise<boolean> {
  return new Promise((resolve) => {
    curConfirm = { text, ok: opts.ok ?? 'Confirmer', danger: opts.danger ?? true, resolve }
    subs.forEach((f) => f())
  })
}
export function answerConfirm(v: boolean) {
  const c = curConfirm
  curConfirm = null
  subs.forEach((f) => f())
  c?.resolve(v)
}
