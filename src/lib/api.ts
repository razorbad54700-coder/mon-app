// Client pour parler au serveur MonApp.
export type Status = 'online' | 'idle' | 'dnd' | 'invisible' | 'offline'

export type CustomStatus = { emoji: string; text: string }
export type User = {
  id: string
  founder?: boolean
  activity?: { name: string; since: number } | null
  username: string
  bio: string
  pronouns: string
  custom_status: CustomStatus | null
  banner_color: string
  avatar_url: string | null
  status: Status
  name_color: string
  name_font: string
  name_effect: string
  frame: string | null
  name_fx: string | null
  title: string | null
  title_rarity?: Rarity | null
  name_colors?: string[]
  name_angle?: number
  name_anim?: boolean
  name_deco?: NameDeco
  profile_fx?: string | null
}
export type NameDeco = { italic?: boolean; underline?: boolean; strike?: boolean; caps?: boolean; lightweight?: boolean; spacing?: number; size?: number }
export type ProfileLink = { label: string; url: string }
export type FullProfile = User & {
  location: string
  links: ProfileLink[]
  banner_url: string | null
  created: number
  banner_fx: string | null
  badges: string[]
  coins?: number
  card_colors?: string[]
  card_angle?: number
  banner_colors?: string[]
  banner_angle?: number
  bio_color?: string
  profile_accent?: string
  tagline?: string
}

export const PERM_LIST = [
  { key: 'administrator', label: 'Administrateur', hint: 'Toutes les permissions, sans exception', group: 'Général' },
  { key: 'manage_server', label: 'Gérer le serveur', hint: 'Nom, icône, description, communauté, code d\'invitation', group: 'Général' },
  { key: 'manage_roles', label: 'Gérer les rôles', hint: 'Créer des rôles et les donner (seulement ceux sous le sien)', group: 'Général' },
  { key: 'manage_channels', label: 'Gérer les salons', hint: 'Créer, modifier, supprimer des salons', group: 'Général' },
  { key: 'manage_messages', label: 'Gérer les messages', hint: 'Supprimer les messages des autres, ignorer le mode lent', group: 'Modération' },
  { key: 'manage_nicknames', label: 'Gérer les surnoms', hint: 'Changer le surnom des autres membres', group: 'Modération' },
  { key: 'kick_members', label: 'Exclure des membres', hint: '', group: 'Modération' },
  { key: 'ban_members', label: 'Bannir des membres', hint: '', group: 'Modération' },
  { key: 'moderate_members', label: 'Modérer les membres', hint: 'Pause, avertissements, notes, signalements, verrouillage', group: 'Modération' },
  { key: 'create_invite', label: 'Voir/créer des invitations', hint: '', group: 'Membres' },
  { key: 'change_nickname', label: 'Changer son surnom', hint: '', group: 'Membres' },
  { key: 'send_messages', label: 'Envoyer des messages', hint: '', group: 'Texte' },
  { key: 'attach_files', label: 'Envoyer des images / clips', hint: '', group: 'Texte' },
  { key: 'add_reactions', label: 'Ajouter des réactions', hint: '', group: 'Texte' },
  { key: 'connect', label: 'Rejoindre les salons vocaux', hint: '', group: 'Vocal' },
  { key: 'speak', label: 'Parler', hint: '', group: 'Vocal' },
  { key: 'video', label: 'Activer la caméra', hint: '', group: 'Vocal' },
  { key: 'screen_share', label: "Partager son écran", hint: '', group: 'Vocal' },
  { key: 'use_soundboard', label: 'Utiliser le soundboard', hint: '', group: 'Vocal' },
  { key: 'create_clips', label: 'Enregistrer des clips', hint: '', group: 'Vocal' },
  { key: 'manage_soundboard', label: 'Gérer le soundboard', hint: 'Ajouter / supprimer des sons', group: 'Vocal' },
] as const
export type PermKey = (typeof PERM_LIST)[number]['key']
export type Perms = Partial<Record<PermKey, boolean>>

export type Role = { id: string; name: string; color: string; hoist: boolean; permissions: Perms; rank: number }
export type Member = User & { roles: string[]; nick: string | null; joined: number; isOwner: boolean; timeoutUntil?: number | null; xp?: number; level?: number }
export type Channel = { id: string; name: string; type: 'text' | 'voice'; topic: string; slowmode: number; readonly: boolean; category?: string; nsfw?: boolean; userLimit?: number; roles?: string[]; private?: boolean; allowed?: string[]; status?: string; ttlHours?: number }
export type Community = { enabled: boolean; rules: string; welcome: string; requireAccept: boolean; public: boolean }
export type Sound = { id: string; name: string; emoji: string; url: string }
export type VoiceParticipant = {
  userId: string
  muted: boolean
  deafened: boolean
  camera: boolean
  screen: boolean
  screenStreamId: string | null
  recording: boolean
}
export type ServerSettings = {
  autoRole: string | null; welcomeChannel: string | null; joinMessages: boolean; joinText: string; minMemberMinutes: number
  bannedWords: string[]; blockLinks: boolean; allowGifs: boolean; maxMessageLength: number; retentionDays: number
  maxMembers: number; voiceLimit: number; spamPer5s: number; tags: string[]; language: string
  colors: string[]; colorAngle: number; bannerColors: string[]; bannerAngle: number
  inviteMaxUses: number; inviteExpiresHours: number; defaultSlowmode: number; motto: string
  lockdown: boolean; minAccountHours: number; automod: Automod
}
export type Automod = {
  enabled: boolean; maxMentions: number; maxCaps: number; blockInvites: boolean; repeatLimit: number
  action: 'delete' | 'warn' | 'timeout'; timeoutMinutes: number; warnLimit: number; warnAction: 'timeout' | 'kick' | 'ban'; warnMinutes: number
}
export type ServerInfo = {
  settings?: Partial<ServerSettings>
  inviteInfo?: { uses: number; created: number }
  lockdown?: boolean
  myTimeoutUntil?: number | null
  reportsOpen?: number
  id: string
  name: string
  description: string
  icon_url: string | null
  isOwner: boolean
  perms: Perms
  invite: string | null
  channels: Channel[]
  roles: Role[]
  everyone?: { permissions: Perms }
  myRoles: string[]
  nick: string | null
  needsAccept: boolean
  community: Community
  memberCount: number
  voice: Record<string, VoiceParticipant[]>
  voiceSince?: Record<string, number>
  boost?: { count: number; level: number }
  voiceMax?: number
  sounds: Sound[]
}
export type DiscoverEntry = { id: string; name: string; description: string; icon_url: string | null; memberCount: number; joined: boolean }

import { DEFAULT_SERVER, DEFAULT_SIGNUP_CODE } from './defaults'

const K_SERVER = 'monapp.server'
const K_TOKEN = 'monapp.token'

function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* stockage indisponible */
  }
}

export function normalizeAddress(input: string): string {
  let a = input.trim().replace(/\/+$/, '')
  if (!a) return ''
  if (!/^https?:\/\//i.test(a)) {
    // sans « http(s):// » : une adresse avec un port ou une IP locale = http, un nom de domaine = https
    const host = a.split('/')[0]
    const local = /:\d+$/.test(host) || /^(localhost|\d{1,3}(\.\d{1,3}){3})$/i.test(host.split(':')[0]) || !host.includes('.')
    a = (local ? 'http://' : 'https://') + a
  }
  return a
}

// Quand l'appli est ouverte depuis le serveur lui-même (navigateur), on utilise automatiquement son adresse
const hosted = typeof window !== 'undefined' && (window as unknown as { __MONAPP_HOSTED__?: boolean }).__MONAPP_HOSTED__ === true
// Adresse fixée dans defaults.ts : elle passe avant tout le reste (plus rien à saisir)
export const serverLocked = Boolean(DEFAULT_SERVER)
export const fixedSignupCode = DEFAULT_SIGNUP_CODE.trim()
let base = (serverLocked ? normalizeAddress(DEFAULT_SERVER) : '') || read(K_SERVER) || (hosted ? window.location.origin : '')
if (hosted && base !== window.location.origin) base = window.location.origin
export const isHosted = hosted
export const getServerAddress = () => base
export function setServerAddress(address: string) {
  base = serverLocked ? normalizeAddress(DEFAULT_SERVER) : normalizeAddress(address)
  write(K_SERVER, base)
}

export const getToken = () => read(K_TOKEN)
export const setToken = (t: string | null) => write(K_TOKEN, t)

export const absUrl = (u: string | null): string | null => (u ? base + u : null)
const fixUser = <T extends { avatar_url: string | null }>(u: T): T => ({ ...u, avatar_url: absUrl(u.avatar_url) })
const fixFull = (u: FullProfile): FullProfile => ({ ...fixUser(u), banner_url: absUrl(u.banner_url) })
const fixServer = (s: ServerInfo): ServerInfo => ({
  ...s,
  icon_url: absUrl(s.icon_url),
  sounds: s.sounds.map((x) => ({ ...x, url: base + x.url })),
})

export class NetworkError extends Error {}
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function call<T>(method: string, path: string, body?: unknown, auth = true): Promise<T> {
  if (!base) throw new NetworkError("Aucune adresse de serveur n'est configurée.")
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const token = getToken()
  if (auth && token) headers.Authorization = 'Bearer ' + token
  let res: Response
  try {
    res = await fetch(base + '/api' + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new NetworkError('Impossible de joindre le serveur. Est-il allumé ? L\'adresse est-elle bonne ?')
  }
  let data: { error?: string } = {}
  try {
    data = await res.json()
  } catch {
    /* pas de JSON */
  }
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'Erreur ' + res.status)
  return data as T
}

export async function ping(address: string): Promise<{ signupCode: boolean; google?: boolean }> {
  const target = normalizeAddress(address)
  let res: Response
  try {
    res = await fetch(target + '/api/ping')
  } catch {
    throw new NetworkError('Impossible de joindre ce serveur. Vérifie l\'adresse et qu\'il est bien lancé.')
  }
  const data = await res.json().catch(() => null)
  if (!data || data.app !== 'MonApp') throw new NetworkError("Cette adresse n'est pas un serveur MonApp.")
  return data
}

export async function signUp(username: string, password: string, signupCode: string) {
  const r = await call<{ token: string; user: User }>('POST', '/signup', { username, password, signupCode }, false)
  setToken(r.token)
  return fixUser(r.user)
}
// Le compte a la double sécurité : le serveur demande un code avant de donner accès
export class NeedTwoFactor extends Error {
  ticket: string
  constructor(ticket: string) {
    super('Code de double sécurité nécessaire')
    this.ticket = ticket
  }
}
export async function signIn(username: string, password: string) {
  const r = await call<{ token?: string; user?: User; need2fa?: boolean; ticket?: string }>('POST', '/login', { username, password }, false)
  if (r.need2fa && r.ticket) throw new NeedTwoFactor(r.ticket)
  setToken(r.token as string)
  return fixUser(r.user as User)
}
export async function signIn2fa(ticket: string, code: string) {
  const r = await call<{ token: string; user: User }>('POST', '/login/2fa', { ticket, code }, false)
  setToken(r.token)
  return fixUser(r.user)
}
// ----- sécurité du compte -----
export type DeviceSession = { id: string; name: string; ip: string; created: number; last: number; current: boolean }
export const listSessions = async () => (await call<{ sessions: DeviceSession[] }>('GET', '/me/sessions')).sessions
export const revokeSession = (id: string) => call('DELETE', `/me/sessions/${id}`)
export const revokeOtherSessions = () => call('POST', '/me/sessions/revoke-others')
export const changePassword = (oldPassword: string, newPassword: string) => call<{ ok: boolean }>('POST', '/me/password', { oldPassword, newPassword })
export const eventsTicket = async () => (await call<{ ticket: string }>('POST', '/events/ticket')).ticket
export const twoFaState = () => call<{ enabled: boolean; backupLeft: number }>('GET', '/me/2fa')
export const twoFaSetup = () => call<{ secret: string; uri: string }>('POST', '/me/2fa/setup')
export const twoFaEnable = (code: string) => call<{ backupCodes: string[] }>('POST', '/me/2fa/enable', { code })
export const twoFaBackup = (code: string) => call<{ backupCodes: string[] }>('POST', '/me/2fa/backup', { code })
export const twoFaDisable = (password: string, code: string) => call('POST', '/me/2fa/disable', { password, code })
export async function signOut() {
  try {
    await (await import('./push')).stopPush()
  } catch {
    /* peu importe */
  }
  try {
    await call('POST', '/logout')
  } catch {
    /* peu importe */
  }
  setToken(null)
}

export const getMe = async () => fixFull((await call<{ user: FullProfile }>('GET', '/me')).user)
export type ProfilePatch = Partial<Omit<FullProfile, 'id' | 'avatar_url' | 'banner_url' | 'created'>> & {
  avatar?: string | null
  banner?: string | null
}
export const updateMe = async (patch: ProfilePatch) => fixFull((await call<{ user: FullProfile }>('PATCH', '/me', patch)).user)
export async function getProfile(userId: string, serverId?: string) {
  const r = await call<{ user: FullProfile; member?: Member }>('GET', `/users/${userId}/profile` + (serverId ? `?server=${serverId}` : ''))
  return { user: fixFull(r.user), member: r.member ? fixUser(r.member) : undefined }
}

const srv = async (p: Promise<{ server: ServerInfo }>) => fixServer((await p).server)
const S = (id: string) => `/servers/${id}`
export const listServers = async () => (await call<{ servers: ServerInfo[] }>('GET', '/servers')).servers.map(fixServer)
export const createServer = (name: string) => srv(call('POST', '/servers', { name }))
export const joinServer = (code: string) => srv(call('POST', '/servers/join', { code }))
export const updateServer = (id: string, patch: {
  name?: string; description?: string; icon?: string | null; community?: Partial<Community>; everyone?: { permissions: Perms }
}) => srv(call('PATCH', S(id), patch))
export const deleteServer = (id: string) => call('DELETE', S(id))
export const leaveServer = (id: string) => call('POST', `${S(id)}/leave`)
export const resetInvite = (id: string) => srv(call('POST', `${S(id)}/invite/reset`))
export const transferServer = (id: string, userId: string) => call('POST', `${S(id)}/transfer`, { userId })
export const acceptRules = (id: string) => srv(call('POST', `${S(id)}/accept-rules`))
export const discover = async () =>
  (await call<{ servers: DiscoverEntry[] }>('GET', '/discover')).servers.map((d) => ({ ...d, icon_url: absUrl(d.icon_url) }))
export const joinPublic = (id: string) => srv(call('POST', `${S(id)}/join-public`))

export const createChannel = (id: string, name: string, type: 'text' | 'voice' = 'text', topic = '', extra: { private?: boolean; allowed?: string[] } = {}) =>
  srv(call('POST', `${S(id)}/channels`, { name, type, topic, ...extra }))
export const updateChannel = (id: string, cid: string, patch: Partial<Pick<Channel, 'name' | 'topic' | 'slowmode' | 'readonly'>>) =>
  srv(call('PATCH', `${S(id)}/channels/${cid}`, patch))
export const deleteChannel = (id: string, cid: string) => srv(call('DELETE', `${S(id)}/channels/${cid}`))

export const createRole = (id: string, role: { name: string; color: string; hoist: boolean; permissions: Perms }) =>
  srv(call('POST', `${S(id)}/roles`, role))
export const updateRole = (id: string, rid: string, patch: Partial<Pick<Role, 'name' | 'color' | 'hoist' | 'permissions'>>) =>
  srv(call('PATCH', `${S(id)}/roles/${rid}`, patch))
export const deleteRole = (id: string, rid: string) => srv(call('DELETE', `${S(id)}/roles/${rid}`))
export const moveRole = (id: string, rid: string, dir: 'up' | 'down') => srv(call('POST', `${S(id)}/roles/${rid}/move`, { dir }))

export const listMembers = async (id: string) => (await call<{ members: Member[] }>('GET', `${S(id)}/members`)).members.map(fixUser)
export const setMemberRoles = (id: string, userId: string, roles: string[]) => call('PUT', `${S(id)}/members/${userId}/roles`, { roles })
export const setNick = (id: string, userId: string, nick: string | null) => call('PATCH', `${S(id)}/members/${userId}`, { nick })
export const kickMember = (id: string, userId: string) => call('DELETE', `${S(id)}/members/${userId}`)
export const banMember = (id: string, userId: string, reason = '', hours = 0) => call('POST', `${S(id)}/members/${userId}/ban`, { reason, hours })
export const listBans = async (id: string) =>
  (await call<{ bans: { userId: string; username: string; reason: string; at: number; until?: number | null }[] }>('GET', `${S(id)}/bans`)).bans
export const unban = (id: string, userId: string) => call('DELETE', `${S(id)}/bans/${userId}`)

export const addSound = (id: string, name: string, emoji: string, data: string) => srv(call('POST', `${S(id)}/sounds`, { name, emoji, data }))
export const deleteSound = (id: string, sid: string) => srv(call('DELETE', `${S(id)}/sounds/${sid}`))
export const playSound = (soundId: string) => call('POST', '/voice/sound', { soundId })

export const displayName = (m: { username: string; nick?: string | null }) => m.nick || m.username

// Lit un fichier en data-URL
export const fileToDataUrl = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(new Error('Fichier illisible.'))
    r.readAsDataURL(file)
  })

// Envoie un clip vidéo (WebM) dans un salon texte
export async function uploadClip(channelId: string, blob: Blob, caption: string) {
  let res: Response
  try {
    res = await fetch(`${base}/api/channels/${channelId}/clips?caption=${encodeURIComponent(caption)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'video/webm', Authorization: 'Bearer ' + getToken() },
      body: blob,
    })
  } catch {
    throw new NetworkError("Impossible d'envoyer le clip : serveur injoignable.")
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'Erreur ' + res.status)
}

// Réduit une image à 128 px pour l'avatar
export function imageToAvatar(file: File, size = 128, jpeg = false): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const scale = Math.min(1, size / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.width * scale))
      canvas.height = Math.max(1, Math.round(img.height * scale))
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(jpeg ? canvas.toDataURL('image/jpeg', 0.8) : canvas.toDataURL('image/png'))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Image illisible.'))
    }
    img.src = url
  })
}

// ---------- Messages ----------
export type Author = Pick<User, 'id' | 'username' | 'avatar_url' | 'name_color' | 'name_font' | 'name_effect' | 'frame' | 'name_fx' | 'title' | 'title_rarity' | 'founder'> & { nick: string | null; role_color: string | null }
export type Message = {
  id: string
  channelId: string
  author: Author
  content: string
  image_url: string | null
  clip_url: string | null
  gif_url?: string | null
  system?: boolean
  edited?: number | null
  pinned?: boolean
  mentions?: string[]
  thread?: string | null
  thread_count?: number
  poll?: Poll
  lfg?: Lfg
  audio_url?: string | null
  wave?: string
  dur?: number
  game?: MiniGame
  bot?: boolean
  reply?: { id: string; gone?: boolean; author_id?: string; author_name?: string; text?: string } | null
  created: number
  reactions: Record<string, string[]>
}
export const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🔥', '🎉', '👀']

export const fixMessage = (m: Message): Message => ({ ...m, author: fixUser(m.author), image_url: absUrl(m.image_url), clip_url: absUrl(m.clip_url), audio_url: absUrl(m.audio_url ?? null) })

// Les conversations privées ont un id qui commence par « dm » (les salons sont des UUID hexadécimaux)
const CB = (id: string) => (id.startsWith('dm') ? `/dms/${id}` : `/channels/${id}`)

export async function listMessages(channelId: string, before?: string) {
  const r = await call<{ messages: Message[]; hasMore: boolean }>(
    'GET',
    `${CB(channelId)}/messages` + (before ? `?before=${encodeURIComponent(before)}` : '')
  )
  return { messages: r.messages.map(fixMessage), hasMore: r.hasMore }
}
export async function sendMessage(channelId: string, content: string, image: string | null, gif?: string | null, reply?: string | null) {
  const r = await call<{ message: Message }>('POST', `${CB(channelId)}/messages`, { content, image, gif: gif || undefined, reply: reply || undefined })
  return fixMessage(r.message)
}
// Version « v0.14 » : fils de discussion + commandes / (qui peuvent répondre par une simple notice, sans message)
export async function sendMessageEx(channelId: string, content: string, image: string | null, gif?: string | null, reply?: string | null, thread?: string | null) {
  const r = await call<{ message: Message | null; notice?: string }>('POST', `${CB(channelId)}/messages`, { content, image, gif: gif || undefined, reply: reply || undefined, thread: thread || undefined })
  return { message: r.message ? fixMessage(r.message) : null, notice: r.notice }
}
export const deleteMessage = (channelId: string, messageId: string) =>
  call('DELETE', `${CB(channelId)}/messages/${messageId}`)
export const toggleReaction = (channelId: string, messageId: string, emoji: string) =>
  call('PUT', `${CB(channelId)}/messages/${messageId}/reactions`, { emoji })

// Réduit une photo à 1280 px max (JPEG) pour l'envoyer dans un message
export function imageToUpload(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const scale = Math.min(1, 1280 / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.width * scale))
      canvas.height = Math.max(1, Math.round(img.height * scale))
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      let quality = 0.82
      let data = canvas.toDataURL('image/jpeg', quality)
      while (data.length * 0.75 > 800 * 1024 && quality > 0.3) {
        quality -= 0.15
        data = canvas.toDataURL('image/jpeg', quality)
      }
      if (data.length * 0.75 > 800 * 1024) reject(new Error('Image trop lourde.'))
      else resolve(data)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Image illisible.'))
    }
    img.src = url
  })
}

// ---------- Vocal ----------
export const getIce = async () => (await call<{ iceServers: RTCIceServer[] }>('GET', '/ice')).iceServers
export const joinVoiceChannel = async (channelId: string) =>
  (await call<{ participants: VoiceParticipant[] }>('POST', `/voice/${channelId}/join`)).participants
export const leaveVoiceChannel = () => call('POST', '/voice/leave')
// Appels privés (conversation privée)
export type DmCallInfo = { dmId: string; status: 'ringing' | 'active'; incoming: boolean; from: User | null; at: number; since: number | null }
export const dmCallStart = async (dmId: string) => (await call<{ participants: VoiceParticipant[] }>('POST', `/dms/${dmId}/call`)).participants
export const dmCallAccept = async (dmId: string) => (await call<{ participants: VoiceParticipant[] }>('POST', `/dms/${dmId}/call/accept`)).participants
export const dmCallDecline = (dmId: string) => call('POST', `/dms/${dmId}/call/decline`)
export const dmCalls = async () => (await call<{ calls: DmCallInfo[] }>('GET', '/dms/calls')).calls.map((c) => ({ ...c, from: c.from ? fixUser(c.from) : null }))
export const setVoiceState = (state: Partial<Omit<VoiceParticipant, 'userId'>>) => call('POST', '/voice/state', state)
export const sendSignal = (to: string, data: unknown) => call('POST', '/voice/signal', { to, data })

// ---------- Économie ----------
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic'
export type ShopSlot = 'frame' | 'banner_fx' | 'name_fx' | 'title' | 'profile_fx'
export type ShopItem = {
  id: string; slot: ShopSlot; name: string; emoji: string; price: number
  value?: string | null; exclusive?: boolean; rarity?: Rarity; fam?: string | null; famLabel?: string | null; pal?: string | null; season?: string | null
}
export type Palette = { key: string; name: string; c1: string; c2: string; c3: string }
export type ShopCatalog = { items: ShopItem[]; palettes: Palette[]; families: Record<'name_fx' | 'frame' | 'banner_fx' | 'profile_fx', { key: string; label: string }[]>; seasons?: { key: string; label: string; emoji: string }[] }
export type Quest = { id: string; label: string; goal: number; reward: number; progress: number; claimed: boolean }
export type BadgeInfo = { id: string; name: string; emoji: string; desc: string; bonus: number; earned: boolean }
export type Economy = {
  coins: number
  daily: { canClaim: boolean; streak: number; reward: number; savesStreak?: boolean }
  quests: Quest[]
  badges: BadgeInfo[]
  stats: Record<string, number>
  inventory: string[]
  equipped: Partial<Record<ShopItem['slot'], string>>
  shop: ShopItem[] // (anciens clients) la liste complète est sur getShop()
  shop_v?: string
  founder?: boolean
}
export const getEconomy = () => call<Economy>('GET', '/economy')
// Catalogue complet (≈ 590 objets) : mis en mémoire pour la session, par serveur
let shopCache: { base: string; data: ShopCatalog } | null = null
export async function getShop(force = false): Promise<ShopCatalog> {
  if (!force && shopCache && shopCache.base === base) return shopCache.data
  const data = await call<ShopCatalog>('GET', '/shop')
  shopCache = { base, data }
  return data
}
export const claimDaily = () => call<{ reward: number; economy: Economy }>('POST', '/economy/daily')
export const claimQuest = (id: string) => call<{ reward: number; economy: Economy }>('POST', `/economy/quests/${id}/claim`)
export const buyItem = async (itemId: string) => (await call<{ economy: Economy }>('POST', '/shop/buy', { itemId })).economy
export const equipItem = async (slot: ShopItem['slot'], itemId: string | null) =>
  (await call<{ economy: Economy }>('POST', '/shop/equip', { slot, itemId })).economy

// ---------- Jeux ----------
export type GameStatus = 'playing' | 'completed' | 'backlog' | 'wishlist'
export type Game = { name: string; status: GameStatus; platform: string; hours: number; rating: number; favorite: boolean; emoji: string; note: string }
export const GAME_STATUS_LABEL: Record<GameStatus, string> = { playing: '▶ En cours', completed: 'Terminé', backlog: '📚 À faire', wishlist: '🎁 Souhaité' }
export const PLATFORMS = ['PC', 'PlayStation', 'Xbox', 'Switch', 'Mobile', 'Autre']
export const getMyGames = () => call<{ games: Game[]; public: boolean }>('GET', '/me/games')
export const saveMyGames = (games: Game[], isPublic: boolean) => call<{ games: Game[]; public: boolean }>('PUT', '/me/games', { games, public: isPublic })
export const getUserGames = (id: string) => call<{ games: Game[]; hidden?: boolean }>('GET', `/users/${id}/games`)

// ---------- Google ----------
export const googleStatus = () => call<{ linked: boolean; email: string | null; googleOnly: boolean }>('GET', '/me/google')
export const googleUnlink = () => call('DELETE', '/me/google')
// Ouvre la page Google du serveur dans le navigateur, puis attend le résultat
export async function googleFlow(opts: { link?: boolean; onWait?: () => void } = {}): Promise<{ token?: string; linked?: boolean }> {
  const { state } = await call<{ state: string }>('POST', '/google/start', fixedSignupCode ? { signupCode: fixedSignupCode } : undefined, Boolean(opts.link))
  window.open(`${base}/google?state=${state}`, '_blank')
  opts.onWait?.()
  const end = Date.now() + 5 * 60 * 1000
  while (Date.now() < end) {
    await new Promise((r) => setTimeout(r, 2000))
    const r = await call<{ pending?: boolean; token?: string; linked?: boolean; need2fa?: boolean; ticket?: string }>('GET', `/google/poll?state=${state}`, undefined, false)
    if (!r.pending) {
      if (r.need2fa && r.ticket) throw new NeedTwoFactor(r.ticket)
      if (r.token) setToken(r.token)
      return r
    }
  }
  throw new Error('Temps écoulé : recommence la connexion Google.')
}

// ---------- Réglages avancés du serveur, journal, GIFs ----------
export const saveSettings = (serverId: string, patch: Partial<ServerSettings>) => srv(call('PATCH', `/servers/${serverId}/settings`, patch))
export const moveChannel = (serverId: string, channelId: string, dir: 'up' | 'down') => srv(call('POST', `/servers/${serverId}/channels/${channelId}/move`, { dir }))
export const patchChannelExtra = (serverId: string, channelId: string, patch: Partial<Pick<Channel, 'category' | 'nsfw' | 'userLimit' | 'roles' | 'name' | 'topic' | 'slowmode' | 'readonly'>>) =>
  srv(call('PATCH', `/servers/${serverId}/channels/${channelId}`, patch))
export type AuditEntry = { id: string; at: number; by: string; by_name: string; text: string }
export const listAudit = async (serverId: string) => (await call<{ audit: AuditEntry[] }>('GET', `/servers/${serverId}/audit`)).audit
export type Gif = { id: string; url: string; preview: string; w: number; h: number }
export const searchGifs = (q: string) => call<{ enabled: boolean; gifs: Gif[] }>('GET', '/gifs' + (q ? `?q=${encodeURIComponent(q)}` : ''))

// ---------- Modifier, épingler, rechercher, amis, messages privés ----------
export async function editMessage(channelId: string, messageId: string, content: string) {
  return fixMessage((await call<{ message: Message }>('PATCH', `${CB(channelId)}/messages/${messageId}`, { content })).message)
}
export const togglePin = (channelId: string, messageId: string) => call<{ pinned: boolean }>('PUT', `/channels/${channelId}/messages/${messageId}/pin`)
export const listPins = async (channelId: string) => (await call<{ messages: Message[] }>('GET', `/channels/${channelId}/pins`)).messages.map(fixMessage)
export type SearchResult = Message & { channelName: string }
export const searchServer = async (serverId: string, q: string) => {
  const r = await call<{ results: SearchResult[]; total: number }>('GET', `/servers/${serverId}/search?q=${encodeURIComponent(q)}`)
  return { total: r.total, results: r.results.map((m) => ({ ...fixMessage(m), channelName: m.channelName })) }
}
export const markDmRead = (dmId: string) => call('POST', `/dms/${dmId}/read`)

export type Friends = { friends: User[]; incoming: User[]; outgoing: User[]; blocked: User[] }
export const getFriends = async (): Promise<Friends> => {
  const r = await call<Friends>('GET', '/friends')
  return { friends: r.friends.map(fixUser), incoming: r.incoming.map(fixUser), outgoing: r.outgoing.map(fixUser), blocked: r.blocked.map(fixUser) }
}
export const addFriend = (username: string) => call<{ state: string }>('POST', '/friends', { username })
export const addFriendById = (userId: string) => call<{ state: string }>('POST', '/friends', { userId })
export const acceptFriend = (id: string) => call('POST', `/friends/${id}`)
export const removeFriend = (id: string) => call('DELETE', `/friends/${id}`)
export const blockUser = (id: string) => call('POST', `/blocks/${id}`)
export const unblockUser = (id: string) => call('DELETE', `/blocks/${id}`)
export type DmInfo = { id: string; peer: User; last: { text: string; created: number; mine: boolean } | null; unread: number; updated: number }
export const listDms = async () => (await call<{ dms: DmInfo[] }>('GET', '/dms')).dms.map((d) => ({ ...d, peer: fixUser(d.peer) }))
export const openDm = async (userId: string) => {
  const d = (await call<{ dm: DmInfo }>('POST', '/dms', { userId })).dm
  return { ...d, peer: fixUser(d.peer) }
}

// ---------- Modération ----------
export const timeoutMember = (sid: string, uid: string, minutes: number, reason = '') => call('POST', `/servers/${sid}/members/${uid}/timeout`, { minutes, reason })
export const warnMember = (sid: string, uid: string, reason: string) => call('POST', `/servers/${sid}/members/${uid}/warn`, { reason })
export const noteMember = (sid: string, uid: string, text: string) => call('POST', `/servers/${sid}/members/${uid}/notes`, { text })
export type ModInfo = { warns: { id: string; byName: string; reason: string; at: number }[]; notes: { id: string; by: string; text: string; at: number }[]; timeoutUntil: number | null }
export const getModInfo = (sid: string, uid: string) => call<ModInfo>('GET', `/servers/${sid}/members/${uid}/mod`)
export const deleteWarn = (sid: string, uid: string, wid: string) => call('DELETE', `/servers/${sid}/members/${uid}/warns/${wid}`)
export const deleteNote = (sid: string, uid: string, nid: string) => call('DELETE', `/servers/${sid}/members/${uid}/notes/${nid}`)
export const setLockdown = (sid: string, on: boolean) => call('POST', `/servers/${sid}/lockdown`, { on })
export const reportMessage = (channelId: string, messageId: string, reason: string) => call('POST', `/channels/${channelId}/messages/${messageId}/report`, { reason })
export type Report = { id: string; channelId: string; channelName: string; msgId: string; reporterName: string; authorName: string; author: string; text: string; reason: string; at: number; status: 'open' | 'resolved' | 'dismissed'; by?: string }
export const listReports = async (sid: string, status = 'open') => (await call<{ reports: Report[] }>('GET', `/servers/${sid}/reports?status=${status}`)).reports
export const handleReport = (sid: string, rid: string, action: 'resolve' | 'dismiss' | 'delete') => call('POST', `/servers/${sid}/reports/${rid}`, { action })
export const purgeChannel = (channelId: string, count: number, userId?: string) => call<{ deleted: number }>('POST', `/channels/${channelId}/purge`, { count, userId })

// ---------- Notifications téléphone ----------
export const registerPush = (token: string, enabled = true) => call('POST', '/me/push', { token, enabled })
export const unregisterPush = (token: string) => call('DELETE', '/me/push', { token })
export const setPushEnabled = (enabled: boolean) => call('PUT', '/me/push', { enabled })
export const getPushState = () => call<{ available: boolean; phones: number; on: boolean }>('GET', '/me/push')

// ---------- Mises à jour ----------
declare const __APP_VERSION__: string
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0'
export type UpdateInfo = { enabled: boolean; version?: string; page?: string; notes?: string; error?: string; assets?: { name: string; url: string; sha256?: string }[] }
export async function checkUpdate(): Promise<UpdateInfo | null> {
  try {
    const r = await fetch(base + '/api/update')
    return r.ok ? ((await r.json()) as UpdateInfo) : null
  } catch {
    return null
  }
}
// true si a est plus récent que b (ex. « 0.10.0 » > « 0.9.3 »)
export function isNewer(a: string, b: string): boolean {
  const x = a.split('.').map((n) => parseInt(n, 10) || 0), y = b.split('.').map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
  return false
}

// ---------- Fondateur ----------
export const founderAnnounce = (serverId?: string) => call<{ announced: boolean; viewers?: number }>('POST', '/founder/announce', { serverId })
export type AdminOverview = {
  users: number; online: number; servers: number; messages: number; voiceNow: number; uptimeSec: number; signupCode: string | null; reports?: number
  shop: { id: string; name: string; emoji: string; slot: string; exclusive: boolean; rarity?: string; fam?: string | null; pal?: string | null; price?: number }[]
  badges: { id: string; name: string; emoji: string }[]
}
export type AdminUser = {
  id: string; username: string; coins: number; created: number; lastSeen: number; status: string; items: number; badges: number
  disabled: boolean; founder: boolean; servers: number; avatar_url: string | null
}
export type AdminServer = { id: string; name: string; owner: string; members: number; channels: number; lockdown: boolean; mine: boolean; invite: string; icon_url: string | null; boosts?: number }
export const adminOverview = () => call<AdminOverview>('GET', '/admin/overview')
export type AdminHealth = {
  version: string; demarreDepuisSec: number; memoireMo: number; connectes: number; comptes: number
  disque: { libreMo: number; totalMo: number } | null; baseMo: number | null; alertes: string[]
  sauvegarde: { ok: boolean; dernierEnvoiSec: number | null; echecs: number; derniereErreur: string | null; jetonExpireLe: number | null } | null
}
export const adminHealth = () => call<AdminHealth>('GET', '/admin/health')
export const adminSyncNow = () => call<{ sauvegarde: AdminHealth['sauvegarde'] }>('POST', '/admin/sync-now')
export type AdminLogRow = { at: number; by: string; text: string }
export const adminLog = async () => (await call<{ log: AdminLogRow[] }>('GET', '/admin/log')).log
export const adminUsers = async (q: string) => (await call<{ users: AdminUser[] }>('GET', `/admin/users?q=${encodeURIComponent(q)}`)).users
export const adminGrant = (id: string, body: { coins?: number | 'max'; items?: string[] | 'all'; badges?: string[] | 'all' }) => call<{ given: string[] }>('POST', `/admin/users/${id}/grant`, body)
export const adminRevoke = (id: string, body: { coins?: number; items?: string[] | 'all'; badges?: string[] | 'all' }) => call<{ ok: boolean }>('POST', `/admin/users/${id}/revoke`, body)
export const adminDisable = (id: string, disabled: boolean) => call<{ ok: boolean }>('POST', `/admin/users/${id}/disable`, { disabled })
export const adminPassword = (id: string, password: string) => call<{ ok: boolean }>('POST', `/admin/users/${id}/password`, { password })
export const adminServers = async () => (await call<{ servers: AdminServer[] }>('GET', '/admin/servers')).servers
export const adminEnterServer = (id: string) => call<{ server: ServerInfo }>('POST', `/admin/servers/${id}/enter`)
export const adminLockServer = (id: string) => call<{ lockdown: boolean }>('POST', `/admin/servers/${id}/lockdown`)
export const adminDeleteServer = (id: string) => call<{ ok: boolean }>('POST', `/admin/servers/${id}/delete`)
export const adminAnnounce = (text: string, serverId?: string) => call<{ reached: number }>('POST', '/admin/announce', { text, serverId })

// ---------- Jeu en cours, boosts, événements, invitations vocales ----------
export const setActivity = (name: string | null, auto = false) => call<{ activity: User['activity'] }>('POST', '/me/activity', { name, auto })
export type BoostInfo = {
  count: number; level: number; next: number | null; price: number; days: number; steps: number[]
  perks: { level: number; text: string }[]; mine: number; boosters: { user: User; count: number }[]; realMoney: boolean
}
export const getBoosts = (id: string) => call<BoostInfo>('GET', `${S(id)}/boosts`)
export const boostServer = (id: string, count = 1, method: 'coins' | 'card' = 'coins') => call<{ ok: boolean; level: number; coins: number }>('POST', `${S(id)}/boost`, { count, method })
export type ServerEvent = { id: string; title: string; description: string; start: number; channelId: string | null; creator: string; creatorName: string; interested: number; mine: boolean }
export const listEvents = async (id: string) => (await call<{ events: ServerEvent[] }>('GET', `${S(id)}/events`)).events
export const createEvent = (id: string, e: { title: string; description: string; start: number; channelId?: string | null }) => call<{ event: ServerEvent }>('POST', `${S(id)}/events`, e)
export const toggleInterest = (id: string, eid: string) => call<{ mine: boolean; interested: number }>('POST', `${S(id)}/events/${eid}/interest`)
export const deleteEvent = (id: string, eid: string) => call<{ ok: boolean }>('DELETE', `${S(id)}/events/${eid}`)
export const setVoiceStatus = (cid: string, text: string) => call<{ ok: boolean }>('PUT', `/voice/${cid}/status`, { text })
export const inviteToVoice = (userId: string, channelId: string) => call<{ invited?: boolean; moved?: boolean }>('POST', '/voice/invite', { userId, channelId })
export const answerVoiceInvite = async (id: string, accept: boolean) => {
  const r = await call<{ channelId?: string; server?: ServerInfo }>('POST', `/voice/invite/${id}/${accept ? 'accept' : 'decline'}`)
  return r.channelId ? { channelId: r.channelId, serverId: r.server?.id ?? '' } : null
}
export const reportStream = (userId: string, reason: string) => call<{ ok: boolean }>('POST', '/voice/report', { userId, reason })
export const pingServer = async () => {
  const t = performance.now()
  await fetch(getServerAddress() + '/api/ping', { cache: 'no-store' })
  return Math.round(performance.now() - t)
}
export type StreamReport = { id: string; by: string; byName: string; target: string; targetName: string; serverName: string; reason: string; at: number }
export const adminReports = async () => (await call<{ reports: StreamReport[] }>('GET', '/admin/reports')).reports
export const adminDeleteReport = (id: string) => call<{ ok: boolean }>('POST', `/admin/reports/${id}/delete`)
export const adminBoostServer = (id: string, count: number) => call<{ level: number; count: number }>('POST', `/admin/servers/${id}/boost`, { count })


// =====================================================================
// Fonctions étendues : fils, sondages, jeux, vocaux, rappels, boutique du jour, cadeaux, échanges, classements…
// =====================================================================
export type Poll = { question: string; multi: boolean; closes: number | null; options: { text: string; voters: string[] }[] }
export type Lfg = { game: string; slots: number; note: string; closes: number | null; closed: boolean; players: { id: string; username: string }[]; host: string }
export type Wrapped = {
  year: number; messages: number; words: number; images: number; privateMessages: number; activeDays: number; longestRun: number
  busiestHour: number | null; busiestDay: string | null; topChannels: { name: string; server: string; count: number }[]
  reactionsReceived: number; topEmojis: { emoji: string; count: number }[]; bestMessage: { text: string; reactions: number; channel: string } | null
  coinsEarned: number; badges: number; bestDailyStreak: number; note: string
}
export type McStatus = { configured: boolean; host?: string; port?: number; up?: boolean; online?: number; max?: number; version?: string; motd?: string; players?: string[]; error?: string }
export type DailyChallenge = { game: string; name: string; lower: boolean; bonus: number; done: boolean; mine: number | null; rows: { name: string; score: number }[] }
export type MiniGame =
  | { type: 'ttt'; players: string[]; board: string; turn: number; status: 'play' | 'done'; winner: string | null }
  | { type: 'pfc'; players: string[]; status: 'play' | 'done'; winner: string | null; played: string[]; moves?: Record<string, string> }
  | { type: 'quiz'; q: string; options: string[]; status: 'play' | 'done'; winner: string | null; tried: string[]; answer?: number; reward: number }

export const createLfg = async (channelId: string, game: string, slots: number, note: string, minutes: number) =>
  fixMessage((await call<{ message: Message }>('POST', `/channels/${channelId}/lfg`, { game, slots, note, minutes })).message)
export const lfgAction = async (channelId: string, messageId: string, action: 'join' | 'leave' | 'close') =>
  fixMessage((await call<{ message: Message }>('POST', `/channels/${channelId}/messages/${messageId}/lfg`, { action })).message)
export const getWrapped = (year?: number) => call<Wrapped>('GET', `/me/wrapped${year ? `?year=${year}` : ''}`)
export const steamState = () => call<{ available: boolean; steamId: string | null }>('GET', '/me/steam')
export const steamLink = (steamId: string) => call<{ steamId: string }>('PUT', '/me/steam', { steamId })
export const steamUnlink = () => call<{ steamId: null }>('DELETE', '/me/steam')
export const minecraftStatus = (serverId: string) => call<McStatus>('GET', `/servers/${serverId}/minecraft`)
export const minecraftSet = (serverId: string, host: string, port?: number) => call<McStatus>('PUT', `/servers/${serverId}/minecraft`, { host, port })
export type WatchState = { videoId: string; playing: boolean; t: number; by: string; at: number }
export const getWatch = async () => (await call<{ state: WatchState | null }>('GET', '/voice/watch')).state
export const watchLoad = async (videoId: string) => (await call<{ state: WatchState | null }>('POST', '/voice/watch', { action: 'load', videoId })).state
export const watchDo = (action: 'play' | 'pause' | 'seek' | 'stop', t?: number) => call<{ state: WatchState | null }>('POST', '/voice/watch', { action, t })
export const dailyChallenge = () => call<DailyChallenge>('GET', '/arcade/daily')
export const createPoll = async (channelId: string, question: string, options: string[], multi: boolean, hours: number) =>
  fixMessage((await call<{ message: Message }>('POST', `/channels/${channelId}/polls`, { question, options, multi, hours })).message)
export const votePoll = async (channelId: string, messageId: string, options: number[]) =>
  fixMessage((await call<{ message: Message }>('POST', `/channels/${channelId}/messages/${messageId}/vote`, { options })).message)
export const getThread = async (channelId: string, rootId: string) => {
  const r = await call<{ root: Message; messages: Message[] }>('GET', `/channels/${channelId}/threads/${rootId}`)
  return { root: fixMessage(r.root), messages: r.messages.map(fixMessage) }
}
export const playGame = async (channelId: string, messageId: string, move: number | string) =>
  fixMessage((await call<{ message: Message }>('POST', `/channels/${channelId}/messages/${messageId}/game`, { move })).message)

export async function sendVoiceNote(channelId: string, blob: Blob, wave: string, dur: number, thread?: string | null) {
  const type = blob.type.split(';')[0] || 'audio/webm'
  let res: Response
  try {
    res = await fetch(`${getServerAddress()}/api/channels/${channelId}/voice-notes?wave=${wave}&dur=${Math.round(dur)}${thread ? `&thread=${thread}` : ''}`, {
      method: 'POST', headers: { 'Content-Type': type, Authorization: 'Bearer ' + getToken() }, body: blob,
    })
  } catch { throw new NetworkError("Impossible d'envoyer le message vocal : serveur injoignable.") }
  const data = (await res.json().catch(() => ({}))) as { error?: string; message?: Message }
  if (!res.ok || !data.message) throw new ApiError(res.status, data.error ?? 'Erreur ' + res.status)
  return fixMessage(data.message)
}

export type Reminder = { id: string; at: number; text: string; channelId: string | null; serverId: string | null; messageId: string | null }
export const listReminders = async () => (await call<{ reminders: Reminder[] }>('GET', '/reminders')).reminders
export const addReminder = (body: { text: string; in?: number; at?: number; channelId?: string; serverId?: string; messageId?: string }) => call<{ reminder: Reminder }>('POST', '/reminders', body)
export const deleteReminder = (id: string) => call('DELETE', `/reminders/${id}`)
export type Scheduled = { id: string; channelId: string; serverId: string; content: string; at: number }
export const listScheduled = async () => (await call<{ scheduled: Scheduled[] }>('GET', '/scheduled')).scheduled
export const addScheduled = (channelId: string, content: string, at: number) => call<{ scheduled: Scheduled }>('POST', '/scheduled', { channelId, content, at })
export const deleteScheduled = (id: string) => call('DELETE', `/scheduled/${id}`)

export type LinkPreview = { title: string; description: string; site: string; url: string; image_url: string | null }
const previewCache = new Map<string, Promise<LinkPreview | null>>()
export function getPreview(url: string): Promise<LinkPreview | null> {
  let p = previewCache.get(url)
  if (!p) {
    p = call<{ preview: LinkPreview }>('GET', `/preview?url=${encodeURIComponent(url)}`)
      .then((r) => ({ ...r.preview, image_url: r.preview.image_url ? `${getServerAddress()}${r.preview.image_url}&token=${encodeURIComponent(getToken() ?? '')}` : null }))
      .catch(() => null)
    previewCache.set(url, p)
  }
  return p
}
export const translateText = async (text: string, to = 'fr') => (await call<{ text: string }>('GET', `/translate?text=${encodeURIComponent(text)}&to=${to}`)).text

export type LeaderRow = { rank: number; value: number; level?: number; user: Pick<User, 'id' | 'username' | 'avatar_url' | 'frame' | 'name_fx' | 'name_colors' | 'name_angle' | 'name_anim' | 'name_color' | 'name_font' | 'name_effect' | 'title' | 'title_rarity'> }
export const getLeaderboard = async (kind: string, serverId?: string) => {
  const r = await call<{ top: LeaderRow[]; me: { rank: number; value: number } | null }>('GET', `/leaderboard?kind=${kind}${serverId ? `&server=${serverId}` : ''}`)
  return { me: r.me, top: r.top.map((x) => ({ ...x, user: fixUser(x.user) })) }
}
export type DailyShop = { day: string; endsAt: number; items: { id: string; orig: number; price: number; off: number }[]; seasons: { key: string; label: string; emoji: string; active: boolean; start: number; end: number }[] }
export const getDailyShop = () => call<DailyShop>('GET', '/shop/daily')
export const giftItem = (to: string, itemId: string) => call<{ economy: unknown }>('POST', '/shop/gift', { to, itemId })
export type Trade = { id: string; from: string; from_name: string; to: string; to_name: string; give: string; want: string; status: string; created: number; expires: number }
export const listTrades = async () => (await call<{ trades: Trade[] }>('GET', '/trades')).trades
export const proposeTrade = (to: string, give: string, want: string) => call<{ trade: Trade }>('POST', '/trades', { to, give, want })
export const answerTrade = (id: string, action: 'accept' | 'decline' | 'cancel') => call<{ trade: Trade }>('POST', `/trades/${id}/${action}`)
export type Levels = { enabled: boolean; me: { xp: number; level: number; from: number; next: number }; levelRoles: { level: number; roleId: string }[] }
export const getLevels = (serverId: string) => call<Levels>('GET', `/servers/${serverId}/levels`)
export const saveLevels = (serverId: string, patch: { enabled?: boolean; levelRoles?: { level: number; roleId: string }[] }) => call<{ enabled: boolean; levelRoles: { level: number; roleId: string }[] }>('PATCH', `/servers/${serverId}/levels`, patch)
export type Webhook = { id: string; name: string; channelId: string; url: string }
export const listWebhooks = async (serverId: string) => (await call<{ webhooks: Webhook[] }>('GET', `/servers/${serverId}/webhooks`)).webhooks
export const createWebhook = async (serverId: string, channelId: string, name: string) => (await call<{ webhook: Webhook }>('POST', `/servers/${serverId}/webhooks`, { channelId, name })).webhook
export const deleteWebhook = (serverId: string, id: string) => call('DELETE', `/servers/${serverId}/webhooks/${id}`)
export const setChannelTtl = (channelId: string, hours: number) => call('PUT', `/channels/${channelId}/ttl`, { hours })
export type BackupInfo = { backups: { file: string; bytes: number }[]; last: { at: number; reason: string } | null; everyHours: number }
export const adminBackups = () => call<BackupInfo>('GET', '/admin/backups')
export const adminBackupNow = () => call<{ backups: { file: string; bytes: number }[] }>('POST', '/admin/backup')
export const adminRestart = () => call('POST', '/admin/restart')
export const adminStatus = () => call<{ online: number; users: number; servers: number; inVoice: number; filesMo: number; quotaMo: number; uptime: number; version: string }>('GET', '/admin/status')
export const serverStatusUrl = () => `${getServerAddress()}/status`

// ---------- Salle de jeux ----------
export type ArcadePlayer = { id: string; name: string; left: boolean; score: number }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ArcadeSession = { id: string; channelId: string; game: string; variant: string; name: string; host: string; phase: 'lobby' | 'play' | 'over'; msg: string; winners: string[]; min: number; max: number; lateJoin: boolean; created: number; now: number; players: ArcadePlayer[]; st: any }
export type ArcadeGame = { id: string; name: string; icon: string; cat: string; desc: string; min: number; max: number; variants?: { id: string; name: string }[] }
export type ArcadeSolo = { id: string; name: string; max: number; lower: boolean }
export const arcadeGames = () => call<{ games: ArcadeGame[]; solo: ArcadeSolo[] }>('GET', '/arcade/games')
export const arcadeCurrent = (cid: string) => call<{ session: ArcadeSession | null }>('GET', `/channels/${cid}/arcade`)
export const arcadeCreate = (cid: string, game: string, variant?: string, difficulty?: string) => call<{ session: ArcadeSession }>('POST', `/channels/${cid}/arcade`, { game, variant, difficulty })
export const arcadeDo = (sid: string, what: 'join' | 'leave' | 'start' | 'close') => call<{ ok: boolean }>('POST', `/arcade/${sid}/${what}`, {})
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const arcadeAct = (sid: string, a: Record<string, any>) => call<{ ok: boolean }>('POST', `/arcade/${sid}/act`, a)
export type ArcadeRank = { userId: string; name: string; wins: number; played: number; byGame: Record<string, { w: number; p: number }> }
export const arcadeLeaderboard = async () => (await call<{ rows: ArcadeRank[] }>('GET', '/arcade/leaderboard')).rows
export const arcadeBest = (game: string) => call<{ game: string; lower: boolean; rows: { userId: string; name: string; score: number; at: number }[] }>('GET', `/arcade/best?game=${encodeURIComponent(game)}`)
