import { gradientCss } from '../lib/nameStyle'

// 0 à 3 couleurs (1 = unie, 2-3 = dégradé) + angle
export default function ColorsEditor({
  colors, angle, onChange, max = 3, noAngle,
}: { colors: string[]; angle: number; onChange: (c: string[], a: number) => void; max?: number; noAngle?: boolean }) {
  const set = (i: number, v: string) => onChange(colors.map((c, j) => (j === i ? v : c)), angle)
  return (
    <div>
      <div className="colors">
        {colors.map((c, i) => (
          <span key={i} className="row" style={{ gap: 4 }}>
            <input type="color" value={c} onChange={(e) => set(i, e.target.value)} />
            <button type="button" className="small ghost" title="Retirer cette couleur" onClick={() => onChange(colors.filter((_, j) => j !== i), angle)}>×</button>
          </span>
        ))}
        {colors.length < max && <button type="button" className="small ghost" onClick={() => onChange([...colors, colors.at(-1) ?? '#5865f2'], angle)}>+ couleur</button>}
        {colors.length > 0 && <button type="button" className="small danger" onClick={() => onChange([], angle)}>Aucune</button>}
      </div>
      {colors.length >= 2 && !noAngle && (
        <div className="row" style={{ marginTop: 6 }}>
          <span className="muted">Angle {angle}°</span>
          <input type="range" min={0} max={360} value={angle} onChange={(e) => onChange(colors, Number(e.target.value))} />
        </div>
      )}
      {colors.length > 0 && <div style={{ height: 14, borderRadius: 7, marginTop: 6, background: gradientCss(colors, angle) }} />}
    </div>
  )
}
