// Garder l'appel vocal en vie quand l'appli passe en arrière-plan.
// - PC (appli Windows) : on empêche la mise en veille pendant l'appel ; la fenêtre peut se réduire dans la zone de notification.
// - Android : « service au premier plan » avec une notification permanente (sinon Android coupe le micro quelques secondes après).
// - Navigateur / iPhone : on déclare un média en cours de lecture ; le système peut quand même couper le micro (limite des navigateurs).
type Fgs = {
  startForegroundService(o: { id: number; title: string; body: string; smallIcon: string; serviceType?: number; silent?: boolean }): Promise<void>
  stopForegroundService(): Promise<void>
  requestPermissions(): Promise<unknown>
}
type Cap = { isNativePlatform?: () => boolean; getPlatform?: () => string; registerPlugin?: <T>(name: string) => T }
const cap = () => (window as unknown as { Capacitor?: Cap }).Capacitor
const isAndroidApp = () => Boolean(cap()?.isNativePlatform?.() && cap()?.getPlatform?.() === 'android')
let fgs: Fgs | null = null
let fgsOn = false
let asked = false
const MICROPHONE = 128 // ServiceType.Microphone du plugin

export async function setCallActive(on: boolean, opts: { title?: string; withMic?: boolean } = {}) {
  // PC
  try { (window as unknown as { monappDesktop?: { setInCall?: (b: boolean) => void } }).monappDesktop?.setInCall?.(on) } catch { /* ignoré */ }
  // Navigateur : fiche « média en cours » (écran verrouillé, notifications du téléphone)
  try {
    const ms = (navigator as Navigator & { mediaSession?: MediaSession }).mediaSession
    if (ms) {
      if (on) {
        ms.metadata = new MediaMetadata({ title: opts.title || 'Appel vocal', artist: 'MonApp', artwork: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }] })
        ms.playbackState = 'playing'
      } else {
        ms.playbackState = 'none'
        ms.metadata = null
      }
    }
  } catch { /* ignoré */ }
  // Android
  if (!isAndroidApp()) return
  try {
    fgs ??= cap()?.registerPlugin?.<Fgs>('ForegroundService') ?? null
    if (!fgs) return
    if (on) {
      if (fgsOn) return
      if (!asked) { asked = true; await fgs.requestPermissions().catch(() => {}) }
      // Sans micro, Android 14 refuse un service de type « micro » : on ne le démarre alors pas.
      if (opts.withMic === false) return
      await fgs.startForegroundService({ id: 4242, title: 'MonApp — appel vocal en cours', body: opts.title ? `${opts.title} · touche pour revenir à l'appel` : "Touche pour revenir à l'appel", smallIcon: 'ic_call_notif', serviceType: MICROPHONE, silent: true })
      fgsOn = true
    } else if (fgsOn) {
      fgsOn = false
      await fgs.stopForegroundService()
    }
  } catch { /* plugin absent (appli construite sans lui) : l'appel marche, mais Android peut le couper en arrière-plan */ }
}

// Boutons de la fiche média (Chrome Android) : raccrocher / micro
export function setCallHandlers(h: { hangup: () => void; mic: () => void } | null) {
  try {
    const ms = (navigator as Navigator & { mediaSession?: MediaSession }).mediaSession
    if (!ms) return
    for (const [a, fn] of [['hangup', h?.hangup], ['togglemicrophone', h?.mic]] as const) {
      try { ms.setActionHandler(a as MediaSessionAction, fn ? () => fn() : null) } catch { /* action non gérée par ce navigateur */ }
    }
  } catch { /* ignoré */ }
}
