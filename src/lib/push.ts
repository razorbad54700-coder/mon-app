// Notifications sur le téléphone (appli Android). Le plugin Capacitor « push-notifications » est utilisé via window.Capacitor
// pour que la version web / Windows n'en dépende pas.
import * as api from './api'

type PushPlugin = {
  checkPermissions: () => Promise<{ receive: string }>
  requestPermissions: () => Promise<{ receive: string }>
  register: () => Promise<void>
  createChannel?: (c: { id: string; name: string; description?: string; importance: number; vibration?: boolean }) => Promise<void>
  addListener: (ev: string, cb: (d: { value?: string; error?: string }) => void) => Promise<{ remove: () => void }>
}
const plugin = (): PushPlugin | undefined => (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { PushNotifications?: PushPlugin } } }).Capacitor?.Plugins?.PushNotifications
const isNative = () => Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.())

const KEY = 'monapp.pushToken'
let started = false
export async function startPush(): Promise<void> {
  const P = plugin()
  if (started || !P || !isNative()) return
  started = true
  try {
    await P.createChannel?.({ id: 'messages', name: 'Messages et mentions', description: 'Messages privés, mentions et demandes d\'ami', importance: 4, vibration: true })
    let perm = await P.checkPermissions()
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') perm = await P.requestPermissions()
    if (perm.receive !== 'granted') return
    await P.addListener('registration', (t) => {
      const token = t.value
      if (!token) return
      try { localStorage.setItem(KEY, token) } catch { /* peu importe */ }
      void api.registerPush(token).catch(() => {})
    })
    await P.addListener('registrationError', () => {})
    await P.register()
  } catch {
    started = false
  }
}
// À la déconnexion : ce téléphone ne reçoit plus les notifications de ce compte
export async function stopPush(): Promise<void> {
  let token: string | null = null
  try { token = localStorage.getItem(KEY) } catch { /* rien */ }
  if (token) await api.unregisterPush(token).catch(() => {})
  started = false
}
export const pushSupported = () => Boolean(plugin()) && isNative()
