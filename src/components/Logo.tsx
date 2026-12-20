// Logo de MonApp : une bulle de discussion néon avec une onde sonore (messages + vocal).
import { useId } from 'react'

export default function Logo({ size = 88, className = '', live = false }: { size?: number; className?: string; live?: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const ring = `ring-${uid}`
  const bar = `bar-${uid}`
  const glow = `glow-${uid}`
  const bubble = 'M192 112H320A92 92 0 0 1 412 204V252A92 92 0 0 1 320 344H268L204 404Q196 412 194 400L192 344A92 92 0 0 1 100 252V204A92 92 0 0 1 192 112Z'
  return (
    <svg className={'logo ' + (live ? 'logo-live ' : '') + className} width={size} height={size} viewBox="0 0 512 512" role="img" aria-label="MonApp">
      <defs>
        <linearGradient id={ring} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff5d8f" /><stop offset=".55" stopColor="#8b5cff" /><stop offset="1" stopColor="#3ee6c4" /></linearGradient>
        <linearGradient id={bar} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#ffc8e0" /></linearGradient>
        <filter id={glow} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14" /></filter>
      </defs>
      <path d={bubble} fill="none" stroke={`url(#${ring})`} strokeWidth="30" strokeLinejoin="round" opacity=".55" filter={`url(#${glow})`} />
      <path d={bubble} fill="rgba(139,92,255,.16)" stroke={`url(#${ring})`} strokeWidth="26" strokeLinejoin="round" />
      <g fill={`url(#${bar})`}>
        <rect className="logo-b logo-b1" x="170" y="202" width="22" height="52" rx="11" />
        <rect className="logo-b logo-b2" x="206" y="178" width="22" height="100" rx="11" />
        <rect className="logo-b logo-b3" x="245" y="158" width="22" height="140" rx="11" />
        <rect className="logo-b logo-b4" x="284" y="184" width="22" height="88" rx="11" />
        <rect className="logo-b logo-b5" x="320" y="206" width="22" height="44" rx="11" />
      </g>
    </svg>
  )
}
