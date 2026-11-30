// Jauge de signal à 4 barres (comme un réseau mobile) : verte, jaune ou rouge selon la latence et les pertes réelles.
export type SignalLevel = 0 | 1 | 2 | 3 | 4
export type SignalTone = 'ok' | 'mid' | 'bad' | 'none'

export function signalQuality(ping: number | null, loss: number | null): { level: SignalLevel; tone: SignalTone } {
  if (ping == null) return { level: 0, tone: 'none' }
  const l = loss ?? 0
  if (ping <= 70 && l < 1) return { level: 4, tone: 'ok' }
  if (ping <= 120 && l < 3) return { level: 3, tone: 'ok' }
  if (ping <= 220 && l < 6) return { level: 2, tone: 'mid' }
  return { level: 1, tone: 'bad' }
}

export default function SignalBars({ ping, loss, size = 18 }: { ping: number | null; loss: number | null; size?: number }) {
  const { level, tone } = signalQuality(ping, loss)
  const tip = ping == null
    ? 'Connecté - Mesure de la latence…'
    : `Connecté - Latence : ${ping}ms - Paquets perdus : ${loss ?? 0}%`
  return (
    <span className={'sigbars ' + tone} title={tip} role="img" aria-label={tip} style={{ height: size }}>
      {[1, 2, 3, 4].map((i) => <i key={i} className={i <= level ? 'on' : ''} style={{ height: 25 + i * 18 + '%' }} />)}
    </span>
  )
}
