// Petites icônes SVG (pas d'emoji : elles s'affichent pareil sur tous les appareils)
const P: Record<string, string> = {
  hash: 'M5 9h14M5 15h14M10 4 8 20M16 4l-2 16',
  speaker: 'M11 5 6 9H3v6h3l5 4V5Zm4 3a5 5 0 0 1 0 8m2-11a8 8 0 0 1 0 14',
  megaphone: 'M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Zm14-3a5 5 0 0 1 0 8',
  lock: 'M6 11V8a6 6 0 0 1 12 0v3M5 11h14v10H5z',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Zm-6 9a6 6 0 0 0 12 0m-6 6v3',
  micoff: 'M3 3l18 18M9 9v3a3 3 0 0 0 5 2m1-4V6a3 3 0 0 0-5.5-1.6M6 12a6 6 0 0 0 9 5m3-5a6 6 0 0 1-.3 1.9M12 18v3',
  headphones: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H5a1 1 0 0 1-1-1v-4Zm16 0h-3v5h2a1 1 0 0 0 1-1v-4Z',
  headphonesoff: 'M3 3l18 18M4 15v-3a8 8 0 0 1 12.5-6.6M20 12v3M4 15h3v5H5a1 1 0 0 1-1-1v-4Zm16 0h-3v5h2a1 1 0 0 0 1-1v-4Z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-2a7.6 7.6 0 0 0 0-2l2-1.5-2-3.5-2.3 1a7.6 7.6 0 0 0-1.7-1L15 3h-4l-.4 3a7.6 7.6 0 0 0-1.7 1l-2.3-1-2 3.5 2 1.5a7.6 7.6 0 0 0 0 2l-2 1.5 2 3.5 2.3-1a7.6 7.6 0 0 0 1.7 1l.4 3h4l.4-3a7.6 7.6 0 0 0 1.7-1l2.3 1 2-3.5Z',
  plus: 'M12 5v14M5 12h14',
  chevron: 'm6 9 6 6 6-6',
  chevronr: 'm9 6 6 6-6 6',
  phoneoff: 'M3 3l18 18M5 15c4-5 10-5 14 0l-2 2-3-1v-2c-2-.7-4-.7-6 0v2l-3 1Z',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3Zm9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  screen: 'M3 4h18v12H3Zm5 16h8m-4-4v4',
  record: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z',
  stop: 'M6 6h12v12H6z',
  smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-4-8a4 4 0 0 0 8 0M9 9.5v.5m6-.5v.5',
  gif: 'M4 6h16v12H4zm5 3.5H7v5h2v-2H8m4-3v5m3-5h3m-3 2.5h2.5',
  clip: 'm21 12-8.5 8.5a5 5 0 0 1-7-7L14 5a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 8',
  send: 'M3 12 21 3l-4 18-5-6Zm9 3 9-12',
  x: 'M6 6l12 12M18 6 6 18',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v8m-2-6h3a1.5 1.5 0 0 1 0 3h-2a1.5 1.5 0 0 0 0 3h3',
  users: 'M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1m9-9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm9 9v-1a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  home: 'M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10',
  trash: 'M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13',
  copy: 'M9 9h11v11H9zM5 15V4h11',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5',
  logout: 'M9 4H5v16h4m5-4 4-4-4-4m4 4H9',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4Zm4 4h4',
  pin: 'm14 4 6 6-3 1-3 3 .5 4.5-1.5 1.5L9 14l-5 5m5-5-3-4.5 1.5-1.5L12 9l3-3Z',
  volume: 'M11 5 6 9H3v6h3l5 4V5Z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 5 5',
  reply: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v3',
  edit: 'M4 20h4L19 9l-4-4L4 16Zm9-13 4 4',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0',
  block: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM5.6 5.6l12.8 12.8',
  message: 'M4 5h16v11H9l-5 4Z',
  check: 'm5 12 5 5 9-10',
}

export default function Icon({ name, size = 20 }: { name: keyof typeof P | string; size?: number }) {
  return (
    <svg className="ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name] ?? ''} />
    </svg>
  )
}
