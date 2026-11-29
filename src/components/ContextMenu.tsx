import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Icon from './Icon'

export type MenuItem =
  | { sep: true }
  | {
      label: string
      icon?: string
      onClick?: () => void
      checked?: boolean // case à cocher
      radio?: boolean // pastille « sélectionné »
      danger?: boolean
      disabled?: boolean
      hint?: string
      sub?: MenuItem[]
    }

// Menu « clic droit » : suit la souris, reste dans l'écran, se ferme avec Échap ou un clic ailleurs.
export default function ContextMenu({ x, y, items, onClose }: { x: number; y: number; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x, y })
  const [open, setOpen] = useState<number | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    setPos({ x: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)), y: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) })
  }, [x, y])
  useEffect(() => {
    const close = () => onClose()
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('click', close)
    window.addEventListener('blur', close)
    window.addEventListener('resize', close)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('blur', close)
      window.removeEventListener('resize', close)
      window.removeEventListener('keydown', key)
    }
  }, [onClose])

  const flip = pos.x > window.innerWidth - 480
  return (
    <div className="ctxmenu" ref={ref} style={{ left: pos.x, top: pos.y }} onContextMenu={(e) => e.preventDefault()} onClick={(e) => e.stopPropagation()}>
      {items.map((it, i) =>
        'sep' in it ? (
          <div key={i} className="ctx-sep" />
        ) : (
          <div key={i} className="ctx-wrap" onMouseEnter={() => setOpen(it.sub ? i : null)}>
            <button
              className={'ctx-item' + (it.danger ? ' danger' : '') + (open === i ? ' open' : '')}
              disabled={it.disabled}
              onClick={() => {
                if (it.sub) return setOpen(open === i ? null : i)
                it.onClick?.()
                onClose()
              }}
            >
              <span className="ctx-label">{it.label}</span>
              {it.hint && <span className="ctx-hint">{it.hint}</span>}
              {it.checked !== undefined && <span className={'ctx-check' + (it.checked ? ' on' : '')}>{it.checked && <Icon name="check" size={12} />}</span>}
              {it.radio !== undefined && <span className={'ctx-radio' + (it.radio ? ' on' : '')} />}
              {it.icon && <Icon name={it.icon} size={16} />}
              {it.sub && <Icon name="chevronr" size={14} />}
            </button>
            {it.sub && open === i && (
              <div className={'ctxmenu sub' + (flip ? ' left' : '')}>
                {it.sub.map((s, j) =>
                  'sep' in s ? (
                    <div key={j} className="ctx-sep" />
                  ) : (
                    <button key={j} className={'ctx-item' + (s.danger ? ' danger' : '')} disabled={s.disabled} onClick={() => { s.onClick?.(); onClose() }}>
                      <span className="ctx-label">{s.label}</span>
                      {s.checked !== undefined && <span className={'ctx-check' + (s.checked ? ' on' : '')}>{s.checked && <Icon name="check" size={12} />}</span>}
                      {s.radio !== undefined && <span className={'ctx-radio' + (s.radio ? ' on' : '')} />}
                    </button>
                  ),
                )}
              </div>
            )}
          </div>
        ),
      )}
    </div>
  )
}
