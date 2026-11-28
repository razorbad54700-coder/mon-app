import type { CSSProperties } from 'react'

export const FONTS: Record<string, string> = {
  sans: 'ui-sans-serif, system-ui, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, Menlo, Consolas, monospace',
  cursive: '"Comic Sans MS", "Brush Script MT", cursive',
  impact: 'Impact, "Arial Black", sans-serif',
  rounded: '"Trebuchet MS", "Arial Rounded MT Bold", sans-serif',
  handwriting: '"Segoe Script", "Bradley Hand", cursive',
  elegant: '"Palatino Linotype", "Book Antiqua", Palatino, serif',
  typewriter: '"Courier New", Courier, monospace',
  fantasy: 'Papyrus, fantasy',
  narrow: '"Arial Narrow", "Roboto Condensed", sans-serif',
  wide: 'Verdana, Geneva, sans-serif',
}
export const FONT_LABELS: Record<string, string> = {
  sans: 'Classique', serif: 'Serif', mono: 'Code', cursive: 'Cursive', impact: 'Impact', rounded: 'Arrondie',
  handwriting: 'Écriture', elegant: 'Élégante', typewriter: 'Machine à écrire', fantasy: 'Fantaisie', narrow: 'Étroite', wide: 'Large',
}

export const gradientCss = (colors: string[], angle = 90) =>
  colors.length >= 2 ? `linear-gradient(${angle}deg, ${colors.join(', ')})` : colors.length === 1 ? colors[0] : ''

type Styled = {
  name_color: string; name_font: string; name_effect: string
  name_colors?: string[]; name_angle?: number; name_anim?: boolean
  name_deco?: { italic?: boolean; underline?: boolean; strike?: boolean; caps?: boolean; lightweight?: boolean; spacing?: number; size?: number }
}

// Style complet du pseudo : couleur / dégradé 2-3 couleurs, police, décorations.
export function nameStyle(color: string, font: string, effect: string, extra?: Omit<Styled, 'name_color' | 'name_font' | 'name_effect'>, roleColor?: string | null): CSSProperties {
  const base: CSSProperties = { fontFamily: FONTS[font] ?? FONTS.sans, fontWeight: 700 }
  const colors = extra?.name_colors ?? []
  const c = roleColor && color === '#ffffff' && effect === 'none' && colors.length === 0 ? roleColor : color
  let out: CSSProperties
  if (colors.length >= 2) {
    const loop = extra?.name_anim ? [...colors, colors[0]] : colors
    out = {
      ...base,
      backgroundImage: gradientCss(loop, extra?.name_angle ?? 90),
      backgroundSize: extra?.name_anim ? '200% 100%' : undefined,
      WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
      animation: extra?.name_anim ? 'slide 3s linear infinite' : undefined,
    }
  } else if (effect === 'glow') out = { ...base, color: c, textShadow: `0 0 8px ${c}, 0 0 16px ${c}` }
  else if (effect === 'gradient')
    out = { ...base, backgroundImage: `linear-gradient(90deg, ${c}, #ff4ecd)`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }
  else out = { ...base, color: c }
  const d = extra?.name_deco
  if (d) {
    if (d.italic) out.fontStyle = 'italic'
    if (d.lightweight) out.fontWeight = 400
    const lines = [d.underline && 'underline', d.strike && 'line-through'].filter(Boolean).join(' ')
    if (lines) out.textDecoration = lines
    if (d.caps) out.textTransform = 'uppercase'
    if (d.spacing) out.letterSpacing = `${d.spacing}px`
    if (d.size) out.fontSize = `${1 + d.size * 0.08}em`
  }
  return out
}
export const styleOf = (u: Styled, roleColor?: string | null) => nameStyle(u.name_color, u.name_font, u.name_effect, u, roleColor)

export const STATUSES = [
  { id: 'online', label: 'En ligne', color: '#23a55a' },
  { id: 'idle', label: 'Inactif', color: '#f0b232' },
  { id: 'dnd', label: 'Ne pas déranger', color: '#f23f43' },
  { id: 'invisible', label: 'Invisible', color: '#80848e' },
  { id: 'offline', label: 'Hors ligne', color: '#80848e' },
] as const

export const statusLabel = (id: string) => STATUSES.find((s) => s.id === id)?.label ?? ''

// Classe CSS des effets animés achetés dans la boutique
export const fxClass = (fx?: string | null) => (fx ? 'fx ' + fx : undefined)
