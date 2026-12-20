import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import * as api from '../lib/api'
import { pushSupported } from '../lib/push'
import Avatar from '../components/Avatar'
import { FONTS, FONT_LABELS, gradientCss, nameStyle } from '../lib/nameStyle'
import ColorsEditor from '../components/ColorsEditor'
import { SCREEN_PRESETS, setPrefs, usePrefs } from '../lib/prefs'
import { applyVolume, refreshMute } from '../lib/voice'
import { playMessageSound, playUi } from '../lib/sounds'
import GamesTab from '../components/GamesTab'
import AccountTab from '../components/AccountTab'
import SecurityTab from '../components/SecurityTab'
import { YearTab } from '../components/Social'
import MicTest from '../components/MicTest'

const KEY_NAMES: Record<string, string> = { Space: 'Espace', ShiftLeft: 'Maj gauche', ShiftRight: 'Maj droite', ControlLeft: 'Ctrl gauche', ControlRight: 'Ctrl droite', AltLeft: 'Alt gauche', AltRight: 'Alt droite', Backquote: '²', CapsLock: 'Verr. Maj', Tab: 'Tab' }
const keyLabel = (c: string) => KEY_NAMES[c] ?? c.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Pavé num. ')
const isDesktop = () => Boolean((window as unknown as { monappDesktop?: unknown }).monappDesktop)

// Bouton « clique puis appuie sur la touche voulue »
function KeyCapture({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const [wait, setWait] = useState(false)
  useEffect(() => {
    if (!wait) return
    const h = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); if (e.code !== 'Escape') onChange(e.code); setWait(false) }
    window.addEventListener('keydown', h, true)
    return () => window.removeEventListener('keydown', h, true)
  }, [wait, onChange])
  return <button type="button" className="ghost small" onClick={() => setWait(true)}>{wait ? 'Appuie sur une touche… (Échap pour annuler)' : `Touche : ${keyLabel(value)}`}</button>
}

type Tab = 'profile' | 'games' | 'year' | 'account' | 'security' | 'look' | 'av' | 'screen'
// Thèmes proposés (l'aperçu est dessiné avec ces couleurs ; les vraies couleurs sont dans les fichiers de style)
const THEMES: { id: 'cosmique' | 'oled' | 'night' | 'graphite' | 'contrast' | 'light' | 'custom' | 'neon' | 'forest' | 'rose'; label: string; bg: string; rail: string; accent: string; text: string }[] = [
  { id: 'oled', label: 'OLED (par défaut)', bg: '#0b0f19', rail: '#04060b', accent: '#5865f2', text: '#f2f3f5' },
  { id: 'night', label: 'Nuit', bg: '#0f1530', rail: '#050818', accent: '#5865f2', text: '#f2f3f5' },
  { id: 'graphite', label: 'Graphite', bg: '#1a1b20', rail: '#0c0d10', accent: '#5865f2', text: '#f2f3f5' },
  { id: 'contrast', label: 'Contraste élevé', bg: '#000', rail: '#000', accent: '#ffd000', text: '#fff' },
  { id: 'light', label: 'Clair', bg: '#f4f5f8', rail: '#dfe2ea', accent: '#5865f2', text: '#1b1d24' },
  { id: 'cosmique', label: 'Cosmique', bg: '#1b1048', rail: '#0b0620', accent: '#ff5d8f', text: '#fff1f6' },
  { id: 'neon', label: 'Néon', bg: '#0d0a1f', rail: '#030209', accent: '#b14cff', text: '#f2f3f5' },
  { id: 'forest', label: 'Forêt', bg: '#0e1a14', rail: '#040a07', accent: '#3ddc84', text: '#f2f3f5' },
  { id: 'rose', label: 'Rose', bg: '#1f0f19', rail: '#0b0509', accent: '#ff5fa2', text: '#f2f3f5' },
  { id: 'custom', label: 'Personnalisé', bg: '#14213d', rail: '#0b1426', accent: '#5865f2', text: '#f2f3f5' },
]
const ACCENTS = ['#7c5cff', '#00b8d9', '#23a55a', '#f0b232', '#f23f43', '#ff4ecd', '#ff7a45']

// Notifications du téléphone (appli Android seulement) : active / coupe sur tous mes téléphones
function PhonePush() {
  const [st, setSt] = useState<{ available: boolean; phones: number; on: boolean } | null>(null)
  useEffect(() => { if (pushSupported()) void api.getPushState().then(setSt).catch(() => {}) }, [])
  if (!pushSupported() || !st) return null
  if (!st.available) return <p className="muted">Notifications du téléphone : le serveur n&apos;est pas encore configuré pour les envoyer.</p>
  return (
    <label className="perm"><input type="checkbox" checked={st.on} onChange={(e) => { const on = e.target.checked; setSt({ ...st, on }); void api.setPushEnabled(on) }} /><span>Notifications sur le téléphone (messages privés, mentions, réponses, demandes d&apos;ami, même appli fermée)</span></label>
  )
}

export default function ProfilePage() {
  const { profile, update } = useAuth()
  const prefs = usePrefs()
  const [tab, setTab] = useState<Tab>('profile')
  const [username, setUsername] = useState(profile?.username ?? '')
  const [bio, setBio] = useState(profile?.bio ?? '')
  const [pronouns, setPronouns] = useState(profile?.pronouns ?? '')
  const [location, setLocation] = useState('')
  const [csEmoji, setCsEmoji] = useState(profile?.custom_status?.emoji ?? '')
  const [csText, setCsText] = useState(profile?.custom_status?.text ?? '')
  const [links, setLinks] = useState<api.ProfileLink[]>([])
  const [bannerColor, setBannerColor] = useState(profile?.banner_color || '#3a2a8a')
  const [useBannerColor, setUseBannerColor] = useState(Boolean(profile?.banner_color))
  const [newAvatar, setNewAvatar] = useState<string | null | undefined>(undefined)
  const [newBanner, setNewBanner] = useState<string | null | undefined>(undefined)
  const [color, setColor] = useState(profile?.name_color ?? '#ffffff')
  const [font, setFont] = useState(profile?.name_font ?? 'sans')
  const [effect, setEffect] = useState(profile?.name_effect ?? 'none')
  const [nameColors, setNameColors] = useState<string[]>(profile?.name_colors ?? [])
  const [nameAngle, setNameAngle] = useState(profile?.name_angle ?? 90)
  const [nameAnim, setNameAnim] = useState(Boolean(profile?.name_anim))
  const [deco, setDeco] = useState<api.NameDeco>(profile?.name_deco ?? {})
  const [cardColors, setCardColors] = useState<string[]>([])
  const [cardAngle, setCardAngle] = useState(135)
  const [banColors, setBanColors] = useState<string[]>([])
  const [banAngle, setBanAngle] = useState(135)
  const [bioColor, setBioColor] = useState('')
  const [pAccent, setPAccent] = useState('')
  const [tagline, setTagline] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])

  useEffect(() => {
    api.getMe().then((u) => {
      setLocation(u.location); setLinks(u.links)
      setCardColors(u.card_colors ?? []); setCardAngle(u.card_angle ?? 135); setBanColors(u.banner_colors ?? []); setBanAngle(u.banner_angle ?? 135)
      setBioColor(u.bio_color ?? ''); setPAccent(u.profile_accent ?? ''); setTagline(u.tagline ?? '')
    }).catch(() => {})
  }, [])
  useEffect(() => {
    if (tab !== 'av' || !navigator.mediaDevices?.enumerateDevices) return
    navigator.mediaDevices.enumerateDevices().then(setDevices).catch(() => {})
  }, [tab])

  if (!profile) return null
  const avatarPreview = newAvatar === undefined ? profile.avatar_url : newAvatar
  const err = (e: unknown) => setMsg({ ok: false, text: e instanceof Error ? e.message : 'Erreur' })

  async function onSave(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await update({
        username, bio, pronouns, location,
        custom_status: csEmoji || csText ? { emoji: csEmoji, text: csText } : null,
        links: links.filter((l) => l.url.trim()),
        banner_color: useBannerColor ? bannerColor : '',
        name_color: color, name_font: font, name_effect: effect,
        name_colors: nameColors, name_angle: nameAngle, name_anim: nameAnim, name_deco: deco,
        card_colors: cardColors, card_angle: cardAngle, banner_colors: banColors, banner_angle: banAngle,
        bio_color: bioColor, profile_accent: pAccent, tagline,
        ...(newAvatar !== undefined ? { avatar: newAvatar } : {}),
        ...(newBanner !== undefined ? { banner: newBanner } : {}),
      })
      setNewAvatar(undefined)
      setNewBanner(undefined)
      setMsg({ ok: true, text: 'Profil enregistré' })
    } catch (e2) {
      err(e2)
    }
    setBusy(false)
  }

  const mics = devices.filter((d) => d.kind === 'audioinput')
  const cams = devices.filter((d) => d.kind === 'videoinput')
  const bannerStyle = newBanner ? `center/cover url(${newBanner})` : newBanner === undefined && profile.banner_url ? `center/cover url(${profile.banner_url})` : banColors.length ? gradientCss(banColors, banAngle) : useBannerColor ? bannerColor : 'linear-gradient(90deg, var(--accent), #00e5ff55)'

  return (
    <div className="center shop-page">
      <div className="shop-layout settings-layout">
        <aside className="shop-side">
        <h1 style={{ margin: 0 }}>Réglages</h1>
        <div className="tabs shop-vtabs" role="tablist">
          {([['profile', 'Profil'], ['games', '🎮 Jeux'], ['year', '📊 Mon année'], ['account', 'Compte'], ['security', '🔒 Sécurité'], ['look', 'Apparence'], ['av', 'Audio / Vidéo'], ['screen', 'Partage d’écran']] as [Tab, string][]).map(([id, l]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : 'ghost'} onClick={() => { setTab(id); setMsg(null) }}>{l}</button>
          ))}
        </div>
        <Link to="/"><button type="button" className="ghost full">← Retour à l’accueil</button></Link>
        </aside>
        <section className="shop-main">

        {tab === 'profile' && (
          <form onSubmit={onSave}>
            <div className="preview" style={{ padding: 0, overflow: 'hidden', borderRadius: 8, background: cardColors.length ? gradientCss(cardColors, cardAngle) : 'var(--panel)', boxShadow: pAccent ? `0 0 0 2px ${pAccent}` : undefined }}>
              <div className="banner-img" style={{ background: bannerStyle }} />
              <div style={{ padding: 14 }}>
                <div className="row" style={{ marginTop: -44 }}>
                  <Avatar url={avatarPreview ?? null} name={username || '?'} status={profile.status} size={80} />
                  <div>
                    <div style={{ fontSize: 22, ...nameStyle(color, font, effect, { name_colors: nameColors, name_angle: nameAngle, name_anim: nameAnim, name_deco: deco }) }}>{username || 'Pseudo'}</div>
                    {tagline && <div className="muted">{tagline}</div>}
                    <div className="muted">{pronouns}</div>
                  </div>
                </div>
                {(csEmoji || csText) && <p>{csEmoji} {csText}</p>}
                {bio && <p style={{ whiteSpace: 'pre-wrap', marginBottom: 0, color: bioColor || undefined }}>{bio}</p>}
              </div>
            </div>

            <label>Avatar</label>
            <div className="row">
              <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) try { setNewAvatar(await api.imageToAvatar(f)) } catch (x) { err(x) } }} />
              {avatarPreview && <button type="button" className="small ghost" onClick={() => setNewAvatar(null)}>Retirer</button>}
            </div>
            <label>Bannière (image) — ou une couleur ci-dessous</label>
            <div className="row">
              <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) try { setNewBanner(await api.imageToAvatar(f, 640, true)) } catch (x) { err(x) } }} />
              <button type="button" className="small ghost" onClick={() => setNewBanner(null)}>Retirer</button>
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              <label className="perm" style={{ margin: 0 }}><input type="checkbox" checked={useBannerColor} onChange={(e) => setUseBannerColor(e.target.checked)} /><span>Couleur de bannière</span></label>
              <input type="color" style={{ width: 70 }} value={bannerColor} onChange={(e) => { setBannerColor(e.target.value); setUseBannerColor(true) }} />
            </div>

            <label>Pseudo (tous les caractères sont permis : lettres, emojis, symboles…)</label>
            <input value={username} onChange={(e) => setUsername(e.target.value)} />
            <div className="grid3">
              <div><label>Couleur unie</label><input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></div>
              <div><label>Police</label>
                <select value={font} onChange={(e) => setFont(e.target.value)}>{Object.keys(FONTS).map((f) => <option key={f} value={f}>{FONT_LABELS[f] ?? f}</option>)}</select></div>
              <div><label>Effet</label>
                <select value={effect} onChange={(e) => setEffect(e.target.value)}>
                  <option value="none">Aucun</option><option value="glow">Lueur</option><option value="gradient">Dégradé rose</option>
                </select></div>
            </div>
            <label>Dégradé du pseudo (2 ou 3 couleurs — remplace la couleur unie)</label>
            <ColorsEditor colors={nameColors} angle={nameAngle} onChange={(c, a) => { setNameColors(c); setNameAngle(a) }} />
            {nameColors.length >= 2 && <label className="perm"><input type="checkbox" checked={nameAnim} onChange={(e) => setNameAnim(e.target.checked)} /><span>Dégradé animé</span></label>}
            <label>Décorations du pseudo</label>
            <div className="setting-grid">
              {([['italic', 'Italique'], ['underline', 'Souligné'], ['strike', 'Barré'], ['caps', 'MAJUSCULES'], ['lightweight', 'Texte fin']] as [keyof api.NameDeco, string][]).map(([k, l]) => (
                <label key={k} className="perm"><input type="checkbox" checked={Boolean(deco[k])} onChange={(e) => setDeco({ ...deco, [k]: e.target.checked })} /><span>{l}</span></label>
              ))}
            </div>
            <div className="grid3" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div><label>Espacement des lettres : {deco.spacing ?? 0}</label><input type="range" min={0} max={10} value={deco.spacing ?? 0} onChange={(e) => setDeco({ ...deco, spacing: Number(e.target.value) })} /></div>
              <div><label>Taille : +{deco.size ?? 0}</label><input type="range" min={0} max={6} value={deco.size ?? 0} onChange={(e) => setDeco({ ...deco, size: Number(e.target.value) })} /></div>
            </div>

            <label>Fond de ta carte de profil (1 couleur, ou 2-3 pour un dégradé)</label>
            <ColorsEditor colors={cardColors} angle={cardAngle} onChange={(c, a) => { setCardColors(c); setCardAngle(a) }} />
            <label>Dégradé de la bannière (si pas d&apos;image)</label>
            <ColorsEditor colors={banColors} angle={banAngle} onChange={(c, a) => { setBanColors(c); setBanAngle(a) }} />
            <div className="grid3" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div><label>Couleur du texte de la bio</label>
                <div className="row"><input type="color" value={bioColor || '#dbdee1'} onChange={(e) => setBioColor(e.target.value)} />{bioColor && <button type="button" className="small ghost" onClick={() => setBioColor('')}>Par défaut</button>}</div></div>
              <div><label>Couleur du contour de la carte</label>
                <div className="row"><input type="color" value={pAccent || '#5865f2'} onChange={(e) => setPAccent(e.target.value)} />{pAccent && <button type="button" className="small ghost" onClick={() => setPAccent('')}>Aucune</button>}</div></div>
            </div>
            <label>Slogan sous le pseudo</label>
            <input maxLength={80} value={tagline} onChange={(e) => setTagline(e.target.value)} />

            <label>Statut personnalisé</label>
            <div className="row">
              <input style={{ width: 70 }} placeholder="😀" maxLength={4} value={csEmoji} onChange={(e) => setCsEmoji(e.target.value)} />
              <input placeholder="Ce que tu fais en ce moment" maxLength={60} value={csText} onChange={(e) => setCsText(e.target.value)} />
            </div>
            <div className="grid3" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div><label>Pronoms</label><input maxLength={40} value={pronouns} onChange={(e) => setPronouns(e.target.value)} /></div>
              <div><label>Lieu</label><input maxLength={40} value={location} onChange={(e) => setLocation(e.target.value)} /></div>
            </div>
            <label>Biographie ({bio.length}/190)</label>
            <textarea rows={3} maxLength={190} value={bio} onChange={(e) => setBio(e.target.value)} />

            <label>Liens (5 max, commençant par https://)</label>
            {links.map((l, i) => (
              <div key={i} className="row" style={{ marginBottom: 6 }}>
                <input style={{ width: 130 }} placeholder="Nom" maxLength={30} value={l.label} onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                <input placeholder="https://…" maxLength={200} value={l.url} onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
                <button type="button" className="small danger" onClick={() => setLinks(links.filter((_, j) => j !== i))}>✕</button>
              </div>
            ))}
            {links.length < 5 && <button type="button" className="small ghost" onClick={() => setLinks([...links, { label: '', url: '' }])}>+ Ajouter un lien</button>}

            {msg && <div className={msg.ok ? 'success' : 'error'}>{msg.text}</div>}
            <div className="row" style={{ marginTop: 18 }}>
              <button style={{ flex: 1 }} disabled={busy}>{busy ? '…' : 'Enregistrer'}</button>
              <Link to="/"><button type="button" className="ghost">Retour</button></Link>
            </div>
          </form>
        )}

        {tab === 'games' && <GamesTab />}
        {tab === 'account' && <AccountTab />}
        {tab === 'security' && <SecurityTab />}
        {tab === 'year' && <YearTab />}

        {tab === 'look' && (
          <div>
            <label>Couleur d&apos;accent</label>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              {ACCENTS.map((c) => (
                <button key={c} type="button" className="swatch" style={{ background: c, outline: prefs.accent === c ? '3px solid #fff' : 'none' }} onClick={() => setPrefs({ accent: c })} />
              ))}
              <input type="color" style={{ width: 60 }} value={prefs.accent} onChange={(e) => setPrefs({ accent: e.target.value })} />
            </div>
            <label>Thème</label>
            <div className="theme-grid" role="radiogroup" aria-label="Thème">
              {THEMES.map((t) => (
                <button key={t.id} type="button" role="radio" aria-checked={prefs.theme === t.id} className={'theme-card' + (prefs.theme === t.id ? ' on' : '')} onClick={() => setPrefs(t.id === 'cosmique' || t.id === 'neon' || t.id === 'forest' || t.id === 'rose' ? { theme: t.id, accent: t.accent } : { theme: t.id })}>
                  <div className="theme-prev" aria-hidden="true">
                    <i style={{ background: t.rail }} />
                    <div className="tp-main" style={{ background: t.bg }}><b style={{ background: t.accent, width: '70%' }} /><b style={{ background: t.text, width: '45%', opacity: .5 }} /></div>
                  </div>
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
            {prefs.theme === 'custom' && (
              <>
                <label>Couleur de fond</label>
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  {['#14213d', '#1b1b2f', '#10261f', '#2a1520', '#2b2b2b', '#f4f1ea', '#e8eefc', '#fdf0f3'].map((c) => (
                    <button key={c} type="button" className="swatch" style={{ background: c, outline: prefs.customBg === c ? '3px solid var(--accent)' : '1px solid #8886' }} onClick={() => setPrefs({ customBg: c })} aria-label={'Fond ' + c} />
                  ))}
                  <input type="color" style={{ width: 60 }} value={prefs.customBg} onChange={(e) => setPrefs({ customBg: e.target.value })} />
                </div>
                <p className="muted">Les panneaux, les bordures et la couleur du texte s&apos;adaptent tout seuls (fond clair = texte foncé).</p>
              </>
            )}
            <label>Taille du texte : {prefs.fontSize} px</label>
            <input type="range" min={13} max={20} value={prefs.fontSize} onChange={(e) => setPrefs({ fontSize: Number(e.target.value) })} />
            <label className="perm"><input type="checkbox" checked={prefs.compact} onChange={(e) => setPrefs({ compact: e.target.checked })} /><span>Mode compact (messages plus serrés)</span></label>
            <label className="perm"><input type="checkbox" checked={prefs.linkPreviews} onChange={(e) => setPrefs({ linkPreviews: e.target.checked })} /><span>Aperçus des liens sous les messages (le serveur va chercher la page : ton adresse IP n&apos;est pas montrée au site)</span></label>
            <label className="perm"><input type="checkbox" checked={prefs.gameLight} onChange={(e) => setPrefs({ gameLight: e.target.checked })} /><span><b>Mode léger</b> : coupe animations et flous pour que MonApp ralentisse moins ton jeu</span></label>
            <label className="perm"><input type="checkbox" checked={prefs.reduceMotion} onChange={(e) => setPrefs({ reduceMotion: e.target.checked })} /><span>Réduire les animations</span></label>
            <label className="perm"><input type="checkbox" checked={prefs.uiSounds} onChange={(e) => { setPrefs({ uiSounds: e.target.checked }); if (e.target.checked) playUi('unmute') }} /><span>Sons du vocal (micro, sourdine, partage d’écran, entrées et sorties)</span></label>
            <label className="perm"><input type="checkbox" checked={prefs.messageSound} onChange={(e) => { setPrefs({ messageSound: e.target.checked }); if (e.target.checked) playMessageSound() }} /><span>Son quand un message arrive dans un autre salon</span></label>
            <label className="perm"><input type="checkbox" checked={prefs.notify} onChange={(e) => { setPrefs({ notify: e.target.checked }); if (e.target.checked && typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission() }} /><span>Notifications du système (mentions et messages privés quand la fenêtre n&apos;est pas au premier plan)</span></label>
            <PhonePush />
            <p className="muted">Ces réglages sont gardés sur cet appareil.</p>
          </div>
        )}

        {tab === 'av' && (
          <div>
            <label>Microphone (pris en compte à la prochaine connexion au vocal)</label>
            <select value={prefs.micId} onChange={(e) => setPrefs({ micId: e.target.value })}>
              <option value="">Par défaut</option>
              {mics.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label || 'Micro'}</option>)}
            </select>
            <label>Caméra</label>
            <select value={prefs.camId} onChange={(e) => setPrefs({ camId: e.target.value })}>
              <option value="">Par défaut</option>
              {cams.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label || 'Caméra'}</option>)}
            </select>
            {devices.length > 0 && devices.every((d) => !d.label) && <p className="muted">Les noms des appareils apparaissent après avoir autorisé le micro une première fois (rejoins un vocal).</p>}
            <label className="perm"><input type="checkbox" checked={prefs.noiseSuppression} onChange={(e) => setPrefs({ noiseSuppression: e.target.checked })} /><span>Réduction du bruit</span></label>
            <label className="perm"><input type="checkbox" checked={prefs.echoCancellation} onChange={(e) => setPrefs({ echoCancellation: e.target.checked })} /><span>Suppression de l&apos;écho</span></label>
            <label className="perm"><input type="checkbox" checked={prefs.autoGainControl} onChange={(e) => setPrefs({ autoGainControl: e.target.checked })} /><span>Réglage automatique du volume du micro</span></label>
            <label className="perm"><input type="checkbox" checked={prefs.pushToTalk} onChange={(e) => { setPrefs({ pushToTalk: e.target.checked }); refreshMute() }} /><span><b>Appuyer pour parler</b> : ton micro ne s&apos;ouvre que tant que tu tiens la touche (quand MonApp est au premier plan)</span></label>
            {prefs.pushToTalk && <div style={{ margin: '0 0 8px 28px' }}><KeyCapture value={prefs.pttKey} onChange={(c) => setPrefs({ pttKey: c })} /></div>}
            <label className="perm"><input type="checkbox" checked={prefs.noiseGate} onChange={(e) => setPrefs({ noiseGate: e.target.checked })} /><span><b>Porte de bruit</b> : coupe ton micro quand tu ne parles pas (clavier, ventilateur, télé, bruits de la pièce)</span></label>
            {prefs.noiseGate && (
              <div>
                <label className="perm"><input type="checkbox" checked={prefs.gateAuto} onChange={(e) => setPrefs({ gateAuto: e.target.checked })} /><span><b>Réglage automatique</b> : la porte s&apos;adapte toute seule au bruit de fond de ta pièce (conseillé)</span></label>
                <label className="perm"><input type="checkbox" checked={prefs.noiseStrong} onChange={(e) => setPrefs({ noiseStrong: e.target.checked })} /><span><b>Anti-bruit renforcé</b> : plus strict contre le clavier, la souris, le ventilateur et les voix lointaines</span></label>
                {!prefs.gateAuto && (
                  <>
                    <label>Sensibilité : seuil {prefs.gateThreshold} dB <span className="muted">(plus c’est haut, plus la porte est stricte)</span></label>
                    <input type="range" min={-70} max={-20} value={prefs.gateThreshold} onChange={(e) => setPrefs({ gateThreshold: Number(e.target.value) })} />
                  </>
                )}
                <MicTest />
                <p className="muted">Astuce : lance le test, reste silencieux (la barre doit rester sous le trait blanc), puis parle (elle doit le dépasser). Réglé en direct, pris en compte dans un vocal en cours.</p>
              </div>
            )}
            <label>Volume des autres : {prefs.outputVolume} %  <span className="muted">(pour régler une seule personne : clic droit sur elle dans le vocal)</span></label>
            <input type="range" min={0} max={100} value={prefs.outputVolume} onChange={(e) => { setPrefs({ outputVolume: Number(e.target.value) }); applyVolume() }} />
            <label>Volume du soundboard : {prefs.soundboardVolume} %</label>
            <input type="range" min={0} max={100} value={prefs.soundboardVolume} onChange={(e) => setPrefs({ soundboardVolume: Number(e.target.value) })} />
          </div>
        )}

        {tab === 'screen' && (
          <div>
            <label>Qualité du partage d&apos;écran</label>
            <select value={prefs.screenPreset} onChange={(e) => setPrefs({ screenPreset: e.target.value })}>
              {Object.entries(SCREEN_PRESETS).map(([id, p]) => <option key={id} value={id}>{p.label}</option>)}
            </select>
            <label className="perm"><input type="checkbox" checked={prefs.screenAudio} onChange={(e) => setPrefs({ screenAudio: e.target.checked })} /><span>Partager aussi le son de l&apos;ordinateur (si possible)</span></label>
            <label className="perm"><input type="checkbox" checked={prefs.clipBuffer} onChange={(e) => setPrefs({ clipBuffer: e.target.checked })} /><span><b>Clip des 30 dernières secondes</b> : pendant ton partage d&apos;écran, MonApp garde en mémoire les 30 à 60 dernières secondes ; un bouton (ou Ctrl+Maj+K) en fait un clip. Demande un peu plus de processeur.</span></label>
            {isDesktop() && (
              <>
                <label className="perm"><input type="checkbox" checked={prefs.overlay} onChange={(e) => setPrefs({ overlay: e.target.checked })} /><span><b>Overlay en jeu</b> : une petite liste de qui est en vocal (et qui parle) s&apos;affiche par-dessus ton jeu. Marche avec les jeux en « plein écran fenêtré » (pas le plein écran exclusif).</span></label>
                {prefs.overlay && (
                  <select value={prefs.overlayCorner} onChange={(e) => setPrefs({ overlayCorner: e.target.value as typeof prefs.overlayCorner })}>
                    <option value="tr">En haut à droite</option><option value="tl">En haut à gauche</option><option value="br">En bas à droite</option><option value="bl">En bas à gauche</option>
                  </select>
                )}
                <label className="perm"><input type="checkbox" checked={prefs.autoDnd} onChange={(e) => setPrefs({ autoDnd: e.target.checked })} /><span><b>Ne pas déranger automatique</b> : dès qu&apos;un jeu est détecté, ton statut passe en « Ne pas déranger » (et revient après).</span></label>
                <p className="muted">Raccourcis valables partout, même dans un jeu : <b>Ctrl+Maj+M</b> micro · <b>Ctrl+Maj+D</b> sourdine · <b>Ctrl+Maj+K</b> sauver le clip.</p>
              </>
            )}
            <p className="muted">
              120 images/s demande un PC puissant <b>et</b> beaucoup de débit montant : chaque spectateur reçoit son propre flux
              (jusqu&apos;à 12 Mb/s × le nombre de spectateurs). Si ça saccade, choisis 1080p60 ou 720p30. Le partage d&apos;écran se lance
              depuis l&apos;appli Windows ou un navigateur sur ordinateur ; sur téléphone on peut seulement regarder.
            </p>
          </div>
        )}
        </section>
      </div>
    </div>
  )
}
