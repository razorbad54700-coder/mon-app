import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../lib/api'
import { useAuth } from '../lib/auth'
import Avatar from '../components/Avatar'
import Icon from '../components/Icon'
import { fxClass, styleOf } from '../lib/nameStyle'

type Tab = 'shop' | 'inv' | 'quests' | 'badges'
type Sort = 'price' | 'price_desc' | 'rarity' | 'name'

const SLOTS: { id: api.ShopSlot; label: string; icon: string }[] = [
  { id: 'name_fx', label: 'Pseudos', icon: '🔤' },
  { id: 'frame', label: 'Cadres', icon: '🖼️' },
  { id: 'banner_fx', label: 'Bannières', icon: '🎞️' },
  { id: 'title', label: 'Titres', icon: '🏷️' },
]
const RLABEL: Record<api.Rarity, string> = { common: 'Commun', rare: 'Rare', epic: 'Épique', legendary: 'Légendaire', mythic: 'Mythique' }
const RORDER: api.Rarity[] = ['common', 'rare', 'epic', 'legendary', 'mythic']
const PAGE = 24

export default function ShopPage() {
  const { profile, update } = useAuth()
  const [eco, setEco] = useState<api.Economy | null>(null)
  const [catalog, setCatalog] = useState<api.ShopCatalog | null>(null)
  const [tab, setTab] = useState<Tab>('shop')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // Filtres du catalogue
  const [slot, setSlot] = useState<api.ShopSlot>('name_fx')
  const [q, setQ] = useState('')
  const [rar, setRar] = useState<'all' | api.Rarity>('all')
  const [fam, setFam] = useState('all')
  const [pal, setPal] = useState('all')
  const [sort, setSort] = useState<Sort>('price')
  const [todo, setTodo] = useState(false) // boutique : cacher ce que je possède déjà
  const [visible, setVisible] = useState(PAGE)
  const [trying, setTrying] = useState<Partial<Record<api.ShopSlot, string>>>({})

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const e = await api.getEconomy()
        if (!alive) return
        setEco(e)
        // Catalogue complet ; si le serveur est ancien, on retombe sur la petite liste
        const c = await api.getShop().catch(() => null)
        if (!alive) return
        setCatalog(c ?? { items: e.shop, palettes: [], families: { name_fx: [], frame: [], banner_fx: [] } })
      } catch (err) {
        if (alive) setMsg({ ok: false, text: err instanceof Error ? err.message : 'Erreur' })
      }
    })()
    return () => { alive = false }
  }, [])

  // Quand un filtre change, on revient à la première page
  useEffect(() => { setVisible(PAGE) }, [tab, slot, q, rar, fam, pal, sort, todo])
  useEffect(() => { setFam('all'); setPal('all') }, [slot])

  const inv = useMemo(() => new Set(eco?.inventory ?? []), [eco])
  const byId = useMemo(() => new Map((catalog?.items ?? []).map((i) => [i.id, i])), [catalog])

  const list = useMemo(() => {
    if (!catalog) return []
    const needle = q.trim().toLowerCase()
    let r = catalog.items.filter((i) => i.slot === slot)
    r = tab === 'inv' ? r.filter((i) => inv.has(i.id)) : r.filter((i) => !i.exclusive)
    if (tab === 'shop' && todo) r = r.filter((i) => !inv.has(i.id))
    if (rar !== 'all') r = r.filter((i) => i.rarity === rar)
    if (fam !== 'all') r = r.filter((i) => i.fam === fam)
    if (pal !== 'all') r = r.filter((i) => i.pal === pal)
    if (needle) r = r.filter((i) => i.name.toLowerCase().includes(needle) || (i.value ?? '').toLowerCase().includes(needle))
    const ro = (i: api.ShopItem) => RORDER.indexOf(i.rarity ?? 'common')
    return [...r].sort((a, b) =>
      sort === 'price' ? a.price - b.price || a.name.localeCompare(b.name, 'fr')
        : sort === 'price_desc' ? b.price - a.price || a.name.localeCompare(b.name, 'fr')
        : sort === 'rarity' ? ro(b) - ro(a) || a.price - b.price
        : a.name.localeCompare(b.name, 'fr'))
  }, [catalog, slot, tab, inv, q, rar, fam, pal, sort, todo])

  if (!profile) return null

  async function run(fn: () => Promise<api.Economy | { reward: number; economy: api.Economy }>, ok?: (r: never) => string) {
    try {
      const r = await fn()
      const e = 'economy' in r ? r.economy : r
      setEco(e)
      setMsg({ ok: true, text: ok ? ok(r as never) : 'OK ✅' })
      await update({}) // rafraîchit le profil (cadre, titre…)
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Erreur' })
    }
  }

  const eq = eco?.equipped ?? {}
  const god = Boolean(eco?.founder)
  const slotCount = (s: api.ShopSlot) => (catalog?.items ?? []).filter((i) => i.slot === s && (tab === 'inv' ? inv.has(i.id) : !i.exclusive)).length

  // Aperçu en haut : ce que j'ai équipé, remplacé par l'objet que j'essaie
  const tFrame = trying.frame ?? profile.frame
  const tNameFx = trying.name_fx ?? profile.name_fx
  const tBanner = trying.banner_fx ?? eq.banner_fx ?? null
  const tTitleItem = trying.title ? byId.get(trying.title) : undefined
  const tTitle = trying.title ? tTitleItem?.value ?? null : profile.title
  const tTitleR = trying.title ? tTitleItem?.rarity ?? null : profile.title_rarity ?? null
  const isTrying = Object.keys(trying).length > 0

  const famList = slot === 'title' ? [] : catalog?.families[slot] ?? []
  const pals = slot === 'title' ? [] : catalog?.palettes ?? []
  const filtered = rar !== 'all' || fam !== 'all' || pal !== 'all' || q.trim() !== '' || todo

  function card(i: api.ShopItem) {
    const owned = inv.has(i.id)
    const worn = eq[i.slot] === i.id
    const stop = (e: React.MouseEvent) => e.stopPropagation()
    return (
      <div key={i.id} className={'shop-item r-' + (i.rarity ?? 'common') + (trying[i.slot] === i.id ? ' trying' : '')} onClick={() => setTrying((t) => ({ ...t, [i.slot]: i.id }))} title="Clique pour l’essayer sur ton profil">
        <Preview item={i} name={profile!.username} avatar={profile!.avatar_url} />
        <div className="ellipsis shop-name" title={i.name}>{i.emoji} {i.name}</div>
        <div className="shop-rar">{RLABEL[i.rarity ?? 'common']}</div>
        {owned
          ? (worn
            ? <button className="small ghost" onClick={(e) => { stop(e); void run(() => api.equipItem(i.slot, null), () => 'Retiré') }}>Retirer</button>
            : <button className="small" onClick={(e) => { stop(e); void run(() => api.equipItem(i.slot, i.id), () => `${i.name} équipé ✅`) }}>Équiper</button>)
          : <button className="small" disabled={!god && (eco?.coins ?? 0) < i.price}
              onClick={(e) => { stop(e); void run(() => api.buyItem(i.id), () => `Acheté : ${i.name} ✅`) }}>{god ? 'Prendre (gratuit)' : `${i.price} pièces`}</button>}
      </div>
    )
  }

  const shown = list.slice(0, visible)

  return (
    <div className="center" style={{ alignItems: 'start' }}>
      <div className="card wide shop-card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h1 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Icon name="coin" size={28} /> {eco ? (god ? '∞' : eco.coins) : '…'}</h1>
          <Link to="/"><button className="ghost small">Retour</button></Link>
        </div>
        {god && <div className="god-note">👑 Mode Fondateur : tous les objets, badges et quêtes sont à toi, gratuitement.</div>}

        <div className="shop-hero">
          <div className={'banner-img ' + (tBanner ?? '')} style={{ height: 64, margin: 0, borderRadius: 0 }} />
          <div className="shop-hero-body">
            <Avatar url={profile.avatar_url} name={profile.username} size={64} frame={tFrame} />
            <div style={{ minWidth: 0 }}>
              <div className={fxClass(tNameFx)} style={{ fontSize: 20, display: 'inline-block', ...styleOf(profile) }}>{profile.username}</div>
              <div>{tTitle && <span className="title-tag" style={{ marginLeft: 0 }} data-r={tTitleR ?? undefined}>{tTitle}</span>}</div>
            </div>
            {isTrying && <button className="small ghost" style={{ marginLeft: 'auto' }} onClick={() => setTrying({})}>Fin de l’essai</button>}
          </div>
        </div>

        {eco && (
          <button className="full" disabled={!eco.daily.canClaim} onClick={() => void run(api.claimDaily, (r: { reward: number }) => `+${r.reward} pièces !`)}>
            {eco.daily.canClaim ? `Récompense du jour : +${eco.daily.reward} pièces` : `Récompense récupérée (série : ${eco.daily.streak} jour${eco.daily.streak > 1 ? 's' : ''})`}
          </button>
        )}

        <div className="tabs">
          {([['shop', '🛍 Boutique'], ['inv', '🎒 Inventaire'], ['quests', '📜 Quêtes'], ['badges', '🏅 Badges']] as [Tab, string][]).map(([id, l]) => (
            <button key={id} className={tab === id ? '' : 'ghost'} onClick={() => setTab(id)}>{l}</button>
          ))}
        </div>

        {eco && !catalog && !msg && (tab === 'shop' || tab === 'inv') && <p className="muted">Chargement du catalogue…</p>}

        {eco && catalog && (tab === 'shop' || tab === 'inv') && (
          <div>
            <div className="shop-slots" role="tablist">
              {SLOTS.map((s) => (
                <button key={s.id} role="tab" aria-selected={slot === s.id} className={'slot-tab' + (slot === s.id ? ' on' : '')} onClick={() => setSlot(s.id)}>
                  <span>{s.icon}</span> {s.label} <em>{slotCount(s.id)}</em>
                </button>
              ))}
            </div>

            <div className="shop-tools">
              <input type="search" placeholder="Rechercher (nom, couleur…)" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher un objet" />
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Trier">
                <option value="price">Prix croissant</option>
                <option value="price_desc">Prix décroissant</option>
                <option value="rarity">Rareté</option>
                <option value="name">Nom (A → Z)</option>
              </select>
              {famList.length > 0 && (
                <select value={fam} onChange={(e) => setFam(e.target.value)} aria-label="Style">
                  <option value="all">Tous les styles</option>
                  {famList.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                </select>
              )}
            </div>

            <div className="shop-chips">
              <button className={'chip' + (rar === 'all' ? ' mine' : '')} onClick={() => setRar('all')}>Toutes raretés</button>
              {RORDER.map((r) => <button key={r} className={'chip rc-' + r + (rar === r ? ' mine' : '')} onClick={() => setRar(rar === r ? 'all' : r)}>{RLABEL[r]}</button>)}
              {tab === 'shop' && <button className={'chip' + (todo ? ' mine' : '')} onClick={() => setTodo(!todo)}>Pas encore possédés</button>}
            </div>

            {pals.length > 0 && (
              <div className="pal-dots" aria-label="Couleur">
                <button className={'pal-dot all' + (pal === 'all' ? ' on' : '')} onClick={() => setPal('all')} title="Toutes les couleurs">∗</button>
                {pals.map((p) => (
                  <button key={p.key} className={'pal-dot' + (pal === p.key ? ' on' : '')} title={p.name} aria-label={p.name}
                    style={{ background: `linear-gradient(135deg, ${p.c1}, ${p.c2})` }} onClick={() => setPal(pal === p.key ? 'all' : p.key)} />
                ))}
              </div>
            )}

            <div className="muted shop-count">
              {list.length} objet{list.length > 1 ? 's' : ''}{filtered ? ' (filtré)' : ''} · clique sur un objet pour l’essayer sur ton profil
              {filtered && <button className="link-btn" onClick={() => { setQ(''); setRar('all'); setFam('all'); setPal('all'); setTodo(false) }}>Tout afficher</button>}
            </div>

            {list.length === 0
              ? <p className="muted" style={{ marginTop: 14 }}>{tab === 'inv' ? 'Rien ici pour le moment : va faire un tour à la boutique.' : 'Aucun objet ne correspond à ces filtres.'}</p>
              : <div className="shop-grid">{shown.map(card)}</div>}

            {list.length > visible && (
              <button className="full ghost" style={{ marginTop: 12 }} onClick={() => setVisible((v) => v + PAGE)}>Afficher plus ({list.length - visible} restants)</button>
            )}
          </div>
        )}

        {eco && tab === 'quests' && (
          <div>
            <p className="muted">{god ? '👑 Fondateur : toutes les quêtes sont considérées comme accomplies.' : '3 nouvelles quêtes chaque jour. Le vocal compte seulement à plusieurs, et pas en sourdine.'}</p>
            {eco.quests.map((q) => (
              <div key={q.id} className="quest">
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span>{q.label}</span><b>+{q.reward} pièces</b>
                </div>
                <div className="bar"><div style={{ width: `${Math.min(100, (q.progress / q.goal) * 100)}%` }} /></div>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span className="muted">{Math.min(q.progress, q.goal)} / {q.goal}</span>
                  <button className="small" disabled={q.claimed || q.progress < q.goal} onClick={() => void run(() => api.claimQuest(q.id), (r: { reward: number }) => `+${r.reward} pièces !`)}>
                    {q.claimed ? (god ? 'Accomplie 👑' : 'Récupérée ✅') : 'Récupérer'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {eco && tab === 'badges' && (
          <div>
            <p className="muted">{eco.badges.filter((b) => b.earned).length} / {eco.badges.length} badges{god ? ' · 👑 tous obtenus' : ''}</p>
            <div className="shop-grid">
              {eco.badges.map((b) => (
                <div key={b.id} className={'shop-item' + (b.earned ? '' : ' locked')}>
                  <div style={{ fontSize: 34 }}>{b.emoji}</div>
                  <b>{b.name}</b>
                  <span className="muted">{b.desc}</span>
                  <span className="muted">{b.earned ? '✅ Obtenu' : b.bonus ? `Récompense : ${b.bonus} pièces` : ''}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {msg && <div className={msg.ok ? 'success' : 'error'} role="status">{msg.text}</div>}
      </div>
    </div>
  )
}

function Preview({ item, name, avatar }: { item: api.ShopItem; name: string; avatar: string | null }) {
  if (item.slot === 'frame') return <div className="shop-prev"><Avatar url={avatar} name={name} size={52} frame={item.id} /></div>
  if (item.slot === 'banner_fx') return <div className={'banner-img ' + item.id} style={{ height: 56, margin: 0, borderRadius: 8, width: '100%' }} />
  if (item.slot === 'name_fx') return <div className="shop-prev"><span className={'fx ' + item.id} style={{ fontWeight: 700, fontSize: 18, color: '#fff' }}>{name}</span></div>
  return <div className="shop-prev"><span className="title-tag" style={{ marginLeft: 0 }} data-r={item.rarity}>{item.value}</span></div>
}
