import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../lib/api'
import { useAuth } from '../lib/auth'
import Avatar from '../components/Avatar'
import Icon from '../components/Icon'
import { fxClass, styleOf } from '../lib/nameStyle'
import { toast } from '../lib/toast'
import { Empty } from '../components/Ui'

type Tab = 'shop' | 'daily' | 'inv' | 'social' | 'quests' | 'badges'
type Sort = 'price' | 'price_desc' | 'rarity' | 'name'

const SLOTS: { id: api.ShopSlot; label: string; icon: string }[] = [
  { id: 'name_fx', label: 'Pseudos', icon: '🔤' },
  { id: 'frame', label: 'Cadres', icon: '🖼️' },
  { id: 'banner_fx', label: 'Bannières', icon: '🎞️' },
  { id: 'title', label: 'Titres', icon: '🏷️' },
  { id: 'profile_fx', label: 'Effets de profil', icon: '✨' },
]
const RLABEL: Record<api.Rarity, string> = { common: 'Commun', rare: 'Rare', epic: 'Épique', legendary: 'Légendaire', mythic: 'Mythique' }
const RORDER: api.Rarity[] = ['common', 'rare', 'epic', 'legendary', 'mythic']
const PAGE = 24

export default function ShopPage() {
  const { profile, update } = useAuth()
  const [eco, setEco] = useState<api.Economy | null>(null)
  const [catalog, setCatalog] = useState<api.ShopCatalog | null>(null)
  const [tab, setTab] = useState<Tab>('shop')
  // Les retours (acheté, équipé, erreur…) passent par les notifications flottantes
  const setMsg = (m: { ok: boolean; text: string }) => toast(m.text, m.ok ? 'ok' : 'error')
  const [loadFail, setLoadFail] = useState(false)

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
  const [season, setSeason] = useState('all')
  const [daily, setDaily] = useState<api.DailyShop | null>(null)
  const [friends, setFriends] = useState<api.User[]>([])
  const [trades, setTrades] = useState<api.Trade[]>([])
  const [giftFor, setGiftFor] = useState<api.ShopItem | null>(null)
  const [giftTo, setGiftTo] = useState('')
  const [tTo, setTTo] = useState('')
  const [tGive, setTGive] = useState('')
  const [tWant, setTWant] = useState('')
  const [tQ, setTQ] = useState('')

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
        setCatalog(c ?? { items: e.shop, palettes: [], families: { name_fx: [], frame: [], banner_fx: [], profile_fx: [] } })
        api.getDailyShop().then((d) => { if (alive) setDaily(d) }).catch(() => {})
        api.getFriends().then((f) => { if (alive) setFriends(f.friends) }).catch(() => {})
        api.listTrades().then((t) => { if (alive) setTrades(t) }).catch(() => {})
      } catch (err) {
        if (alive) { setLoadFail(true); setMsg({ ok: false, text: err instanceof Error ? err.message : 'Erreur' }) }
      }
    })()
    return () => { alive = false }
  }, [])

  // Quand un filtre change, on revient à la première page
  useEffect(() => { setVisible(PAGE) }, [tab, slot, q, rar, fam, pal, sort, todo, season])
  useEffect(() => { setFam('all'); setPal('all') }, [slot])

  const inv = useMemo(() => new Set(eco?.inventory ?? []), [eco])
  const byId = useMemo(() => new Map((catalog?.items ?? []).map((i) => [i.id, i])), [catalog])
  const dailyMap = useMemo(() => new Map((daily?.items ?? []).map((d) => [d.id, d])), [daily])
  const seasonOn = useMemo(() => new Set((daily?.seasons ?? []).filter((s) => s.active).map((s) => s.key)), [daily])

  const list = useMemo(() => {
    if (!catalog) return []
    const needle = q.trim().toLowerCase()
    let r = catalog.items.filter((i) => i.slot === slot)
    r = tab === 'inv' ? r.filter((i) => inv.has(i.id)) : r.filter((i) => !i.exclusive)
    if (tab === 'shop' && season === 'none') r = r.filter((i) => !i.season)
    else if (tab === 'shop' && season !== 'all') r = r.filter((i) => i.season === season)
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
  }, [catalog, slot, tab, inv, q, rar, fam, pal, sort, todo, season])

  if (!profile) return null

  async function run(fn: () => Promise<api.Economy | { reward: number; economy: api.Economy }>, ok?: (r: never) => string) {
    try {
      const r = await fn()
      const e = 'economy' in r ? r.economy : r
      setEco(e)
      setMsg({ ok: true, text: ok ? ok(r as never) : 'OK' })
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
  const tPfx = trying.profile_fx ?? eq.profile_fx ?? null
  const isTrying = Object.keys(trying).length > 0

  const famList = slot === 'title' ? [] : catalog?.families[slot] ?? []
  const pals = slot === 'title' ? [] : catalog?.palettes ?? []
  const filtered = rar !== 'all' || fam !== 'all' || pal !== 'all' || q.trim() !== '' || todo || season !== 'all'

  async function sendGift() {
    if (!giftFor || !giftTo) return
    try {
      const r = await api.giftItem(giftTo, giftFor.id)
      setEco(r.economy as api.Economy)
      setMsg({ ok: true, text: `Cadeau envoyé : ${giftFor.name} 🎁` })
      setGiftFor(null)
      await update({})
    } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : 'Erreur' }) }
  }
  async function refreshTrades() { setTrades(await api.listTrades().catch(() => trades)) }
  async function answer(id: string, action: 'accept' | 'decline' | 'cancel') {
    try {
      await api.answerTrade(id, action)
      setMsg({ ok: true, text: action === 'accept' ? 'Échange effectué 🔁' : action === 'decline' ? 'Échange refusé' : 'Proposition annulée' })
      setEco(await api.getEconomy())
      await refreshTrades()
      await update({})
    } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : 'Erreur' }); await refreshTrades() }
  }
  async function propose() {
    try {
      await api.proposeTrade(tTo, tGive, tWant)
      setMsg({ ok: true, text: 'Proposition envoyée 🔁' })
      setTGive(''); setTWant('')
      await refreshTrades()
    } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : 'Erreur' }) }
  }
  const itemName = (id: string) => byId.get(id)?.name ?? id

  function card(i: api.ShopItem) {
    const owned = inv.has(i.id)
    const worn = eq[i.slot] === i.id
    const dp = dailyMap.get(i.id)
    const price = dp?.price ?? i.price
    const offSeason = Boolean(i.season) && !god && !seasonOn.has(i.season as string) && daily !== null
    const sea = i.season ? daily?.seasons.find((s) => s.key === i.season) : undefined
    const stop = (e: React.MouseEvent) => e.stopPropagation()
    return (
      <div key={i.id} className={'shop-item r-' + (i.rarity ?? 'common') + (trying[i.slot] === i.id ? ' trying' : '')} onClick={() => setTrying((t) => ({ ...t, [i.slot]: i.id }))} title="Clique pour l’essayer sur ton profil">
        {dp && <span className="off-tag">-{dp.off}%</span>}
        {sea && <span className="season-tag" title={sea.label}>{sea.emoji}</span>}
        <Preview item={i} name={profile!.username} avatar={profile!.avatar_url} />
        <div className="ellipsis shop-name" title={i.name}>{i.emoji} {i.name}</div>
        <div className="shop-rar">{RLABEL[i.rarity ?? 'common']}</div>
        {owned
          ? (worn
            ? <button className="small ghost" onClick={(e) => { stop(e); void run(() => api.equipItem(i.slot, null), () => 'Retiré') }}>Retirer</button>
            : <button className="small" onClick={(e) => { stop(e); void run(() => api.equipItem(i.slot, i.id), () => `${i.name} équipé`) }}>Équiper</button>)
          : <button className="small" disabled={offSeason || (!god && (eco?.coins ?? 0) < price)}
              onClick={(e) => { stop(e); void run(() => api.buyItem(i.id), () => `Acheté : ${i.name}`) }}>
              {god ? 'Prendre (gratuit)' : offSeason ? 'Hors saison' : <>{dp && <span className="old-price">{dp.orig}</span>}{price} pièces</>}
            </button>}
        {!i.exclusive && !offSeason && friends.length > 0 && (
          <button className="gift-btn" title="Offrir à un ami" aria-label="Offrir à un ami" onClick={(e) => { stop(e); setGiftFor(i); setGiftTo(friends[0]?.id ?? '') }}>🎁</button>
        )}
      </div>
    )
  }

  const shown = list.slice(0, visible)

  return (
    <div className="center shop-page">
      <div className="shop-layout">
        <aside className="shop-side">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h1 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Icon name="coin" size={28} /> {eco ? (god ? '∞' : eco.coins) : '…'}</h1>
          <Link to="/"><button className="ghost small">Retour</button></Link>
        </div>
        {god && <div className="god-note">👑 Mode Fondateur : tous les objets, badges et quêtes sont à toi, gratuitement.</div>}

        <div className="shop-hero">
          <div className={'banner-img ' + (tBanner ?? '')} style={{ height: 64, margin: 0, borderRadius: 0 }} />
          {tPfx && <div className={'pfx ' + tPfx} aria-hidden="true" />}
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
            {eco.daily.canClaim ? `Récompense du jour : +${eco.daily.reward} pièces${eco.daily.savesStreak ? ' (ça sauve ta série !)' : ''}` : `Récompense récupérée (série : ${eco.daily.streak} jour${eco.daily.streak > 1 ? 's' : ''})`}
          </button>
        )}

        <div className="tabs shop-vtabs" role="tablist">
          {([['shop', '🛍 Boutique'], ['daily', '🔥 Du jour'], ['inv', '🎒 Inventaire'], ['social', '🎁 Cadeaux & échanges'], ['quests', '📜 Quêtes'], ['badges', '🏅 Badges']] as [Tab, string][]).map(([id, l]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : 'ghost'} onClick={() => setTab(id)}>{l}</button>
          ))}
        </div>

        </aside>
        <section className="shop-main">
        {!eco && !loadFail && <div className="skeleton" aria-busy="true"><span className="sk" style={{ height: 38 }} /><span className="sk" style={{ height: 170 }} /><span className="sk" style={{ height: 170 }} /></div>}
        {loadFail && <Empty icon="🛍️" title="La boutique ne se charge pas" text="Vérifie ta connexion au serveur, puis recharge la page." />}
        {eco && !catalog && (tab === 'shop' || tab === 'inv') && <div className="skeleton" aria-busy="true"><span className="sk" style={{ height: 170 }} /><span className="sk" style={{ height: 170 }} /></div>}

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

            {tab === 'shop' && (daily?.seasons.length ?? 0) > 0 && (
              <div className="season-chips" aria-label="Saisons">
                <button className={'chip' + (season === 'all' ? ' mine' : '')} onClick={() => setSeason('all')}>Tout</button>
                <button className={'chip' + (season === 'none' ? ' mine' : '')} onClick={() => setSeason('none')}>Permanent</button>
                {daily?.seasons.map((s) => (
                  <button key={s.key} className={'chip' + (season === s.key ? ' mine' : '') + (s.active ? '' : ' off')} onClick={() => setSeason(season === s.key ? 'all' : s.key)}
                    title={s.active ? `En cours jusqu’au ${new Date(s.end).toLocaleDateString('fr-FR')}` : `Revient le ${new Date(s.start).toLocaleDateString('fr-FR')}`}>
                    {s.emoji} {s.label}{s.active ? ' · en cours' : ''}
                  </button>
                ))}
              </div>
            )}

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
              {filtered && <button className="link-btn" onClick={() => { setQ(''); setRar('all'); setFam('all'); setPal('all'); setTodo(false); setSeason('all') }}>Tout afficher</button>}
            </div>

            {list.length === 0
              ? <p className="muted" style={{ marginTop: 14 }}>{tab === 'inv' ? 'Rien ici pour le moment : va faire un tour à la boutique.' : 'Aucun objet ne correspond à ces filtres.'}</p>
              : <div className="shop-grid">{shown.map(card)}</div>}

            {list.length > visible && (
              <button className="full ghost" style={{ marginTop: 12 }} onClick={() => setVisible((v) => v + PAGE)}>Afficher plus ({list.length - visible} restants)</button>
            )}
          </div>
        )}

        {giftFor && (
          <div className="panel-box" role="dialog" aria-label="Offrir un objet">
            <b>🎁 Offrir « {giftFor.name} »</b>
            <span className="muted">Prix : {dailyMap.get(giftFor.id)?.price ?? giftFor.price} pièces, payées par toi. Ton ami reçoit l’objet dans son inventaire.</span>
            <select value={giftTo} onChange={(e) => setGiftTo(e.target.value)} aria-label="Ami">
              {friends.map((f) => <option key={f.id} value={f.id}>{f.username}</option>)}
            </select>
            <div className="row">
              <button className="small" disabled={!giftTo} onClick={() => void sendGift()}>Envoyer le cadeau</button>
              <button className="small ghost" onClick={() => setGiftFor(null)}>Annuler</button>
            </div>
          </div>
        )}

        {eco && catalog && tab === 'daily' && (
          <div>
            <div className="daily-head">
              <b>🔥 Offres du jour : -30 % (et -50 % sur la première)</b>
              <span className="muted">{daily ? `Renouvelées à minuit (dans ${Math.max(0, Math.floor((daily.endsAt - Date.now()) / 3600e3))} h)` : 'Chargement…'}</span>
            </div>
            {daily && daily.items.length === 0 && <p className="muted">Pas d’offre aujourd’hui.</p>}
            <div className="shop-grid">{(daily?.items ?? []).map((d) => byId.get(d.id)).filter((x): x is api.ShopItem => Boolean(x)).map(card)}</div>
          </div>
        )}

        {eco && catalog && tab === 'social' && (
          <div>
            <div className="panel-box">
              <b>🎁 Offrir un objet</b>
              <span className="muted">Dans l’onglet Boutique, clique sur le petit 🎁 d’un objet pour l’offrir à un ami (max 10 cadeaux par heure).</span>
            </div>
            <div className="panel-box">
              <b>🔁 Proposer un échange</b>
              {friends.length === 0 ? <span className="muted">Ajoute d’abord des amis pour échanger avec eux.</span> : (
                <>
                  <select value={tTo} onChange={(e) => setTTo(e.target.value)} aria-label="Avec qui">
                    <option value="">Avec qui ?</option>
                    {friends.map((f) => <option key={f.id} value={f.id}>{f.username}</option>)}
                  </select>
                  <select value={tGive} onChange={(e) => setTGive(e.target.value)} aria-label="Ce que je donne">
                    <option value="">Je donne… (dans mon inventaire)</option>
                    {catalog.items.filter((i) => inv.has(i.id) && !i.exclusive).map((i) => <option key={i.id} value={i.id}>{i.emoji} {i.name}</option>)}
                  </select>
                  <input type="search" placeholder="Je veux… (cherche un objet que ton ami possède)" value={tQ} onChange={(e) => setTQ(e.target.value)} />
                  <select value={tWant} onChange={(e) => setTWant(e.target.value)} aria-label="Ce que je veux">
                    <option value="">Je veux…</option>
                    {tQ.trim().length >= 2 && catalog.items.filter((i) => !i.exclusive && !inv.has(i.id) && i.name.toLowerCase().includes(tQ.trim().toLowerCase())).slice(0, 40).map((i) => <option key={i.id} value={i.id}>{i.emoji} {i.name}</option>)}
                  </select>
                  <button className="small" disabled={!tTo || !tGive || !tWant} onClick={() => void propose()}>Envoyer la proposition</button>
                  <span className="muted">L’ami doit posséder l’objet voulu. La proposition expire au bout de 3 jours.</span>
                </>
              )}
            </div>
            <div className="panel-box">
              <b>Mes échanges</b>
              {trades.length === 0 && <span className="muted">Aucun échange pour l’instant.</span>}
              {trades.map((t) => {
                const mine = t.from === profile.id
                return (
                  <div key={t.id} className="trade-line">
                    <span><b>{mine ? 'Toi' : t.from_name}</b> donne « {itemName(t.give)} » contre « {itemName(t.want)} » de <b>{mine ? t.to_name : 'toi'}</b></span>
                    {t.status === 'pending'
                      ? (mine
                        ? <button className="small ghost" onClick={() => void answer(t.id, 'cancel')}>Annuler</button>
                        : <><button className="small" onClick={() => void answer(t.id, 'accept')}>Accepter</button><button className="small ghost" onClick={() => void answer(t.id, 'decline')}>Refuser</button></>)
                      : <span className="muted">{({ done: 'Fait', declined: '❌ Refusé', cancelled: 'Annulé', expired: 'Expiré' } as Record<string, string>)[t.status] ?? t.status}</span>}
                  </div>
                )
              })}
            </div>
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
                    {q.claimed ? (god ? 'Accomplie 👑' : 'Récupérée') : 'Récupérer'}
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
                  <span className="muted">{b.earned ? 'Obtenu' : b.bonus ? `Récompense : ${b.bonus} pièces` : ''}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        </section>
      </div>
    </div>
  )
}

function Preview({ item, name, avatar }: { item: api.ShopItem; name: string; avatar: string | null }) {
  if (item.slot === 'frame') return <div className="shop-prev"><Avatar url={avatar} name={name} size={52} frame={item.id} /></div>
  if (item.slot === 'profile_fx') return <div className="shop-prev-fx"><div className={'pfx ' + item.id} aria-hidden="true" />effet</div>
  if (item.slot === 'banner_fx') return <div className={'banner-img ' + item.id} style={{ height: 56, margin: 0, borderRadius: 8, width: '100%' }} />
  if (item.slot === 'name_fx') return <div className="shop-prev"><span className={'fx ' + item.id} style={{ fontWeight: 700, fontSize: 18, color: '#fff' }}>{name}</span></div>
  return <div className="shop-prev"><span className="title-tag" style={{ marginLeft: 0 }} data-r={item.rarity}>{item.value}</span></div>
}
