import { askText, askConfirm } from '../lib/dialog'
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import * as api from '../lib/api'
import { subscribe } from '../lib/events'
import Avatar from './Avatar'
import { fxClass, styleOf } from '../lib/nameStyle'
import Icon from './Icon'
import EmojiPicker from './EmojiPicker'
import { ComposerMenu, VoiceRecorderBar } from './ComposerTools'
import ThreadPanel from './ThreadPanel'
import { AudioNote, GameView, LinkPreviewCard, LfgView, PollView, TranslateLine, firstUrl } from './MessageExtras'
import { usePrefs } from '../lib/prefs'

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Erreur')
const fmt = (t: number) =>
  new Date(t).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

// « Que des emojis » → affichés en grand (comme Discord)
let EMOJI_ONE: RegExp | null = null
let EMOJI_ALL: RegExp | null = null
try {
  EMOJI_ONE = new RegExp('^(?:\\p{RGI_Emoji}|\\s)+$', 'v')
  EMOJI_ALL = new RegExp('\\p{RGI_Emoji}', 'gv')
} catch {
  EMOJI_ONE = /^(?:\p{Extended_Pictographic}|\u200d|\ufe0f|\s)+$/u
  EMOJI_ALL = /\p{Extended_Pictographic}/gu
}
function isOnlyEmoji(text: string, hasMedia: boolean) {
  if (!text || hasMedia || text.length > 40 || !EMOJI_ONE || !EMOJI_ALL) return false
  return EMOJI_ONE.test(text) && (text.match(EMOJI_ALL)?.length ?? 0) <= 6
}

// Séparateurs de jours dans la conversation : « Aujourd'hui », « Hier », puis la date
const dayKey = (t: number) => { const d = new Date(t); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate() }
function dayLabel(t: number): string {
  const d = new Date(t)
  const now = new Date()
  if (dayKey(t) === dayKey(now.getTime())) return "Aujourd'hui"
  if (dayKey(t) === dayKey(now.getTime() - 864e5)) return 'Hier'
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' as const } : {}) })
}

export default function ChatView({
  server,
  channel,
  me,
  members,
  onChanged,
  dm,
  onJump,
  compact,
  onAction,
  onCall,
}: {
  server: api.ServerInfo
  channel: api.Channel
  me: api.User
  members: api.Member[]
  onChanged: () => void
  dm?: api.User
  onJump?: (channelId: string) => void
  compact?: boolean // discussion d'un salon vocal (en-tête réduit, pas d'écran d'accueil)
  onAction?: (a: 'invite' | 'icon' | 'voice' | 'boost') => void
  onCall?: () => void // appel privé (conversations privées)
}) {
  const [messages, setMessages] = useState<api.Message[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [text, setText] = useState('')
  const [image, setImage] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [active, setActive] = useState<string | null>(null)
  const [picker, setPicker] = useState(false)
  const [reactFor, setReactFor] = useState<string | null>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const [replyTo, setReplyTo] = useState<api.Message | null>(null)
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const [panel, setPanel] = useState<null | 'search' | 'pins'>(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<{ list: api.SearchResult[]; total: number } | null>(null)
  const [pins, setPins] = useState<api.Message[]>([])
  const [thread, setThread] = useState<api.Message | null>(null)
  const [recording, setRecording] = useState(false)
  const [translated, setTranslated] = useState<Record<string, boolean>>({})
  const prefs = usePrefs()
  const picked = useRef<Record<string, string>>({}) // @pseudo choisi dans la liste -> id
  const [mq, setMq] = useState<string | null>(null) // texte tapé après @
  const listRef = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  const channelId = channel.id
  const perms = server.perms

  const load = useCallback(async () => {
    try {
      const r = await api.listMessages(channelId)
      setMessages(r.messages)
      setHasMore(r.hasMore)
      setError(null)
      stick.current = true
    } catch (e) {
      setError(errMsg(e))
    }
  }, [channelId])

  useEffect(() => {
    setMessages([])
    setHasMore(false)
    setActive(null)
    setReplyTo(null)
    setEditing(null)
    setPanel(null)
    setThread(null)
    setRecording(false)
    setTranslated({})
    picked.current = {}
    try { setText(localStorage.getItem('draft:' + channelId) ?? '') } catch { setText('') }
    void load()
  }, [load, channelId])

  // Brouillon gardé pour chaque salon
  useEffect(() => {
    const t = window.setTimeout(() => {
      try { if (text) localStorage.setItem('draft:' + channelId, text); else localStorage.removeItem('draft:' + channelId) } catch { /* stockage indisponible */ }
    }, 400)
    return () => window.clearTimeout(t)
  }, [text, channelId])

  // Mises à jour en direct
  useEffect(() => {
    return subscribe((type, data) => {
      if (type === 'open') return void load()
      if (!data || data.channelId !== channelId) return
      if (type === 'message') {
        const m = api.fixMessage(data as api.Message)
        if (m.thread) return // les réponses de fil n'apparaissent que dans le fil
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]))
      } else if (type === 'message_edited') {
        const m = api.fixMessage(data as api.Message)
        setMessages((prev) => prev.map((x) => (x.id === m.id ? m : x)))
        setPins((prev) => (m.pinned ? (prev.some((x) => x.id === m.id) ? prev.map((x) => (x.id === m.id ? m : x)) : [...prev, m]) : prev.filter((x) => x.id !== m.id)))
      } else if (type === 'message_deleted') {
        setMessages((prev) => prev.filter((x) => x.id !== data.id))
      } else if (type === 'reaction') {
        setMessages((prev) => prev.map((x) => (x.id === data.id ? { ...x, reactions: data.reactions } : x)))
      }
    })
  }, [channelId, load])

  // Reste en bas quand un message arrive
  useEffect(() => {
    const el = listRef.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [messages])

  function onScroll() {
    const el = listRef.current
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  async function loadOlder() {
    if (!messages.length) return
    const el = listRef.current
    const prevHeight = el?.scrollHeight ?? 0
    try {
      const r = await api.listMessages(channelId, messages[0].id)
      stick.current = false
      setMessages((prev) => [...r.messages, ...prev])
      setHasMore(r.hasMore)
      requestAnimationFrame(() => {
        if (el) el.scrollTop = el.scrollHeight - prevHeight
      })
    } catch (e) {
      setError(errMsg(e))
    }
  }

  async function send(gif?: string) {
    const content = gif ? '' : text.trim()
    if ((!content && !image && !gif) || sending) return
    setSending(true)
    try {
      let out = content
      for (const [n, id] of Object.entries(picked.current)) out = out.split(`@${n}`).join(`<@${id}>`)
      const r = await api.sendMessageEx(channelId, out, gif ? null : image, gif, replyTo?.id)
      const m = r.message
      if (m) setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]))
      if (r.notice) setError(r.notice)
      stick.current = true
      if (!gif) { setText(''); setImage(null); picked.current = {} }
      setReplyTo(null)
      if (!r.notice) setError(null)
    } catch (e) {
      setError(errMsg(e))
    }
    setSending(false)
  }

  async function pickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setImage(await api.imageToUpload(file))
      setError(null)
    } catch (err) {
      setError(errMsg(err))
    }
  }

  // Insère un emoji à l'endroit du curseur
  function insertEmoji(e: string) {
    const el = taRef.current
    if (!el) return setText((t) => t + e)
    const a = el.selectionStart ?? text.length
    const b = el.selectionEnd ?? text.length
    setText(text.slice(0, a) + e + text.slice(b))
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + e.length, a + e.length) })
  }

  // Rendu du texte : <@id> et @everyone en surbrillance
  const nameOf = (id: string) => { const m = members.find((x) => x.id === id); return m ? api.displayName(m) : 'inconnu' }
  function renderText(t: string) {
    return t.split(/(<@[\w-]{8,40}>|@everyone\b)/g).map((part, i) => {
      const mm = /^<@([\w-]+)>$/.exec(part)
      if (mm) return <span key={i} className={'mention' + (mm[1] === me.id ? ' me' : '')}>@{nameOf(mm[1])}</span>
      if (part === '@everyone') return <span key={i} className="mention me">@everyone</span>
      return part
    })
  }
  const candidates = mq === null ? [] : members.filter((m) => m.id !== me.id && (api.displayName(m).toLowerCase().includes(mq.toLowerCase()) || m.username.toLowerCase().includes(mq.toLowerCase()))).slice(0, 6)
  function onType(v: string, caret: number) {
    setText(v)
    const m = /@([^\s@<>]{0,20})$/.exec(v.slice(0, caret))
    setMq(m && !dm ? m[1] : null)
  }
  function chooseMention(m: api.Member) {
    const el = taRef.current
    const caret = el?.selectionStart ?? text.length
    const before = text.slice(0, caret).replace(/@([^\s@<>]{0,20})$/, '')
    const name = api.displayName(m)
    picked.current[name] = m.id
    const next = `${before}@${name} ${text.slice(caret)}`
    setText(next)
    setMq(null)
    requestAnimationFrame(() => { el?.focus(); const pos = before.length + name.length + 2; el?.setSelectionRange(pos, pos) })
  }
  async function doSearch(e: React.FormEvent) {
    e.preventDefault()
    if (query.trim().length < 2) return
    try {
      const r = await api.searchServer(server.id, query.trim())
      setResults({ list: r.results, total: r.total })
      setError(null)
    } catch (x) { setError(errMsg(x)) }
  }
  async function openPins() {
    setPanel(panel === 'pins' ? null : 'pins')
    if (panel !== 'pins') try { setPins(await api.listPins(channelId)) } catch (x) { setError(errMsg(x)) }
  }
  async function saveEdit() {
    if (!editing) return
    try {
      const m = await api.editMessage(channelId, editing.id, editing.text)
      setMessages((prev) => prev.map((x) => (x.id === m.id ? m : x)))
      setEditing(null)
      setError(null)
    } catch (x) { setError(errMsg(x)) }
  }

  const addLocal = (m: api.Message) => { setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m])); stick.current = true }
  async function sendVoice(rec: { blob: Blob; wave: string; dur: number }) {
    const m = await api.sendVoiceNote(channelId, rec.blob, rec.wave, rec.dur)
    addLocal(m)
    setRecording(false)
  }
  async function remindMe(m: api.Message) {
    const v = await askText('Me le rappeler dans combien de minutes ?', '60')
    const n = Number(v)
    if (!v || !Number.isFinite(n) || n < 1) return
    void run(async () => {
      await api.addReminder({ in: Math.round(n), text: (m.content || '[message]').slice(0, 150), channelId, serverId: server.id, messageId: m.id })
      setError(`⏰ Je te le rappelle dans ${Math.round(n)} min`)
    })
  }

  async function run(fn: () => Promise<unknown>) {
    try {
      await fn()
      setError(null)
    } catch (e) {
      setError(errMsg(e))
    }
  }

  return (
    <div className="chat-wrap">
      <div className="chat-head">
        {compact ? <><Icon name="message" size={20} /><span>Discussion · {channel.name}</span></> : dm ? <><Avatar url={dm.avatar_url} name={dm.username} size={24} status={dm.status} /><span>{api.displayName(dm)}</span></> : <><Icon name={channel.readonly ? 'megaphone' : 'hash'} size={22} /><span>{channel.name}</span>{channel.topic && <span className="muted">| {channel.topic}</span>}{channel.slowmode > 0 && <span className="muted">· mode lent {channel.slowmode}s</span>}{channel.nsfw && <span className="pill">18+</span>}</>}
        <span style={{ flex: 1 }} />
        {dm && onCall && <button className="iconbtn" title={`Appeler ${dm.username}`} onClick={onCall}><Icon name="phone" size={20} /></button>}
        {!dm && !compact && perms.manage_messages && <button className="iconbtn" title="Supprimer les derniers messages du salon" onClick={() => void (async () => { const n = await askText('Combien de messages supprimer ? (1 à 100)', '10'); void (async () => { if (n && (await askConfirm(`Supprimer les ${n} derniers messages de ce salon ?`))) void run(async () => { const r = await api.purgeChannel(channelId, Number(n)); setError(`${r.deleted} message(s) supprimé(s)`); await load() }) })()})()}><Icon name="trash" size={20} /></button>}
        {!dm && !compact && <button className={'iconbtn' + (panel === 'pins' ? ' sel' : '')} title="Messages épinglés" onClick={() => void openPins()}><Icon name="pin" size={20} /></button>}
        {!dm && !compact && <button className={'iconbtn' + (panel === 'search' ? ' sel' : '')} title="Rechercher dans le serveur" onClick={() => setPanel(panel === 'search' ? null : 'search')}><Icon name="search" size={20} /></button>}
      </div>
      {panel === 'search' && (
        <div className="sidepanel">
          <form onSubmit={(e) => void doSearch(e)} className="row"><input autoFocus placeholder="Rechercher un mot ou un pseudo…" value={query} onChange={(e) => setQuery(e.target.value)} /><button className="small">OK</button></form>
          {results && <div className="muted" style={{ margin: '8px 0' }}>{results.total} résultat{results.total > 1 ? 's' : ''}</div>}
          {results?.list.map((r) => (
            <button key={r.id} className="result" onClick={() => { setPanel(null); onJump?.(r.channelId) }}>
              <span className="muted">#{r.channelName} · {r.author.username} · {fmt(r.created)}</span>
              <span className="ellipsis" style={{ display: 'block' }}>{r.content}</span>
            </button>
          ))}
        </div>
      )}
      {panel === 'pins' && (
        <div className="sidepanel">
          <b>Messages épinglés</b>
          {pins.length === 0 && <div className="muted" style={{ marginTop: 8 }}>Aucun message épinglé.</div>}
          {pins.map((r) => (
            <div key={r.id} className="result" style={{ cursor: 'default' }}>
              <span className="muted">{r.author.username} · {fmt(r.created)}</span>
              <span style={{ display: 'block', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.content || (r.gif_url ? '[GIF]' : r.image_url ? '[image]' : '')}</span>
              {perms.manage_messages && <button className="small ghost" onClick={() => void run(async () => { await api.togglePin(channelId, r.id); setPins((p) => p.filter((x) => x.id !== r.id)) })}>Désépingler</button>}
            </div>
          ))}
        </div>
      )}
      {thread && !dm && (
        <ThreadPanel channelId={channelId} root={thread} me={me} canWrite={perms.send_messages} renderText={renderText} onClose={() => setThread(null)} />
      )}
      {server.needsAccept && (
        <div className="rules">
          {server.community.welcome && <p><b>{server.community.welcome}</b></p>}
          <div style={{ whiteSpace: 'pre-wrap' }}>{server.community.rules || 'Sois respectueux.'}</div>
          <button style={{ marginTop: 10 }} onClick={() => void run(async () => { await api.acceptRules(server.id); onChanged() })}>J&apos;accepte le règlement</button>
        </div>
      )}
      {error && <div className="banner">{error}</div>}

      <div className="msgs" ref={listRef} onScroll={onScroll}>
        {hasMore && (
          <button className="small ghost" style={{ alignSelf: 'center', marginBottom: 8 }} onClick={() => void loadOlder()}>
            Charger les messages précédents
          </button>
        )}
        {messages.length === 0 && !dm && !compact && (
          <div className="welcome">
            <h1>Bienvenue sur<br />{channel.name === 'général' ? server.name : `#${channel.name}`}</h1>
            <p className="muted">{channel.name === 'général' ? 'Voilà ton serveur, tout beau tout propre. Voici quelques étapes pour t’aider dans tes débuts.' : 'C’est le début du salon. Lance la conversation !'}</p>
            <div className="welcome-cards">
              {server.invite && <button onClick={() => onAction?.('invite')}><span className="wc-ico" style={{ background: 'linear-gradient(135deg,#8b5cf6,#6366f1)' }}><Icon name="userplus" size={20} /></span><b>Invite tes amis</b><Icon name="chevronr" size={18} /></button>}
              {perms.manage_server && !server.icon_url && <button onClick={() => onAction?.('icon')}><span className="wc-ico" style={{ background: 'linear-gradient(135deg,#f59e0b,#ef4444)' }}><Icon name="image" size={20} /></span><b>Personnalise ton serveur avec une icône</b><Icon name="chevronr" size={18} /></button>}
              <button onClick={() => taRef.current?.focus()}><span className="wc-ico" style={{ background: 'linear-gradient(135deg,#38bdf8,#6366f1)' }}><Icon name="send" size={20} /></span><b>Envoie ton premier message</b><Icon name="chevronr" size={18} /></button>
              {perms.manage_channels && <button onClick={() => onAction?.('voice')}><span className="wc-ico" style={{ background: 'linear-gradient(135deg,#34d399,#0ea5e9)' }}><Icon name="speaker" size={20} /></span><b>Ajoute un salon vocal</b><Icon name="chevronr" size={18} /></button>}
              <button onClick={() => onAction?.('boost')}><span className="wc-ico" style={{ background: 'linear-gradient(135deg,#f472b6,#a855f7)' }}><Icon name="rocket" size={20} /></span><b>Déverrouille des avantages pour tout le monde avec les Boosts</b><Icon name="chevronr" size={18} /></button>
            </div>
          </div>
        )}
        {messages.length === 0 && (dm || compact) && (
          <div className="muted" style={{ padding: 20 }}>
            <h2>{dm ? `Ta conversation avec ${api.displayName(dm)}` : `Bienvenue dans #${channel.name} !`}</h2>
            {dm ? 'Dis bonjour !' : 'C\'est le début du salon. Écris le premier message.'}
          </div>
        )}
        {messages.filter((x) => !x.thread).map((m, i, vis) => {
          const prev = vis[i - 1]
          const newDay = !prev || dayKey(prev.created) !== dayKey(m.created)
          const head = newDay || prev.author.id !== m.author.id || m.created - prev.created > 5 * 60 * 1000
          const authorIsOwner = members.find((x) => x.id === m.author.id)?.isOwner
          const canDelete = m.author.id === me.id || (perms.manage_messages && !authorIsOwner)
          const nameCss = styleOf(m.author, m.author.role_color)
          const onlyEmoji = isOnlyEmoji(m.content, Boolean(m.image_url || m.gif_url))
          return (
            <Fragment key={m.id}>
            {newDay && <div className="day-sep" role="separator"><span>{dayLabel(m.created)}</span></div>}
            <div className={'msg' + (active === m.id ? ' active' : '') + (m.system ? ' sys' : '') + (m.mentions?.includes(me.id) || m.mentions?.includes('everyone') ? ' mentioned' : '')} onClick={() => setActive(active === m.id ? null : m.id)}>
              {m.reply && (
                <div className="reply-ref">
                  <Icon name="chevronr" size={12} />
                  {m.reply.gone ? <i>Message d&apos;origine supprimé</i> : <><b>{m.reply.author_name}</b> <span className="ellipsis">{(m.reply.text ?? '').replace(/<@[\w-]+>/g, '@…')}</span></>}
                </div>
              )}
              {head && (
                <div className="msg-head">
                  <Avatar url={m.author.avatar_url} name={m.author.username} size={36} frame={m.author.frame} />
                  {m.author.founder && <span title="Fondateur" className="crown">👑</span>}
                  <span className={fxClass(m.author.name_fx)} style={nameCss}>{api.displayName(m.author)}</span>
                  {m.author.title && <span className="title-tag" data-r={m.author.title_rarity ?? undefined}>{m.author.title}</span>}
                  <span className="muted">{fmt(m.created)}</span>
                </div>
              )}
              <div className="msg-body">
                {editing?.id === m.id ? (
                  <div onClick={(e) => e.stopPropagation()}>
                    <textarea autoFocus rows={2} value={editing.text} onChange={(e) => setEditing({ id: m.id, text: e.target.value })}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void saveEdit() } else if (e.key === 'Escape') setEditing(null) }} />
                    <div className="muted">Entrée pour enregistrer · Échap pour annuler</div>
                  </div>
                ) : m.content && <div className={'msg-text' + (onlyEmoji ? ' jumbo' : '')}>{renderText(m.content)}{m.edited && <span className="muted edited"> (modifié)</span>}</div>}
                {m.pinned && <div className="muted" style={{ fontSize: 12 }}>épinglé</div>}
                {translated[m.id] && m.content && <TranslateLine text={m.content} />}
                {m.bot && <span className="pill bot-pill">BOT</span>}
                {m.lfg && <LfgView m={m} me={me.id} channelId={channelId} run={(fn) => void run(fn)} />}
                {m.poll && <PollView m={m} me={me.id} channelId={channelId} run={(fn) => void run(fn)} />}
                {m.game && <GameView m={m} me={me.id} channelId={channelId} nameOf={nameOf} run={(fn) => void run(fn)} />}
                {m.audio_url && <AudioNote url={m.audio_url} wave={m.wave} dur={m.dur} />}
                {prefs.linkPreviews && !dm && m.content && !m.system && firstUrl(m.content) && <LinkPreviewCard url={firstUrl(m.content)} />}
                {m.gif_url && <img className="msg-gif" src={m.gif_url} alt="GIF" loading="lazy" />}
                {m.clip_url && <video className="msg-clip" src={m.clip_url} controls preload="metadata" onClick={(e) => e.stopPropagation()} />}
                {m.image_url && (
                  <a href={m.image_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                    <img className="msg-img" src={m.image_url} alt="" loading="lazy" />
                  </a>
                )}
                {!!m.thread_count && <button className="thread-chip" onClick={(e) => { e.stopPropagation(); setThread(m) }}>💬 {m.thread_count} réponse{m.thread_count > 1 ? 's' : ''} dans le fil</button>}
                {Object.keys(m.reactions).length > 0 && (
                  <div className="chips">
                    {Object.entries(m.reactions).map(([emoji, ids]) => (
                      <button
                        key={emoji}
                        className={'chip' + (ids.includes(me.id) ? ' mine' : '')}
                        onClick={(e) => {
                          e.stopPropagation()
                          void run(() => api.toggleReaction(channelId, m.id, emoji))
                        }}
                      >
                        {emoji} {ids.length}
                      </button>
                    ))}
                  </div>
                )}
                {!m.system && (
                  <div className="hover-bar" onClick={(e) => e.stopPropagation()}>
                    {perms.add_reactions && api.REACTION_EMOJIS.slice(0, 3).map((emoji) => (
                      <button key={emoji} className="iconbtn" onClick={() => { setActive(null); void run(() => api.toggleReaction(channelId, m.id, emoji)) }}>{emoji}</button>
                    ))}
                    {perms.add_reactions && <button className="iconbtn" title="Ajouter une réaction" onClick={() => setReactFor(m.id)}><Icon name="smile" size={18} /></button>}
                    {perms.send_messages && <button className="iconbtn" title="Répondre" onClick={() => { setReplyTo(m); setActive(null); taRef.current?.focus() }}><Icon name="reply" size={18} /></button>}
                    {m.author.id === me.id && !m.clip_url && <button className="iconbtn" title="Modifier" onClick={() => { setEditing({ id: m.id, text: m.content }); setActive(null) }}><Icon name="edit" size={18} /></button>}
                    {!dm && m.author.id !== me.id && !m.system && <button className="iconbtn" title="Signaler aux modérateurs" onClick={() => void (async () => { const r = await askText('Pourquoi signaler ce message ?'); if (r !== null) void run(async () => { await api.reportMessage(channelId, m.id, r); setError('Signalement envoyé aux modérateurs') }) })()}><Icon name="block" size={18} /></button>}
                    {!dm && !m.system && !m.bot && <button className="iconbtn" title="Ouvrir / créer un fil de discussion" onClick={() => { setActive(null); setThread(m) }}><Icon name="message" size={18} /></button>}
                    {!m.system && <button className="iconbtn" title="Me le rappeler plus tard" onClick={() => { setActive(null); void remindMe(m) }}><Icon name="bell" size={18} /></button>}
                    {m.content && !m.system && <button className="iconbtn" title="Traduire en français" onClick={() => setTranslated((t) => ({ ...t, [m.id]: !t[m.id] }))}><Icon name="swap" size={18} /></button>}
                    {!dm && perms.manage_messages && <button className="iconbtn" title={m.pinned ? 'Désépingler' : 'Épingler'} onClick={() => { setActive(null); void run(() => api.togglePin(channelId, m.id)) }}><Icon name="pin" size={18} /></button>}
                    {canDelete && <button className="iconbtn" title="Supprimer" onClick={() => { setActive(null); void run(() => api.deleteMessage(channelId, m.id)) }}><Icon name="trash" size={18} /></button>}
                  </div>
                )}
                {reactFor === m.id && (
                  <div style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                    <EmojiPicker allowGif={false} onClose={() => setReactFor(null)} onEmoji={(emoji) => { setReactFor(null); setActive(null); void run(() => api.toggleReaction(channelId, m.id, emoji)) }} />
                  </div>
                )}
              </div>
            </div>
            </Fragment>
          )
        })}
      </div>

      {image && (
        <div className="attach">
          <img src={image} alt="" />
          <button className="small ghost" onClick={() => setImage(null)}>Retirer l&apos;image</button>
        </div>
      )}

      {!dm && (server.myTimeoutUntil ?? 0) > Date.now() ? (
        <div className="composer muted">⏸ Tu es en pause jusqu&apos;à {new Date(server.myTimeoutUntil as number).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} : tu ne peux pas écrire.</div>
      ) : !dm && server.lockdown && !perms.manage_messages && !perms.moderate_members ? (
        <div className="composer muted">🔒 Le serveur est verrouillé par les modérateurs.</div>
      ) : !perms.send_messages || (channel.readonly && !perms.manage_messages) ? (
        <div className="composer muted">🔒 {channel.readonly ? 'Ce salon est en lecture seule.' : "Tu n'as pas la permission d'écrire ici."}</div>
      ) : (
      <>
      {replyTo && (
        <div className="replybar">
          <span className="ellipsis">Réponse à <b>{replyTo.author.username}</b> : {(replyTo.content || '[pièce jointe]').replace(/<@[\w-]+>/g, '@…')}</span>
          <button type="button" className="iconbtn" onClick={() => setReplyTo(null)}><Icon name="x" size={16} /></button>
        </div>
      )}
      <form className="composer" onSubmit={(e) => { e.preventDefault(); void send() }}>
        {!dm && !recording && <ComposerMenu channelId={channelId} members={members} me={me.id} text={text} onMessage={addLocal} notice={(t) => setError(t)} onVoice={() => { if (perms.attach_files) setRecording(true); else setError("Tu n'as pas la permission d'envoyer des fichiers ici.") }} />}
        {perms.attach_files && !recording && (
          <label className="attach-btn" title="Joindre une image">
            <Icon name="plus" size={22} />
            <input type="file" accept="image/*" onChange={(e) => void pickImage(e)} hidden />
          </label>
        )}
        {recording ? <VoiceRecorderBar onSend={sendVoice} onCancel={() => setRecording(false)} /> : <textarea
          ref={taRef}
          rows={1}
          value={text}
          maxLength={server.settings?.maxMessageLength ?? 2000}
          placeholder={dm ? `Écrire à ${dm.username}` : `Envoyer un message dans #${channel.name}`}
          onChange={(e) => onType(e.target.value, e.target.selectionStart ?? e.target.value.length)}
          onKeyDown={(e) => {
            if (e.key === 'Tab' && candidates.length) { e.preventDefault(); chooseMention(candidates[0]); return }
            if (e.key === 'Enter' && !e.shiftKey) {
              if (candidates.length) { e.preventDefault(); chooseMention(candidates[0]); return }
              e.preventDefault()
              void send()
            }
          }}
        />}
        {!recording && <button type="button" className="iconbtn" title="Emojis et GIFs" onClick={() => setPicker((x) => !x)}><Icon name="smile" size={24} /></button>}
        {!recording && <button className="iconbtn" title="Envoyer" disabled={sending || (!text.trim() && !image)}><Icon name="send" size={22} /></button>}
        {candidates.length > 0 && (
          <div className="mention-list">
            {candidates.map((m) => (
              <button type="button" key={m.id} onMouseDown={(e) => { e.preventDefault(); chooseMention(m) }}>
                <Avatar url={m.avatar_url} name={m.username} size={22} /> <span className="ellipsis">{api.displayName(m)}</span>
              </button>
            ))}
          </div>
        )}
        {picker && (
          <EmojiPicker
            allowGif={server.settings?.allowGifs !== false}
            onClose={() => setPicker(false)}
            onEmoji={insertEmoji}
            onGif={(url) => { setPicker(false); void send(url) }}
          />
        )}
      </form>
      </>
      )}
    </div>
  )
}
