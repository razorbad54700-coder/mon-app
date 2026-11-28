import { useCallback, useEffect, useRef, useState } from 'react'
import * as api from '../lib/api'
import { subscribe } from '../lib/events'
import Avatar from './Avatar'
import { fxClass, styleOf } from '../lib/nameStyle'
import Icon from './Icon'
import EmojiPicker from './EmojiPicker'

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

export default function ChatView({
  server,
  channel,
  me,
  members,
  onChanged,
}: {
  server: api.ServerInfo
  channel: api.Channel
  me: api.User
  members: api.Member[]
  onChanged: () => void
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
    void load()
  }, [load])

  // Mises à jour en direct
  useEffect(() => {
    return subscribe((type, data) => {
      if (type === 'open') return void load()
      if (!data || data.channelId !== channelId) return
      if (type === 'message') {
        const m = api.fixMessage(data as api.Message)
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]))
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
      const m = await api.sendMessage(channelId, content, gif ? null : image, gif)
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]))
      stick.current = true
      if (!gif) { setText(''); setImage(null) }
      setError(null)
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
      <div className="chat-head"><Icon name={channel.readonly ? 'megaphone' : 'hash'} size={22} /><span>{channel.name}</span>{channel.topic && <span className="muted">| {channel.topic}</span>}{channel.slowmode > 0 && <span className="muted">· mode lent {channel.slowmode}s</span>}{channel.nsfw && <span className="pill">18+</span>}</div>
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
        {messages.length === 0 && (
          <div className="muted" style={{ padding: 20 }}>
            <h2>Bienvenue dans #{channel.name} !</h2>
            C&apos;est le début du salon. Écris le premier message.
          </div>
        )}
        {messages.map((m, i) => {
          const prev = messages[i - 1]
          const head = !prev || prev.author.id !== m.author.id || m.created - prev.created > 5 * 60 * 1000
          const authorIsOwner = members.find((x) => x.id === m.author.id)?.isOwner
          const canDelete = m.author.id === me.id || (perms.manage_messages && !authorIsOwner)
          const nameCss = styleOf(m.author, m.author.role_color)
          const onlyEmoji = isOnlyEmoji(m.content, Boolean(m.image_url || m.gif_url))
          return (
            <div key={m.id} className={'msg' + (active === m.id ? ' active' : '') + (m.system ? ' sys' : '')} onClick={() => setActive(active === m.id ? null : m.id)}>
              {head && (
                <div className="msg-head">
                  <Avatar url={m.author.avatar_url} name={m.author.username} size={36} frame={m.author.frame} />
                  <span className={fxClass(m.author.name_fx)} style={nameCss}>{api.displayName(m.author)}</span>
                  {m.author.title && <span className="title-tag">{m.author.title}</span>}
                  <span className="muted">{fmt(m.created)}</span>
                </div>
              )}
              <div className="msg-body">
                {m.content && <div className={'msg-text' + (onlyEmoji ? ' jumbo' : '')}>{m.content}</div>}
                {m.gif_url && <img className="msg-gif" src={m.gif_url} alt="GIF" loading="lazy" />}
                {m.clip_url && <video className="msg-clip" src={m.clip_url} controls preload="metadata" onClick={(e) => e.stopPropagation()} />}
                {m.image_url && (
                  <a href={m.image_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                    <img className="msg-img" src={m.image_url} alt="" loading="lazy" />
                  </a>
                )}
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
                {(perms.add_reactions || canDelete) && (
                  <div className="hover-bar" onClick={(e) => e.stopPropagation()}>
                    {perms.add_reactions && api.REACTION_EMOJIS.slice(0, 3).map((emoji) => (
                      <button key={emoji} className="iconbtn" onClick={() => { setActive(null); void run(() => api.toggleReaction(channelId, m.id, emoji)) }}>{emoji}</button>
                    ))}
                    {perms.add_reactions && <button className="iconbtn" title="Ajouter une réaction" onClick={() => setReactFor(m.id)}><Icon name="smile" size={18} /></button>}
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
          )
        })}
      </div>

      {image && (
        <div className="attach">
          <img src={image} alt="" />
          <button className="small ghost" onClick={() => setImage(null)}>Retirer l&apos;image</button>
        </div>
      )}

      {!perms.send_messages || (channel.readonly && !perms.manage_messages) ? (
        <div className="composer muted">🔒 {channel.readonly ? 'Ce salon est en lecture seule.' : "Tu n'as pas la permission d'écrire ici."}</div>
      ) : (
      <form className="composer" onSubmit={(e) => { e.preventDefault(); void send() }}>
        {perms.attach_files && (
          <label className="attach-btn" title="Joindre une image">
            <Icon name="plus" size={22} />
            <input type="file" accept="image/*" onChange={(e) => void pickImage(e)} hidden />
          </label>
        )}
        <textarea
          ref={taRef}
          rows={1}
          value={text}
          maxLength={server.settings?.maxMessageLength ?? 2000}
          placeholder={`Envoyer un message dans #${channel.name}`}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void send()
            }
          }}
        />
        <button type="button" className="iconbtn" title="Emojis et GIFs" onClick={() => setPicker((x) => !x)}><Icon name="smile" size={24} /></button>
        <button className="iconbtn" title="Envoyer" disabled={sending || (!text.trim() && !image)}><Icon name="send" size={22} /></button>
        {picker && (
          <EmojiPicker
            allowGif={server.settings?.allowGifs !== false}
            onClose={() => setPicker(false)}
            onEmoji={insertEmoji}
            onGif={(url) => { setPicker(false); void send(url) }}
          />
        )}
      </form>
      )}
    </div>
  )
}
