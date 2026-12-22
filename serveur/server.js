// MonApp — serveur. Aucune dépendance : seulement Node.js 18+.
// Lancement : node server.js   (ou double-clic sur lancer-serveur.bat)
const http = require('http')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const PORT = Number(process.env.PORT) || 3000
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data')
const dir = (name) => {
  const d = path.join(DATA_DIR, name)
  fs.mkdirSync(d, { recursive: true })
  return d
}
dir('sauvegardes')
const IMG_DIR = dir('images')
const CLIP_DIR = dir('clips')
const SOUND_DIR = dir('sons')

// ---------- Configuration ----------
const VERSION = '0.21.0'
const CONFIG_FILE = path.join(DATA_DIR, 'config.json')
// Écrit dans un fichier temporaire puis le renomme : si le courant ou le disque lâche au mauvais moment, l'ancien fichier reste intact.
function writeFileAtomic(file, text) {
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, text)
  fs.renameSync(tmp, file)
}
let config
try {
  config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'))
} catch {
  // Premier lancement : on crée un code d'inscription aléatoire
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const code = Array.from(crypto.randomBytes(6), (b) => alphabet[b % alphabet.length]).join('')
  config = { codeInscription: code }
  writeFileAtomic(CONFIG_FILE, JSON.stringify(config, null, 2))
}

// ---------- Stockage : base SQLite (v0.18). Les anciens fichiers JSON sont repris automatiquement au premier lancement ----------
const DATA_FILE = path.join(DATA_DIR, 'data.json')
const MSG_FILE = path.join(DATA_DIR, 'messages.json')
const day = new Date().toISOString().slice(0, 10)
// Conseil : mettre « dbDir » dans config.json pour garder la base sur le disque interne (SSD) plutôt que sur un disque USB.
const DB_DIR = config.dbDir ? path.resolve(config.dbDir) : DATA_DIR
let STORE
try {
  STORE = require('./store.js').open({ file: path.join(DB_DIR, 'monapp.db'), dataDir: DATA_DIR })
} catch (e) {
  console.error(e.message)
  process.exit(1)
}
{
  const chk = STORE.integrity()
  if (chk !== 'ok') {
    console.error('La base de données semble abîmée (' + chk + ').')
    console.error('Ne continue pas : va dans data\\sauvegardes, prends le fichier auto-monapp-….db le plus récent, copie-le à la place de monapp.db (serveur éteint), ou lance : node outils/restaurer.js NOM-DU-FICHIER.db')
    process.exit(1)
  }
}
function readJson(file, label) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (e) {
    if (e.code === 'ENOENT') return null
    console.error(`Le fichier ${label} est illisible :`, e.message)
    process.exit(1)
  }
}
let db, msgs
if (STORE.isEmpty()) {
  // premier lancement en 0.18 (ou tout nouveau serveur) : on reprend data.json et messages.json s'ils existent
  const oldDb = readJson(DATA_FILE, 'de données')
  const oldMsgs = readJson(MSG_FILE, 'des messages')
  db = Object.assign({ users: {}, sessions: {}, servers: {} }, oldDb || {})
  msgs = oldMsgs || {}
  if (oldDb || oldMsgs) {
    for (const f of [DATA_FILE, MSG_FILE]) {
      if (!fs.existsSync(f)) continue
      fs.copyFileSync(f, path.join(DATA_DIR, 'sauvegardes', `avant-sqlite-${path.basename(f, '.json')}-${day}.json`))
    }
    STORE.importJson(db, msgs)
    for (const f of [DATA_FILE, MSG_FILE]) if (fs.existsSync(f)) fs.renameSync(f, f + '.ancien')
    console.log('  Base SQLite : tes anciennes données ont été reprises (les anciens fichiers sont gardés en .ancien et dans data/sauvegardes).')
  }
} else {
  const L = STORE.loadAll()
  db = Object.assign({ users: {}, sessions: {}, servers: {} }, L.db)
  msgs = L.msgs
}
db.dms ??= {}

let saveTimer = null
let msgTimer = null
let saveFails = 0
function persist(fn) {
  try {
    fn()
    saveFails = 0
  } catch (e) {
    if (saveFails++ % 20 === 0) console.error('ATTENTION : enregistrement impossible (' + e.message + '). Disque plein ou fichier verrouillé ?')
  }
}
function saveNow() {
  persist(() => { STORE.saveDb(db); STORE.saveMsgs(msgs) })
}
function save() {
  if (saveTimer) return
  saveTimer = setTimeout(() => {
    saveTimer = null
    persist(() => STORE.saveDb(db))
  }, 400)
}
function saveMsgs() {
  if (msgTimer) return
  msgTimer = setTimeout(() => {
    msgTimer = null
    persist(() => STORE.saveMsgs(msgs))
  }, 400)
}
let exiting = false
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    if (exiting) return
    exiting = true
    saveNow()
    STORE.close()
    // hébergeurs sans disque durable : dernière sauvegarde GitHub avant l'arrêt (voir outils/render.js)
    try { if (typeof globalThis.__monappOnExit === 'function') await globalThis.__monappOnExit() } catch { /* ignoré */ }
    process.exit(0)
  })
}

// ---------- Outils ----------
class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
const bad = (m) => new HttpError(400, m)
const forbidden = (m = "Tu n'as pas la permission de faire ça.") => new HttpError(403, m)
const uid = () => crypto.randomUUID()
const FONTS = ['sans', 'serif', 'mono', 'cursive', 'impact', 'rounded', 'handwriting', 'elegant', 'typewriter', 'fantasy', 'narrow', 'wide']
const EFFECTS = ['none', 'glow', 'gradient']
const STATUSES = ['online', 'idle', 'dnd', 'invisible']
const HEX = /^#[0-9a-fA-F]{6}$/
const cpLen = (s) => [...s].length
function colorList(v, max, label) {
  if (v === undefined || v === null || v === '') return []
  if (!Array.isArray(v) || v.length > max || v.some((c) => !HEX.test(c))) throw bad(`${label} : ${max} couleurs maximum, au format #rrggbb.`)
  return v.map((c) => c.toLowerCase())
}
function angle(v, label) {
  const n = Number(v)
  if (!Number.isInteger(n) || n < 0 || n > 360) throw bad(`${label} : angle de 0 à 360.`)
  return n
}

// Pseudos : tout ce qu'on peut écrire est accepté (lettres stylées, symboles, emojis, marques combinantes, jonctions
// de largeur nulle, caractères de décoration…). Seuls restent interdits les caractères de CONTRÔLE et les
// instructions de sens d'écriture (embeddings/overrides bidi) : ils servent à tromper les autres membres.
const FORBIDDEN = /[\p{Cc}\u202A-\u202E\u2066-\u2069\uFEFF\p{Zl}\p{Zp}]/u
const INVISIBLE = FORBIDDEN
// Un nom doit contenir au moins un caractère réellement visible (pas seulement des espaces, marques ou « remplisseurs »).
const HAS_VISIBLE = /[^\s\p{Mn}\p{Me}\p{Cf}\u3164\u115F\u1160\u2800\u180E]/u
function name(v, min, max, label) {
  if (typeof v !== 'string') throw bad(`${label} invalide.`)
  const s = v.normalize('NFC').trim()
  const n = cpLen(s)
  if (n < min || n > max) throw bad(`${label} : ${min} à ${max} caractères.`)
  if (FORBIDDEN.test(s)) throw bad(`${label} : caractères de contrôle interdits.`)
  if (!HAS_VISIBLE.test(s)) throw bad(`${label} : il faut au moins un caractère visible.`)
  return s
}
// Clé de comparaison (unicité / connexion) : « 𝓙𝓸𝓳𝓸 » = « Jojo », et les caractères invisibles ne permettent pas de se faire passer pour un autre.
const nameKey = (s) => s.normalize('NFKC').replace(/[\p{Cf}\u3164\u115F\u1160\u2800\u180E]/gu, '').toLowerCase()
function freeText(v, max, label) {
  if (v === undefined || v === null) return ''
  if (typeof v !== 'string') throw bad(`${label} invalide.`)
  const s = v.replace(/\r\n/g, '\n').trim()
  if (cpLen(s) > max) throw bad(`${label} : ${max} caractères max.`)
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(s)) throw bad(`${label} : caractères interdits.`)
  return s
}
function dataUrl(v, types, maxBytes, label) {
  const m = new RegExp(`^data:(${types.join('|')});base64,([A-Za-z0-9+/=]+)$`).exec(String(v))
  if (!m) throw bad(`${label} invalide.`)
  const buf = Buffer.from(m[2], 'base64')
  if (buf.length > maxBytes) throw bad(`${label} trop lourd (${Math.round(maxBytes / 1024)} Ko max).`)
  if (!SEC.matchesMime(buf, m[1])) throw bad(`${label} : le fichier ne correspond pas à son format.`)
  return { mime: m[1], buf }
}

function hash(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex')
}
function sameHash(a, b) {
  const x = Buffer.from(a, 'hex')
  const y = Buffer.from(b, 'hex')
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}
// v0.21 : protections regroupées dans securite.js (testées à part)
const SEC = require('./securite.js')
const hashAsync = SEC.makeHasher()
const DUMMY_SALT = crypto.randomBytes(16).toString('hex') // pour répondre aussi lentement quand le pseudo n'existe pas
const busy = () => new HttpError(503, 'Le serveur est très sollicité, réessaie dans quelques secondes.')
async function hashOf(password, salt) {
  try { return await hashAsync(String(password).slice(0, 1000), salt) } catch (e) { if (e && e.code === 'BUSY') throw busy(); throw e }
}
async function passwordOk(user, pw) {
  if (typeof pw !== 'string' || !user || user.googleOnly) return false
  return sameHash(await hashOf(pw, user.salt), user.hash)
}

// ---------- Utilisateurs ----------
function presence(u) {
  if (Date.now() - (u.lastSeen || 0) > 45000) return 'offline'
  return u.status === 'invisible' ? 'offline' : u.status
}
function pub(u, self) {
  return {
    id: u.id,
    username: u.username,
    bio: u.bio,
    pronouns: u.pronouns || '',
    custom_status: u.custom_status || null,
    banner_color: u.banner_color || '',
    avatar_url: u.avatar ? `/api/avatar/${u.id}?v=${u.avatarV || 0}` : null,
    status: self ? u.status : presence(u),
    name_color: u.name_color,
    name_font: u.name_font,
    name_effect: u.name_effect,
    frame: u.equipped?.frame || null,
    name_fx: u.equipped?.name_fx || null,
    name_colors: u.name_colors || [],
    name_angle: u.name_angle ?? 90,
    name_anim: Boolean(u.name_anim),
    name_deco: u.name_deco || {},
    title: SHOP_BY[u.equipped?.title]?.value || null,
    title_rarity: SHOP_BY[u.equipped?.title]?.value ? SHOP_BY[u.equipped.title].rarity : null,
    founder: u.id === FOUNDER_ID,
    activity: u.activity && (self || presence(u) !== 'offline') ? { name: u.activity.name, since: u.activity.since } : null,
  }
}
const fullProfile = (u, self) => ({
  ...pub(u, self),
  location: u.location || '',
  links: u.links || [],
  banner_url: u.banner ? `/api/banner/${u.id}?v=${u.bannerV || 0}` : null,
  created: u.created,
  banner_fx: u.equipped?.banner_fx || null,
  profile_fx: u.equipped?.profile_fx || null,
  card_colors: u.card_colors || [],
  card_angle: u.card_angle ?? 135,
  banner_colors: u.banner_colors || [],
  banner_angle: u.banner_angle ?? 135,
  bio_color: u.bio_color || '',
  profile_accent: u.profile_accent || '',
  tagline: u.tagline || '',
  badges: (u.badges || []).map((b) => b.id),
})
const usernameTaken = (n, exceptId) =>
  Object.values(db.users).some((u) => u.id !== exceptId && nameKey(u.username) === nameKey(n))

// ---------- Sessions (v0.18) : le jeton n'est jamais gardé en clair (seulement son empreinte), chaque connexion = un appareil ----------
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex')
const SKEY = (t) => 'h:' + sha(t)
const DAY_MS = 864e5
const IDLE_MS = () => Math.max(1, Number(config.sessionJoursInactif) || 60) * DAY_MS // sans utilisation
const ABS_MS = () => Math.max(1, Number(config.sessionJoursMax) || 180) * DAY_MS // durée maximale, même en usage continu
// anciennes sessions (jeton en clair → empreinte) : personne n'est déconnecté
for (const [k, v] of Object.entries(db.sessions)) {
  if (k.startsWith('h:')) continue
  delete db.sessions[k]
  if (typeof v === 'string') db.sessions['h:' + sha(k)] = { u: v, created: Date.now(), last: Date.now(), name: 'Ancien appareil', ip: '' }
}
function deviceName(ua = '') {
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iOS/i.test(ua) ? 'iPhone / iPad' : /Windows/i.test(ua) ? 'Windows' : /Mac OS X|Macintosh/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : 'appareil inconnu'
  const app = /Electron/i.test(ua) ? 'Appli MonApp' : /; wv\)|Capacitor/i.test(ua) ? 'Appli MonApp' : /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox/i.test(ua) ? 'Firefox' : /Chrome|CriOS/i.test(ua) ? 'Chrome' : /Safari/i.test(ua) ? 'Safari' : 'Navigateur'
  return `${app} sur ${os}`
}
const ipShort = (ip = '') => (ip.includes(':') ? ip.split(':').slice(0, 3).join(':') + ':…' : ip.split('.').slice(0, 3).join('.') + '.x')
function newSession(userId, req) {
  const token = crypto.randomBytes(32).toString('hex')
  const name = deviceName(req ? String(req.headers['user-agent'] || '') : '')
  const known = Object.values(db.sessions).some((x) => x.u === userId && x.name === name)
  db.sessions[SKEY(token)] = { u: userId, created: Date.now(), last: Date.now(), name, ip: req ? ipShort(clientIp(req)) : '' }
  // alerte « nouvelle connexion » sur les autres appareils ouverts
  if (!known && Object.values(db.sessions).filter((x) => x.u === userId).length > 1)
    for (const c of clients) if (c.userId === userId) push(c, 'notice', { text: `Nouvelle connexion à ton compte : ${name}. Ce n'est pas toi ? Profil > Sécurité > Appareils connectés.` })
  save()
  return token
}
// retrouve la session d'un jeton (et la fait expirer si elle est trop vieille)
function getSession(token) {
  if (typeof token !== 'string' || !token) return null
  const k = SKEY(token)
  const r = db.sessions[k]
  if (!r) return null
  const now = Date.now()
  if (now - r.last > IDLE_MS() || now - r.created > ABS_MS()) {
    delete db.sessions[k]
    save()
    return null
  }
  if (now - r.last > 5 * 60e3) { r.last = now; save() }
  return r
}
// ---------- Double sécurité (code à 6 chiffres) ----------
const TOTP = require('./totp.js')
const KEY_FILE = path.join(DATA_DIR, 'cle-serveur.key')
let BOX
{
  let k
  try { k = Buffer.from(fs.readFileSync(KEY_FILE, 'utf8').trim(), 'hex') } catch { k = null }
  if (!k || k.length !== 32) {
    k = crypto.randomBytes(32)
    fs.writeFileSync(KEY_FILE, k.toString('hex'), { mode: 0o600 })
  }
  BOX = TOTP.box(k)
}
const tickets = new Map() // ticket -> { userId, exp, tries } (connexion en attente du code)
function issueTicket(userId) {
  for (const [k, v] of tickets) if (v.exp < Date.now()) tickets.delete(k)
  const t = crypto.randomBytes(24).toString('hex')
  tickets.set(t, { userId, exp: Date.now() + 5 * 60e3, tries: 0 })
  return t
}
// vérifie un code TOTP (une seule utilisation par code) ou un code de secours ; renvoie true/false
function checkSecondFactor(user, code) {
  const t = user.totp
  if (!t || !t.enabled) return false
  const clean = String(code || '').trim()
  if (/^\d{3}\s?\d{3}$/.test(clean)) {
    let secret
    try { secret = BOX.dec(t.secret) } catch { return false }
    const step = TOTP.verify(secret, clean, { lastStep: t.last ?? -1 })
    if (step === null) return false
    t.last = step
    save()
    return true
  }
  const h = TOTP.hashCode(clean)
  const i = (t.backup || []).indexOf(h)
  if (i < 0) return false
  t.backup.splice(i, 1)
  save()
  return true
}
const dropSessionsOf = (userId, exceptKey) => {
  for (const k of Object.keys(db.sessions)) if (db.sessions[k].u === userId && k !== exceptKey) delete db.sessions[k]
}


// ---------- COMPTE FONDATEUR ----------
// v0.21 : le mot de passe (même haché) n'est plus écrit dans le code, puisque le dépôt GitHub est public.
// Les identifiants du fondateur viennent, dans l'ordre :
//   1. du fichier data/fondateur.json  (créé par : node outils/hash-fondateur.js)
//   2. des variables FOUNDER_SALT et FOUNDER_HASH (hébergeur sans disque)
//   3. sinon, de ce qui est déjà enregistré dans la base (le compte existe déjà : rien ne change pour toi)
const FOUNDER_ID = 'fondateur-mp4mc-0001'
const FOUNDER = { username: 'MP4_MC' }
function founderCreds() {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'fondateur.json'), 'utf8'))
    if (/^[\w-]{8,100}$/.test(String(j.salt)) && /^[0-9a-f]{128}$/.test(String(j.hash))) return { salt: j.salt, hash: j.hash }
  } catch { /* pas de fichier */ }
  const sa = process.env.FOUNDER_SALT, ha = process.env.FOUNDER_HASH
  if (sa && /^[\w-]{8,100}$/.test(sa) && /^[0-9a-f]{128}$/.test(ha || '')) return { salt: sa, hash: ha }
  return null
}
function ensureFounder() {
  // Si quelqu'un a déjà pris le pseudo avant, on le renomme poliment
  for (const o of Object.values(db.users)) {
    if (o.id !== FOUNDER_ID && nameKey(o.username) === nameKey(FOUNDER.username)) {
      let n = `${o.username}_2`
      for (let i = 3; usernameTaken(n); i++) n = `${o.username}_${i}`
      o.username = n
    }
  }
  let u = db.users[FOUNDER_ID]
  const creds = founderCreds()
  if (!u && !creds) {
    console.log('  Compte fondateur : aucun identifiant trouvé, le compte n\'est pas créé.')
    console.log('  → Lance « node outils/hash-fondateur.js » dans le dossier serveur (ou renseigne FOUNDER_SALT et FOUNDER_HASH).')
    return
  }
  if (!u) {
    u = db.users[FOUNDER_ID] = {
      id: FOUNDER_ID, username: FOUNDER.username, salt: creds.salt, hash: creds.hash, bio: 'Fondateur de MonApp 👑', avatar: null, avatarV: 0,
      status: 'online', name_color: '#ffd000', name_font: 'sans', name_effect: 'none',
      pronouns: '', location: '', custom_status: null, links: [], banner_color: '#3a2a00', banner: null, bannerV: 0,
      created: Date.now(), lastSeen: Date.now(),
      name_colors: ['#fff3a0', '#ffd000', '#ff9500', '#ffd000'], name_angle: 90, name_anim: true,
      card_colors: ['#3a2a00', '#120c00'], banner_colors: ['#ffd000', '#ff7a00', '#3a2a00'], profile_accent: '#ffd000',
      tagline: 'Le Fondateur',
    }
  }
  u.username = FOUNDER.username
  if (creds) { u.salt = creds.salt; u.hash = creds.hash }
  u.founder = true
  u.disabled = false
  delete u.googleOnly
  u.equipped = { ...(u.equipped || {}) }
  u.equipped.frame ??= 'frame_founder'
  u.equipped.name_fx ??= 'nfx_founder'
  u.equipped.banner_fx ??= 'bfx_founder'
  u.equipped.title ??= 'title_founder'
  eco(u)
  for (const b of BADGES) if (b.id === 'founder' && !u.badges.some((x) => x.id === 'founder')) u.badges.push({ id: 'founder', at: Date.now() })
  save()
}

// ---------- Permissions et rôles ----------
const PERMS = [
  'administrator', 'manage_server', 'manage_roles', 'manage_channels', 'manage_messages', 'manage_nicknames',
  'manage_soundboard', 'kick_members', 'ban_members', 'moderate_members', 'create_invite', 'send_messages', 'attach_files',
  'add_reactions', 'change_nickname', 'connect', 'speak', 'video', 'screen_share', 'use_soundboard', 'create_clips',
]
const ALL = Object.fromEntries(PERMS.map((p) => [p, true]))
const DEFAULT_EVERYONE = {
  create_invite: true, send_messages: true, attach_files: true, add_reactions: true, change_nickname: true,
  connect: true, speak: true, video: true, screen_share: true, use_soundboard: true, create_clips: true,
}
function cleanPerms(obj) {
  const out = {}
  for (const p of PERMS) if (obj && obj[p] === true) out[p] = true
  return out
}

const defAutomod = () => ({ enabled: false, maxMentions: 0, maxCaps: 0, blockInvites: false, repeatLimit: 0, action: 'delete', timeoutMinutes: 5, warnLimit: 0, warnAction: 'timeout', warnMinutes: 60 })
const defMod = () => ({ warns: [], notes: {}, timeouts: {}, reports: [], lastAuto: {} })
const mkChannel = (n, type, topic = '') => ({ id: uid(), name: n, type, topic, slowmode: 0, readonly: false, category: '', nsfw: false, userLimit: 0, roles: [], private: false, allowed: [], status: '' })
const LANGS = ['fr', 'en', 'es', 'de', 'it', 'pt', 'ja', 'other']
const defSettings = () => ({
  autoRole: null, welcomeChannel: null, joinMessages: false, joinText: '', minMemberMinutes: 0, bannedWords: [], blockLinks: false,
  allowGifs: true, maxMessageLength: 2000, retentionDays: 0, maxMembers: 500, voiceLimit: 8, spamPer5s: 6, tags: [], language: 'fr',
  colors: [], colorAngle: 135, bannerColors: [], bannerAngle: 135, inviteMaxUses: 0, inviteExpiresHours: 0, defaultSlowmode: 0, motto: '',
  lockdown: false, minAccountHours: 0, automod: defAutomod(),
})
const newMember = (accepted) => ({ roles: [], nick: null, joined: Date.now(), accepted })

function newInvite() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code
  do {
    code = Array.from(crypto.randomBytes(8), (b) => alphabet[b % alphabet.length]).join('')
  } while (Object.values(db.servers).some((s) => s.invite === code))
  return code
}

function newServer(ownerId, serverName) {
  return {
    id: uid(), name: serverName, owner: ownerId, invite: newInvite(), created: Date.now(),
    description: '', icon: null, iconV: 0,
    community: { enabled: false, rules: '', welcome: '', requireAccept: false, public: false },
    everyone: { permissions: { ...DEFAULT_EVERYONE } },
    roles: [], // du plus haut au plus bas
    channels: [mkChannel('général', 'text'), mkChannel('vocal', 'voice')],
    members: { [ownerId]: newMember(true) },
    bans: {},
    sounds: [],
    settings: defSettings(),
    mod: defMod(),
    audit: [],
    inviteUses: 0,
    inviteCreated: Date.now(),
    boosts: [],
    events: [],
  }
}

// Met à jour les serveurs créés avec une ancienne version (rôles « owner / admin / member »)
function migrate() {
  let changed = false
  for (const s of Object.values(db.servers)) {
    s.description ??= ''
    s.icon ??= null
    s.iconV ??= 0
    s.community ??= { enabled: false, rules: '', welcome: '', requireAccept: false, public: false }
    s.everyone ??= { permissions: { ...DEFAULT_EVERYONE } }
    s.roles ??= []
    s.bans ??= {}
    s.sounds ??= []
    s.settings = { ...defSettings(), ...(s.settings || {}) }
    s.settings.automod = { ...defAutomod(), ...(s.settings.automod || {}) }
    s.mod = { ...defMod(), ...(s.mod || {}) }
    s.audit ??= []
    s.inviteUses ??= 0
    s.inviteCreated ??= s.created
    let adminRole = null
    for (const [id, v] of Object.entries(s.members)) {
      if (typeof v !== 'string') continue
      changed = true
      const mem = newMember(true)
      mem.joined = s.created
      if (v === 'admin') {
        if (!adminRole) {
          adminRole = {
            id: uid(), name: 'Admin', color: '#f0b232', hoist: true,
            permissions: cleanPerms({ manage_channels: true, moderate_members: true, manage_messages: true, manage_nicknames: true, manage_soundboard: true, kick_members: true, ban_members: true, create_invite: true }),
          }
          s.roles.push(adminRole)
        }
        mem.roles = [adminRole.id]
      }
      s.members[id] = mem
    }
    for (const c of s.channels) {
      c.type ??= 'text'
      c.topic ??= ''
      c.slowmode ??= 0
      c.readonly ??= false
      c.category ??= ''
      c.nsfw ??= false
      c.userLimit ??= 0
      c.roles ??= []
      c.private ??= false
      c.allowed ??= []
      c.status ??= ''
    }
    s.boosts ??= []
    s.events ??= []
  }
  db.streamReports ??= []
  if (changed) save()
}
migrate()

function permsOf(s, userId) {
  if (userId === FOUNDER_ID || s.owner === userId) return { ...ALL }
  const m = s.members[userId]
  if (!m) return {}
  const p = { ...s.everyone.permissions }
  for (const rid of m.roles) {
    const r = s.roles.find((x) => x.id === rid)
    if (r) Object.assign(p, r.permissions)
  }
  return p.administrator ? { ...ALL } : p
}
const has = (s, userId, perm) => Boolean(permsOf(s, userId)[perm])
function need(s, user, perm) {
  if (!has(s, user.id, perm)) throw forbidden()
}
const rankOf = (s, rid) => {
  const i = s.roles.findIndex((r) => r.id === rid)
  return i < 0 ? 0 : s.roles.length - i
}
function topRank(s, userId) {
  if (userId === FOUNDER_ID || s.owner === userId) return Infinity
  const m = s.members[userId]
  return m ? Math.max(0, ...m.roles.map((r) => rankOf(s, r))) : 0
}
function canActOn(s, actorId, targetId) {
  if (targetId === FOUNDER_ID) return false
  if (actorId === FOUNDER_ID) return true
  if (targetId === s.owner) return false
  if (s.owner === actorId) return true
  return topRank(s, actorId) > topRank(s, targetId)
}
function roleColor(s, userId) {
  const m = s.members[userId]
  if (!m) return null
  const r = s.roles.filter((x) => m.roles.includes(x.id) && x.color).sort((a, b) => rankOf(s, b.id) - rankOf(s, a.id))[0]
  return r ? r.color : null
}
// On ne peut pas donner une permission qu'on n'a pas soi-même
function checkGrant(s, user, perms) {
  const mine = permsOf(s, user.id)
  for (const p of Object.keys(perms)) if (!mine[p]) throw forbidden(`Tu ne peux pas donner la permission « ${p} » : tu ne l'as pas toi-même.`)
}

function serverFor(user, id) {
  const s = db.servers[id]
  if (!s || !s.members[user.id]) throw new HttpError(404, 'Serveur introuvable.')
  return s
}
const needsAccept = (s, userId) =>
  s.owner !== userId && userId !== FOUNDER_ID && s.community.enabled && s.community.requireAccept && !s.members[userId].accepted
function requireAccepted(s, user) {
  if (needsAccept(s, user.id)) throw forbidden("Accepte d'abord le règlement du serveur.")
}

const canSee = (s, userId, ch) => {
  if (ch.private) return userId === FOUNDER_ID || (ch.allowed || []).includes(userId)
  if (!ch.roles || !ch.roles.length || s.owner === userId || userId === FOUNDER_ID) return true
  const p = permsOf(s, userId)
  if (p.manage_channels) return true
  const m = s.members[userId]
  return Boolean(m && m.roles.some((r) => ch.roles.includes(r)))
}
const isMod = (s, id) => has(s, id, 'manage_messages') || has(s, id, 'moderate_members')
function timeoutLeft(s, id) {
  if (id === FOUNDER_ID) return 0
  const t = s.mod.timeouts[id]
  if (!t) return 0
  if (t <= Date.now()) { delete s.mod.timeouts[id]; return 0 }
  return t - Date.now()
}
function noticeTo(id, text) { for (const c of clients) if (c.userId === id) push(c, 'notice', { text }) }
const fmtDur = (ms) => { const m = Math.ceil(ms / 60000); return m >= 1440 ? `${Math.round(m / 1440)} j` : m >= 60 ? `${Math.round(m / 60)} h` : `${m} min` }
function applyTimeout(s, target, minutes, byName, reason) {
  if (minutes > 0) {
    s.mod.timeouts[target] = Date.now() + minutes * 60000
    noticeTo(target, `Tu es en pause sur « ${s.name} » pendant ${fmtDur(minutes * 60000)}${reason ? ` (${reason})` : ''}.`)
    audit(s, null, `${byName} a mis ${db.users[target]?.username ?? '?'} en pause ${fmtDur(minutes * 60000)}${reason ? ` — ${reason}` : ''}`)
  } else {
    delete s.mod.timeouts[target]
    audit(s, null, `${byName} a levé la pause de ${db.users[target]?.username ?? '?'}`)
  }
  save()
  broadcast(s, 'refresh', {})
}
function addWarn(s, target, byId, byName, reason) {
  s.mod.warns.push({ id: uid(), user: target, by: byId, byName, reason, at: Date.now() })
  if (s.mod.warns.length > 1000) s.mod.warns.shift()
  audit(s, byId, `${byName} a averti ${db.users[target]?.username ?? '?'} : ${reason}`)
  noticeTo(target, `Avertissement sur « ${s.name} » : ${reason}`)
  const am = s.settings.automod
  if (am.warnLimit > 0 && !isMod(s, target) && s.owner !== target) {
    const since = s.mod.lastAuto[target] || 0
    const n = s.mod.warns.filter((w) => w.user === target && w.at > since).length
    if (n >= am.warnLimit) {
      s.mod.lastAuto[target] = Date.now()
      const tn = db.users[target]?.username ?? '?'
      if (am.warnAction === 'timeout') applyTimeout(s, target, am.warnMinutes, 'Automod', `${n} avertissements`)
      else if (am.warnAction === 'kick') {
        delete s.members[target]; leaveVoice(target)
        audit(s, null, `Automod : ${tn} exclu (${n} avertissements)`)
        broadcast(s, 'refresh', {}, [target])
      } else {
        s.bans[target] = { reason: `${n} avertissements`, by: null, at: Date.now(), until: null }
        delete s.members[target]; leaveVoice(target)
        audit(s, null, `Automod : ${tn} banni (${n} avertissements)`)
        broadcast(s, 'refresh', {}, [target])
      }
    }
  }
  save()
}
const recent = new Map()
function automodCheck(s, user, content) {
  const am = s.settings.automod
  if (!am.enabled || isMod(s, user.id) || s.owner === user.id || user.id === FOUNDER_ID) return
  let why = null
  const mentions = (content.match(/<@[\w-]{8,40}>|@everyone\b/g) || []).length
  if (am.maxMentions > 0 && mentions >= am.maxMentions) why = `trop de mentions (${am.maxMentions} max)`
  if (!why && am.maxCaps > 0) {
    const letters = content.replace(/[^\p{L}]/gu, '')
    if (letters.length >= 10 && (letters.replace(/[^\p{Lu}]/gu, '').length * 100) / letters.length > am.maxCaps) why = 'trop de majuscules'
  }
  if (!why && am.blockInvites && /discord\.gg\/|discord(app)?\.com\/invite\//i.test(content)) why = "les liens d'invitation sont interdits"
  const key = `${s.id}:${user.id}`
  const now = Date.now()
  const list = (recent.get(key) || []).filter((x) => now - x.t < 30000)
  if (!why && am.repeatLimit > 0 && content.trim()) {
    const same = list.filter((x) => x.text === content.trim().toLowerCase()).length
    if (same + 1 >= am.repeatLimit) why = 'message répété trop souvent'
  }
  if (!why) { list.push({ t: now, text: content.trim().toLowerCase() }); recent.set(key, list); return }
  if (am.action === 'warn') addWarn(s, user.id, null, 'Automod', `Message bloqué : ${why}`)
  else if (am.action === 'timeout') applyTimeout(s, user.id, am.timeoutMinutes, 'Automod', why)
  throw bad(`Message bloqué par l'automod : ${why}.`)
}
function audit(s, by, text) {
  s.audit.push({ id: uid(), at: Date.now(), by, text: String(text).slice(0, 200) })
  while (s.audit.length > 300) s.audit.shift()
}


// ---------- Boosts de serveur (payés en pièces ; la carte bancaire n'est pas branchée) ----------
const BOOST_PRICE = 400
const BOOST_DAYS = 30
const BOOST_STEPS = [0, 2, 7, 14]
function boostInfo(s) {
  s.boosts ??= []
  const now = Date.now()
  if (s.boosts.some((b) => b.until <= now)) s.boosts = s.boosts.filter((b) => b.until > now)
  const count = s.boosts.length
  const level = count >= 14 ? 3 : count >= 7 ? 2 : count >= 2 ? 1 : 0
  return { count, level, next: level < 3 ? BOOST_STEPS[level + 1] : null }
}
const voiceMax = (s) => 8 + [0, 2, 4, 4][boostInfo(s).level]
const BOOST_PERKS = [
  { level: 1, text: 'Pastille de boost sur le serveur + vocal jusqu’à 10 personnes' },
  { level: 2, text: 'Vocal jusqu’à 12 personnes + cadre doré autour du serveur' },
  { level: 3, text: 'Nom du serveur animé (reflet doré) pour tout le monde' },
]

function serverView(s, user) {
  const perms = permsOf(s, user.id)
  const m = s.members[user.id]
  return {
    id: s.id,
    name: s.name,
    description: s.description,
    icon_url: s.icon ? `/api/server-icon/${s.id}?v=${s.iconV}` : null,
    isOwner: s.owner === user.id,
    perms,
    invite: perms.create_invite ? s.invite : null,
    channels: s.channels.filter((c) => canSee(s, user.id, c)),
    settings: perms.manage_server ? s.settings : (({ tags, language, colors, colorAngle, bannerColors, bannerAngle, maxMessageLength, allowGifs, motto }) => ({ tags, language, colors, colorAngle, bannerColors, bannerAngle, maxMessageLength, allowGifs, motto }))(s.settings),
    lockdown: Boolean(s.settings.lockdown),
    myTimeoutUntil: timeoutLeft(s, user.id) ? s.mod.timeouts[user.id] : null,
    reportsOpen: isMod(s, user.id) ? s.mod.reports.filter((r) => r.status === 'open').length : 0,
    inviteInfo: perms.manage_server ? { uses: s.inviteUses, created: s.inviteCreated } : undefined,
    roles: s.roles.map((r) => ({ id: r.id, name: r.name, color: r.color, hoist: r.hoist, permissions: r.permissions, rank: rankOf(s, r.id) })),
    everyone: perms.manage_roles || perms.manage_server ? s.everyone : undefined,
    myRoles: m.roles,
    nick: m.nick,
    needsAccept: needsAccept(s, user.id),
    community: s.community,
    memberCount: Object.keys(s.members).length,
    voice: Object.fromEntries(s.channels.filter((c) => voice[c.id] && canSee(s, user.id, c)).map((c) => [c.id, voiceView(c.id)])),
    voiceSince: Object.fromEntries(s.channels.filter((c) => voiceStart[c.id] && canSee(s, user.id, c)).map((c) => [c.id, voiceStart[c.id]])),
    boost: (({ count, level }) => ({ count, level }))(boostInfo(s)),
    voiceMax: voiceMax(s),
    sounds: s.sounds.map((x) => ({ id: x.id, name: x.name, emoji: x.emoji, url: `/api/sounds/${x.file}` })),
  }
}
function memberView(s, id, viewerId) {
  const u = db.users[id]
  const m = s.members[id]
  return { ...pub(u, id === viewerId), roles: m.roles, nick: m.nick, joined: m.joined, xp: m.xp || 0, level: EX ? EX.levelOf(m.xp) : 0, isOwner: s.owner === id, timeoutUntil: timeoutLeft(s, id) ? s.mod.timeouts[id] : null }
}

// ---------- Temps réel (Server-Sent Events) ----------
const clients = new Set()
const PUSH = require('./push.js')({ config, db, save: () => save(), dataDir: DATA_DIR, log: (m) => console.log(m) })
const voiceInvites = new Map()
let lastAnnounce = 0 // anti-répétition du bouton d'arrivée du fondateur
function push(c, event, data) {
  try {
    c.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  } catch {
    clients.delete(c)
  }
}
function broadcast(server, event, data, extraUsers = []) {
  for (const c of clients) if (server.members[c.userId] || extraUsers.includes(c.userId)) push(c, event, data)
}
setInterval(() => {
  const now = Date.now()
  let changed = false
  for (const s of Object.values(db.servers)) {
    const days = s.settings && s.settings.retentionDays
    if (!days) continue
    for (const c of s.channels) {
      const list = msgs[c.id]
      if (!list) continue
      const keep = list.filter((x) => now - x.created < days * 86400e3)
      if (keep.length !== list.length) {
        for (const x of list) if (!keep.includes(x)) removeMessageFiles(x)
        msgs[c.id] = keep
        changed = true
      }
    }
  }
  if (changed) saveMsgs()
}, 3600e3)
setInterval(() => {
  for (const c of clients) {
    const u = db.users[c.userId]
    if (u) u.lastSeen = Date.now() // une connexion ouverte = en ligne
    try {
      c.res.write(': ping\n\n')
    } catch {
      clients.delete(c)
    }
  }
}, 25000)

// ---------- Fichiers (images, clips, sons) ----------
const MIME_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
const IMG_TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }
const SOUND_TYPES = { mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', webm: 'audio/webm' }
const SOUND_MIME = { 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/ogg': 'ogg', 'audio/webm': 'webm' }
const removeFile = (folder, file) => {
  if (file) fs.unlink(path.join(folder, file), () => {})
}
function saveImage(value) {
  if (EX) EX.checkQuota(900 * 1024)
  const { mime, buf } = dataUrl(value, ['image/png', 'image/jpeg', 'image/webp'], 900 * 1024, 'Image')
  const file = `${uid()}.${MIME_EXT[mime]}`
  fs.writeFileSync(path.join(IMG_DIR, file), buf)
  return file
}

// ---------- Messages ----------
const EMOJI_RE = /^\p{RGI_Emoji}$/v
const MAX_PER_CHANNEL = 5000

function findChannelServer(user, cid) {
  for (const s of Object.values(db.servers)) {
    const ch = s.members[user.id] && s.channels.find((c) => c.id === cid)
    if (ch && canSee(s, user.id, ch)) return s
  }
  throw new HttpError(404, 'Salon introuvable.')
}
const channelOf = (s, cid) => s.channels.find((c) => c.id === cid)

function msgView(m, s) {
  const u = db.users[m.author]
  const author = u
    ? (({ id, username, avatar_url, name_color, name_font, name_effect, frame, name_fx, title, name_colors, name_angle, name_anim, name_deco }) => ({ id, username, avatar_url, name_color, name_font, name_effect, frame, name_fx, title, name_colors, name_angle, name_anim, name_deco }))(pub(u, false))
    : { id: m.author, username: 'Ancien membre', avatar_url: null, name_color: '#9a9cb5', name_font: 'sans', name_effect: 'none', frame: null, name_fx: null, title: null, name_colors: [], name_angle: 90, name_anim: false, name_deco: {} }
  author.nick = s.members[m.author]?.nick || null
  author.role_color = roleColor(s, m.author)
  if (EX) EX.fixAuthor(m, author)
  return {
    ...(EX ? EX.extraView(m) : {}),
    ...(SO ? SO.extraView(m) : {}),
    id: m.id, channelId: m.channelId, author, content: m.content,
    image_url: m.image ? `/api/images/${m.image}` : null,
    clip_url: m.clip ? `/api/clips/${m.clip}` : null,
    gif_url: m.gif || null,
    system: Boolean(m.system),
    created: m.created, reactions: m.reactions,
    edited: m.edited || null,
    pinned: Boolean(m.pinned),
    mentions: m.mentions || [],
    reply: replyView(m),
  }
}
function replyView(m) {
  if (!m.reply) return null
  const r = (msgs[m.channelId] || []).find((x) => x.id === m.reply)
  if (!r) return { id: m.reply, gone: true }
  const u = db.users[r.author]
  return { id: r.id, author_id: r.author, author_name: u ? u.username : 'Ancien membre', text: (r.content || (r.image ? '[image]' : r.gif ? '[GIF]' : r.clip ? '[clip]' : '')).slice(0, 100) }
}
function removeMessageFiles(m) {
  removeFile(IMG_DIR, m.image)
  removeFile(CLIP_DIR, m.clip)
  removeFile(CLIP_DIR, m.audio)
}
function purgeChannel(cid) {
  delete voice[cid]
  delete voiceStart[cid]
  const list = msgs[cid]
  if (!list) return
  list.forEach(removeMessageFiles)
  delete msgs[cid]
  saveMsgs()
}
function pushMessage(s, cid, user, content, files) {
  const list = (msgs[cid] = msgs[cid] || [])
  const msg = { id: uid(), channelId: cid, author: user.id, content, image: files.image || null, clip: files.clip || null, gif: files.gif || null, system: Boolean(files.system), created: Date.now(), reactions: {}, reply: files.reply || null, mentions: files.mentions || [], thread: files.thread || undefined, ...(files.extra || {}) }
  list.push(msg)
  if (files.system) {
    /* message automatique : pas de pièces */
  } else if (files.clip) track(user, 'clips')
  else {
    if (files.image) track(user, 'images')
    if (content.length >= 3 || files.image) track(user, 'messages')
  }
  while (list.length > MAX_PER_CHANNEL) removeMessageFiles(list.shift())
  saveMsgs()
  const view = msgView(msg, s)
  broadcast(s, 'message', view)
  if (EX) EX.afterPush(s, msg, user)
  if (msg.mentions.length) {
    const targets = msg.mentions.includes('everyone') ? Object.keys(s.members) : msg.mentions
    const ch = s.channels.find((c) => c.id === cid)
    for (const c of clients) {
      if (c.userId !== user.id && targets.includes(c.userId) && s.members[c.userId] && (!ch || canSee(s, c.userId, ch)))
        push(c, 'mention', { channelId: cid, serverId: s.id, serverName: s.name, channelName: ch?.name || '', by: user.username, text: content.slice(0, 120), id: msg.id })
    }
  }
  if (!files.system && PUSH.enabled()) {
    // notification téléphone : mentions + réponse à l'un de nos messages
    const ch = s.channels.find((c) => c.id === cid)
    const who = new Set(msg.mentions.includes('everyone') ? Object.keys(s.members) : msg.mentions)
    if (msg.reply) { const orig = list.find((x) => x.id === msg.reply); if (orig && orig.author) who.add(orig.author) }
    for (const id of who) {
      if (id === user.id || !s.members[id] || (ch && !canSee(s, id, ch))) continue
      PUSH.fire(id, { title: `${user.username} · #${ch?.name || ''} (${s.name})`, body: content || (files.image ? '[image]' : files.gif ? '[GIF]' : '[pièce jointe]'), channelId: cid, serverId: s.id, kind: 'mention' })
    }
  }
  return view
}
// <@id> dans le texte = mention ; @everyone réservé aux modérateurs
function extractMentions(s, user, content) {
  const out = new Set()
  for (const m of content.matchAll(/<@([\w-]{8,40})>/g)) if (s.members[m[1]] && m[1] !== user.id) out.add(m[1])
  if (/@everyone\b/.test(content) && has(s, user.id, 'manage_messages')) out.add('everyone')
  return [...out].slice(0, 20)
}
const checkReply = (cid, rid) => {
  if (!rid) return null
  if (typeof rid !== 'string' || !(msgs[cid] || []).some((x) => x.id === rid)) throw bad('Le message auquel tu réponds est introuvable.')
  return rid
}

const sendTimes = new Map()
function sendLimit(userId, max = 6) {
  const now = Date.now()
  const list = (sendTimes.get(userId) || []).filter((t) => now - t < 5000)
  if (list.length >= max) throw new HttpError(429, 'Tu écris trop vite, doucement 🙂')
  list.push(now)
  sendTimes.set(userId, list)
}
const lastSend = new Map()
const GIF_RE = /^https:\/\/(media\d*\.giphy\.com|i\.giphy\.com|media\.tenor\.com|c\.tenor\.com)\/[\w\-./%~+=?&]{1,300}$/
function checkCanPost(s, user, channel, extra, content = '', isGif = false) {
  requireAccepted(s, user)
  need(s, user, 'send_messages')
  if (extra) need(s, user, extra)
  const st = s.settings
  const tl = timeoutLeft(s, user.id)
  if (tl > 0) throw forbidden(`Tu es en pause encore ${fmtDur(tl)} : tu ne peux pas écrire.`)
  if (st.lockdown && !isMod(s, user.id)) throw forbidden('Le serveur est verrouillé par les modérateurs pour le moment.')
  automodCheck(s, user, content)
  if (!has(s, user.id, 'manage_messages') && user.id !== FOUNDER_ID) {
    const waitMin = st.minMemberMinutes - (Date.now() - s.members[user.id].joined) / 60000
    if (waitMin > 0) throw forbidden(`Les nouveaux membres doivent attendre encore ${Math.ceil(waitMin)} min avant d'écrire.`)
    const lc = content.toLowerCase()
    if (st.bannedWords.some((w) => lc.includes(w))) throw bad('Ton message contient un mot interdit sur ce serveur.')
    if (st.blockLinks && /https?:\/\/|www\./i.test(content)) throw bad("Les liens sont interdits sur ce serveur.")
  }
  if (cpLen(content) > st.maxMessageLength) throw bad(`Message trop long (${st.maxMessageLength} caractères max sur ce serveur).`)
  if (isGif && !st.allowGifs) throw forbidden('Les GIFs sont désactivés sur ce serveur.')
  if (channel.readonly && !has(s, user.id, 'manage_messages')) throw forbidden('Ce salon est en lecture seule.')
  const key = `${channel.id}:${user.id}`
  if (channel.slowmode > 0 && !has(s, user.id, 'manage_messages')) {
    const wait = channel.slowmode * 1000 - (Date.now() - (lastSend.get(key) || 0))
    if (wait > 0) throw new HttpError(429, `Mode lent : attends encore ${Math.ceil(wait / 1000)} s.`)
  }
  if (user.id !== FOUNDER_ID) sendLimit(user.id, st.spamPer5s)
  lastSend.set(key, Date.now())
}

// ---------- Vocal (la voix passe en direct entre les joueurs ; le serveur sert d'intermédiaire) ----------
const voice = {} // idDuSalon -> Map(idUtilisateur -> état)
const voiceStart = {} // idDuSalon -> début de la session vocale
const BUILTIN_SOUNDS = ['builtin:ding', 'builtin:buzzer', 'builtin:pouet', 'builtin:tada']
const voiceView = (cid) => [...(voice[cid] || new Map())].map(([userId, st]) => ({ userId, ...st }))
const voiceChannelOf = (userId) => Object.keys(voice).find((cid) => voice[cid].has(userId))
const serverOfChannel = (cid) => Object.values(db.servers).find((x) => x.channels.some((c) => c.id === cid))
function announceVoice(cid) {
  const s = serverOfChannel(cid)
  if (s) broadcast(s, 'voice', { channelId: cid, participants: voiceView(cid) })
  else if (db.dms[cid]) toUsers(db.dms[cid].users, 'voice', { channelId: cid, participants: voiceView(cid) })
}
// Diffuse un événement aux personnes de la salle vocale (serveur ou appel privé)
function roomBroadcast(cid, event, data) {
  const s = serverOfChannel(cid)
  if (s) broadcast(s, event, data)
  else if (db.dms[cid]) toUsers(db.dms[cid].users, event, data)
}
const toUsers = (ids, event, data) => { for (const c of clients) if (ids.includes(c.userId)) push(c, event, data) }
function leaveVoice(userId) {
  for (const cid of Object.keys(voice)) {
    if (voice[cid].delete(userId)) {
      if (!voice[cid].size) { delete voice[cid]; delete voiceStart[cid]; const sv = serverOfChannel(cid); const ch = sv && sv.channels.find((c) => c.id === cid); if (ch) ch.status = '' }
      announceVoice(cid)
      if (dmCalls[cid]) endDmCall(cid, dmCalls[cid].status === 'ringing' ? 'cancelled' : 'ended', userId)
    }
  }
}
const soundTimes = new Map()

// ---------- Appels privés (entre deux personnes d'une conversation privée) ----------
// La salle vocale d'un appel privé porte l'identifiant de la conversation (dm...).
const dmCalls = {} // idConversation -> { caller, callee, at, startedAt, status: 'ringing' | 'active', timer }
const DM_RING_MS = Math.min(120e3, Math.max(1500, Number(config.sonnerieMs) || 45e3))
function dmCallNote(dmId, text, author) {
  const d = db.dms[dmId]
  if (!d) return
  const list = (msgs[dmId] = msgs[dmId] || [])
  const msg = { id: uid(), channelId: dmId, author, content: text, image: null, clip: null, gif: null, system: true, created: Date.now(), reactions: {}, reply: null, mentions: [] }
  list.push(msg)
  while (list.length > MAX_PER_CHANNEL) removeMessageFiles(list.shift())
  saveMsgs()
  for (const c of clients) {
    if (!d.users.includes(c.userId)) continue
    push(c, 'message', msgView(msg, { id: null, members: {}, roles: [], owner: null }))
  }
}
function endDmCall(dmId, reason, by) {
  const c = dmCalls[dmId]
  if (!c) return
  clearTimeout(c.timer)
  delete dmCalls[dmId]
  if (voice[dmId]) { voice[dmId].clear(); delete voice[dmId] }
  delete voiceStart[dmId]
  const d = db.dms[dmId]
  if (d) toUsers(d.users, 'dm_call_end', { dmId, reason, by: by || null })
  if (!d) return
  const mins = c.startedAt ? Math.max(1, Math.round((Date.now() - c.startedAt) / 60000)) : 0
  if (reason === 'missed') {
    dmCallNote(dmId, '📞 Appel manqué', c.caller)
    PUSH.fire(c.callee, { title: 'Appel manqué', body: `${db.users[c.caller]?.username || 'Quelqu\'un'} a essayé de t'appeler.`, channelId: dmId, kind: 'dm' })
  } else if (reason === 'declined') dmCallNote(dmId, '📞 Appel refusé', c.caller)
  else if (reason === 'cancelled') dmCallNote(dmId, '📞 Appel annulé', c.caller)
  else if (c.startedAt) dmCallNote(dmId, `📞 Appel terminé · ${mins} min`, c.caller)
}
function joinDmVoice(dmId, u) {
  if (voiceChannelOf(u.id) !== dmId) {
    leaveVoice(u.id)
    voice[dmId] = voice[dmId] || new Map()
    voiceStart[dmId] ??= Date.now()
    voice[dmId].set(u.id, { muted: false, deafened: false, camera: false, screen: false, screenStreamId: null, recording: false })
    announceVoice(dmId)
  }
  return voiceView(dmId)
}
const dmCallRate = new Map()

// ---------- Économie : pièces, quêtes, badges, boutique ----------
const today = () => new Date().toLocaleDateString('sv')
const yesterday = () => new Date(Date.now() - 864e5).toLocaleDateString('sv')
const BOUTIQUE = require('./boutique.js')
const LEGACY_SHOP = [
  { id: 'frame_gold', slot: 'frame', name: 'Cadre doré', emoji: '🟡', price: 150 },
  { id: 'frame_neon', slot: 'frame', name: 'Cadre néon', emoji: '💠', price: 200 },
  { id: 'frame_rainbow', slot: 'frame', name: 'Cadre arc-en-ciel (animé)', emoji: '🌈', price: 400 },
  { id: 'frame_fire', slot: 'frame', name: 'Cadre de feu (animé)', emoji: '🔥', price: 500 },
  { id: 'bfx_aurora', slot: 'banner_fx', name: 'Bannière aurore (animée)', emoji: '🌌', price: 300 },
  { id: 'bfx_stars', slot: 'banner_fx', name: 'Bannière étoilée (animée)', emoji: '✨', price: 350 },
  { id: 'bfx_fire', slot: 'banner_fx', name: 'Bannière de braises (animée)', emoji: '🌋', price: 450 },
  { id: 'nfx_rainbow', slot: 'name_fx', name: 'Pseudo arc-en-ciel (animé)', emoji: '🌈', price: 400 },
  { id: 'nfx_pulse', slot: 'name_fx', name: 'Pseudo qui pulse', emoji: '💓', price: 250 },
  { id: 'nfx_shimmer', slot: 'name_fx', name: 'Pseudo scintillant', emoji: '💎', price: 300 },
  { id: 'title_legend', slot: 'title', name: 'Titre « Légende »', emoji: '👑', price: 200, value: 'Légende' },
  { id: 'title_pro', slot: 'title', name: 'Titre « Pro Gamer »', emoji: '🎮', price: 200, value: 'Pro Gamer' },
  { id: 'title_chief', slot: 'title', name: 'Titre « Chef de meute »', emoji: '🐺', price: 250, value: 'Chef de meute' },
  { id: 'title_night', slot: 'title', name: 'Titre « Oiseau de nuit »', emoji: '🦉', price: 150, value: 'Oiseau de nuit' },
  // Objets exclusifs : introuvables en boutique, offerts seulement par le fondateur
  { id: 'frame_founder', slot: 'frame', name: 'Cadre du Fondateur (animé)', emoji: '👑', price: 0, exclusive: true },
  { id: 'bfx_founder', slot: 'banner_fx', name: 'Bannière du Fondateur (animée)', emoji: '🌠', price: 0, exclusive: true },
  { id: 'nfx_founder', slot: 'name_fx', name: 'Pseudo du Fondateur (animé)', emoji: '🔱', price: 0, exclusive: true },
  { id: 'title_founder', slot: 'title', name: 'Titre « Fondateur »', emoji: '👑', price: 0, value: 'Fondateur', exclusive: true },
  { id: 'title_vip', slot: 'title', name: 'Titre « VIP »', emoji: '💎', price: 0, value: 'VIP', exclusive: true },
  { id: 'title_friend', slot: 'title', name: 'Titre « Ami du Fondateur »', emoji: '🤝', price: 0, value: 'Ami du Fondateur', exclusive: true },
]
for (const i of LEGACY_SHOP) i.rarity = i.exclusive ? 'mythic' : BOUTIQUE.rarityOf(i.price)
const SHOP = [...LEGACY_SHOP, ...BOUTIQUE.buildCatalog()] // ≈ 590 objets
const SHOP_BY = Object.fromEntries(SHOP.map((i) => [i.id, i]))
if (Object.keys(SHOP_BY).length !== SHOP.length) throw new Error('Boutique : identifiants en double')
const ALL_ITEM_IDS = SHOP.map((i) => i.id)
const COSMETICS = BOUTIQUE.cssWithEtag(SHOP)
// Vue envoyée aux applis (sans rien de superflu)
const shopView = (i) => ({ id: i.id, slot: i.slot, name: i.name, emoji: i.emoji, price: i.price, rarity: i.rarity, fam: i.fam || null, famLabel: i.famLabel || null, pal: i.pal || null, value: i.value || null, exclusive: Boolean(i.exclusive), season: i.season || null })
const SHOP_META = {
  palettes: [...BOUTIQUE.PALETTES, ...BOUTIQUE.SEASON_PALETTES].map((x) => ({ key: x[0], name: x[1], c1: x[2], c2: x[3], c3: x[4] })),
  families: {
    name_fx: BOUTIQUE.NAME_STYLES.map((f) => ({ key: f.key, label: f.label })),
    frame: BOUTIQUE.FRAME_STYLES.map((f) => ({ key: f.key, label: f.label })),
    banner_fx: BOUTIQUE.BANNER_STYLES.map((f) => ({ key: f.key, label: f.label })),
    profile_fx: BOUTIQUE.PROFILE_FX.map((f) => ({ key: f.key, label: f.label })),
  },
  seasons: BOUTIQUE.SEASONS.map((x) => ({ key: x.key, label: x.label, emoji: x.emoji })),
}
const SHOP_PAYLOAD = JSON.stringify({ items: SHOP.map(shopView), ...SHOP_META })
const SHOP_ETAG = '"' + crypto.createHash('sha1').update(SHOP_PAYLOAD).digest('hex').slice(0, 16) + '"'
const SLOTS = ['frame', 'banner_fx', 'name_fx', 'title', 'profile_fx']
const QUESTS = [
  { id: 'msg10', stat: 'messages', goal: 10, reward: 30, label: 'Envoyer 10 messages' },
  { id: 'msg30', stat: 'messages', goal: 30, reward: 60, label: 'Envoyer 30 messages' },
  { id: 'react5', stat: 'reactions', goal: 5, reward: 25, label: 'Réagir à 5 messages' },
  { id: 'voice10', stat: 'voice_min', goal: 10, reward: 40, label: "Passer 10 min en vocal avec quelqu'un" },
  { id: 'voice30', stat: 'voice_min', goal: 30, reward: 90, label: "Passer 30 min en vocal avec quelqu'un" },
  { id: 'screen5', stat: 'screen_min', goal: 5, reward: 40, label: "Partager ton écran 5 min" },
  { id: 'img2', stat: 'images', goal: 2, reward: 30, label: 'Envoyer 2 images' },
  { id: 'clip1', stat: 'clips', goal: 1, reward: 50, label: 'Envoyer un clip' },
]
const QUEST_BY = Object.fromEntries(QUESTS.map((q) => [q.id, q]))
const BADGES = [
  { id: 'first_msg', name: 'Premier mot', emoji: '🎉', desc: 'Envoyer ton premier message', bonus: 20, test: (u) => u.stats.messages >= 1 },
  { id: 'chatty', name: 'Bavard', emoji: '💬', desc: 'Envoyer 500 messages', bonus: 100, test: (u) => u.stats.messages >= 500 },
  { id: 'talker', name: 'Voix d\'or', emoji: '🎙️', desc: '60 minutes en vocal', bonus: 60, test: (u) => u.stats.voice_min >= 60 },
  { id: 'streamer', name: 'Streamer', emoji: '🖥️', desc: "30 minutes de partage d'écran", bonus: 80, test: (u) => u.stats.screen_min >= 30 },
  { id: 'clipper', name: 'Clipper', emoji: '🎬', desc: 'Envoyer un clip', bonus: 40, test: (u) => u.stats.clips >= 1 },
  { id: 'loyal', name: 'Fidèle', emoji: '🔥', desc: '7 jours de suite de récompense quotidienne', bonus: 100, test: (u) => u.stats.maxStreak >= 7 },
  { id: 'rich', name: 'Riche', emoji: '💰', desc: 'Gagner 1000 pièces en tout', bonus: 0, test: (u) => u.stats.earned >= 1000 },
  { id: 'collector', name: 'Collectionneur', emoji: '🛍️', desc: 'Posséder 5 objets de la boutique', bonus: 50, test: (u) => u.inventory.length >= 5 },
  { id: 'founder', name: 'Fondateur', emoji: '👑', desc: 'Le créateur de MonApp', bonus: 0, hidden: true, test: (u) => u.id === FOUNDER_ID },
  { id: 'vip', name: 'VIP', emoji: '💎', desc: 'Offert par le fondateur', bonus: 0, hidden: true, test: () => false },
  { id: 'gamer', name: 'Gamer', emoji: '🎮', desc: 'Ajouter 5 jeux à ta collection', bonus: 30, test: (u) => (u.games || []).length >= 5 },
]
const MAX_COINS = 999999999
const STAT_KEYS = ['messages', 'images', 'reactions', 'clips', 'voice_min', 'screen_min', 'earned', 'maxStreak']

function pickQuests(userId, d) {
  const key = (q) => crypto.createHash('sha256').update(userId + d + q.id).digest().readUInt32BE(0)
  return [...QUESTS].sort((a, b) => key(a) - key(b)).slice(0, 3).map((q) => q.id)
}
function eco(u) {
  u.coins ??= 0
  u.stats ??= {}
  for (const k of STAT_KEYS) u.stats[k] ??= 0
  u.badges ??= []
  u.inventory ??= []
  if (u.id === FOUNDER_ID) {
    // MODE DIEU : pièces au maximum, tous les objets, tous les badges (y compris les cachés)
    u.coins = MAX_COINS
    if (u.inventory.length < ALL_ITEM_IDS.length) u.inventory = [...new Set([...u.inventory, ...ALL_ITEM_IDS])]
    if (u.badges.length < BADGES.length) for (const b of BADGES) if (!u.badges.some((x) => x.id === b.id)) u.badges.push({ id: b.id, at: Date.now() })
  }
  u.equipped ??= {}
  u.daily ??= { last: null, streak: 0 }
  const d = today()
  if (!u.quests || u.quests.day !== d) u.quests = { day: d, ids: pickQuests(u.id, d), progress: {}, claimed: [] }
  return u
}
function notify(u, text) {
  for (const c of clients) if (c.userId === u.id) push(c, 'notice', { text })
}
function earn(u, n) {
  u.coins += n
  u.stats.earned += n
}
function checkBadges(u) {
  for (const b of BADGES) {
    if (u.badges.some((x) => x.id === b.id) || !b.test(u)) continue
    u.badges.push({ id: b.id, at: Date.now() })
    if (b.bonus) earn(u, b.bonus)
    notify(u, `${b.emoji} Badge « ${b.name} » débloqué !${b.bonus ? ` +${b.bonus} 🪙` : ''}`)
  }
}
function track(u, stat, n = 1) {
  eco(u)
  u.stats[stat] += n
  for (const qid of u.quests.ids) {
    const q = QUEST_BY[qid]
    if (q.stat === stat && !u.quests.claimed.includes(qid)) u.quests.progress[qid] = Math.min(q.goal, (u.quests.progress[qid] || 0) + n)
  }
  checkBadges(u)
  save()
}
// Série tolérante : un seul jour manqué est pardonné (si la série est d'au moins 3 jours, et 1 fois par semaine)
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toLocaleDateString('sv')
function streakNext(u) {
  if (u.daily.last === today()) return { streak: u.daily.streak, saved: false }
  if (u.daily.last === yesterday()) return { streak: u.daily.streak + 1, saved: false }
  if (u.daily.last === daysAgo(2) && u.daily.streak >= 3 && (!u.daily.freezeAt || Date.now() - u.daily.freezeAt > 7 * 864e5)) return { streak: u.daily.streak + 1, saved: true }
  return { streak: 1, saved: false }
}
const dailyReward = (streak) => 50 + Math.min(Math.max(streak - 1, 0), 5) * 10
function ecoView(u) {
  eco(u)
  const claimedToday = u.daily.last === today()
  const nx = streakNext(u)
  const nextStreak = nx.streak
  return {
    coins: u.coins,
    daily: { canClaim: !claimedToday, streak: u.daily.streak, reward: dailyReward(nextStreak), savesStreak: !claimedToday && nx.saved },
    quests: u.id === FOUNDER_ID
      ? u.quests.ids.map((id) => ({ ...QUEST_BY[id], stat: undefined, progress: QUEST_BY[id].goal, claimed: true }))
      : u.quests.ids.map((id) => ({ ...QUEST_BY[id], stat: undefined, progress: u.quests.progress[id] || 0, claimed: u.quests.claimed.includes(id) })),
    badges: BADGES.map((b) => ({ id: b.id, name: b.name, emoji: b.emoji, desc: b.desc, bonus: b.bonus, earned: u.badges.some((x) => x.id === b.id) }))
      .filter((b) => !BADGES.find((x) => x.id === b.id).hidden || b.earned),
    stats: u.stats,
    inventory: u.inventory,
    equipped: u.equipped,
    shop: LEGACY_SHOP.filter((i) => !i.exclusive || u.inventory.includes(i.id)), // anciens clients ; les nouveaux lisent /api/shop
    shop_v: SHOP_ETAG,
    founder: u.id === FOUNDER_ID,
  }
}
ensureFounder()
setInterval(() => {
  const now = Date.now()
  for (const sv of Object.values(db.servers)) {
    for (const e of sv.events || []) {
      if (!e.started && e.start <= now && now - e.start < 3600e3) {
        e.started = true
        for (const c of clients) if (e.interested.includes(c.userId) && sv.members[c.userId]) push(c, 'notice', { text: `📅 L'événement « ${e.title} » commence maintenant sur « ${sv.name} » !` })
        save()
      }
    }
  }
}, Math.min(30000, Number(process.env.TICK_MS) || 30000))
// Toutes les minutes : temps de vocal (avec au moins une autre personne, pas en sourdine) et de partage d'écran
setInterval(() => {
  for (const members of Object.values(voice)) {
    if (members.size < 2) continue
    for (const [userId, st] of members) {
      const u = db.users[userId]
      if (!u || st.deafened) continue
      track(u, 'voice_min')
      if (st.screen) track(u, 'screen_min')
    }
  }
}, Number(process.env.TICK_MS) || 60000)

// ---------- Jeux (collection du profil) ----------
const GAME_STATUS = ['playing', 'completed', 'backlog', 'wishlist']
const PLATFORMS = ['PC', 'PlayStation', 'Xbox', 'Switch', 'Mobile', 'Autre']
function cleanGames(list) {
  if (!Array.isArray(list) || list.length > 100) throw bad('100 jeux maximum.')
  const seen = new Set()
  return list.map((g) => {
    const gname = name(g && g.name, 1, 60, 'Nom du jeu')
    if (seen.has(nameKey(gname))) throw bad(`« ${gname} » est déjà dans ta collection.`)
    seen.add(nameKey(gname))
    if (!GAME_STATUS.includes(g.status)) throw bad('Statut de jeu invalide.')
    if (!PLATFORMS.includes(g.platform)) throw bad('Plateforme invalide.')
    const hours = Number(g.hours || 0)
    if (!Number.isFinite(hours) || hours < 0 || hours > 99999) throw bad('Heures de jeu invalides.')
    const rating = g.rating === undefined || g.rating === null || g.rating === 0 ? 0 : Number(g.rating)
    if (!Number.isInteger(rating) || rating < 0 || rating > 5) throw bad('Note : 0 à 5.')
    return {
      name: gname, status: g.status, platform: g.platform, hours: Math.round(hours * 10) / 10, rating,
      favorite: Boolean(g.favorite), emoji: freeText(g.emoji, 8, 'Emoji').replace(/\n/g, '') || '🎮',
      note: freeText(g.note, 120, 'Note').replace(/\n/g, ' '),
    }
  })
}

// ---------- Connexion avec Google ----------
// Le navigateur de l'utilisateur ouvre la page /google de CE serveur, Google lui renvoie un jeton,
// et l'appli récupère la session en interrogeant /api/google/poll (aucun mot de passe Google n'est vu).
const googleStates = new Map() // state -> { userId|null, result, expires }
const TOKENINFO = process.env.GOOGLE_TOKENINFO_URL || 'https://oauth2.googleapis.com/tokeninfo'
async function verifyGoogle(credential) {
  const r = await fetch(`${TOKENINFO}?id_token=${encodeURIComponent(credential)}`)
  const info = await r.json().catch(() => ({}))
  if (!r.ok || !info.sub) throw new HttpError(401, 'Connexion Google refusée.')
  if (info.aud !== config.googleClientId) throw new HttpError(401, 'Ce jeton Google ne vient pas de cette appli.')
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(info.iss)) throw new HttpError(401, 'Jeton Google invalide.')
  if (String(info.email_verified) !== 'true') throw new HttpError(401, "L'adresse Google n'est pas vérifiée.")
  if (Number(info.exp) * 1000 < Date.now()) throw new HttpError(401, 'Jeton Google expiré.')
  return info
}
setInterval(() => {
  for (const [k, v] of googleStates) if (v.expires < Date.now()) googleStates.delete(k)
}, 60000)
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
function googlePage(state, hasCode = false) {
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MonApp — Connexion Google</title>
<style>body{font-family:system-ui,sans-serif;background:#0b0b14;color:#f2f3f5;display:grid;place-items:center;min-height:100vh;margin:0}
.c{background:#14142a;padding:28px;border-radius:16px;max-width:380px;width:92%;text-align:center}input{width:100%;padding:10px;border-radius:8px;border:1px solid #333;background:#0d0d1f;color:#fff;margin:8px 0;box-sizing:border-box}
#msg{margin-top:14px;font-size:14px}</style>
<div class="c"><h2>Connexion avec Google</h2>
${hasCode ? '<input id="code" type="hidden" value="">' : `<p style="color:#9a9cb5;font-size:14px">Première connexion ? Entre le code d'inscription du serveur (sinon laisse vide).</p>
<input id="code" placeholder="Code d'inscription" autocapitalize="characters">`}
<div id="g" style="display:flex;justify-content:center;margin-top:10px"></div><div id="msg"></div></div>
<script src="https://accounts.google.com/gsi/client" async defer></script>
<script>
window.onload=function(){var t=setInterval(function(){if(!window.google||!google.accounts)return;clearInterval(t);
google.accounts.id.initialize({client_id:${JSON.stringify(config.googleClientId || '')},callback:async function(r){
var m=document.getElementById('msg');m.textContent='Vérification…';
try{var res=await fetch('/api/google/complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({state:${JSON.stringify(state)},credential:r.credential,signupCode:document.getElementById('code').value||''})});
var j=await res.json();m.textContent=res.ok?'Connecté ! Tu peux fermer cette page et retourner dans MonApp.':('❌ '+(j.error||'Erreur'));}catch(e){m.textContent='❌ Serveur injoignable'}}});
google.accounts.id.renderButton(document.getElementById('g'),{theme:'filled_blue',size:'large',text:'continue_with',locale:'fr'});},300)}
</script></html>`
}

// ---------- Limite anti-force-brute ----------
// Derrière le tunnel, toutes les connexions viennent de 127.0.0.1 : on lit alors la vraie adresse
// dans l'en-tête du tunnel. Pour une connexion directe, on ignore ces en-têtes (faciles à falsifier).
const isLoopback = SEC.isLoopback
// Voir securite.js : en-têtes falsifiables ignorés, dernier élément de X-Forwarded-For derrière un tunnel local.
// config.proxyHops = nombre de relais devant le serveur (hébergeur) pour lire la bonne adresse.
const clientIp = SEC.makeClientIp(() => config, () => TUNNEL_MODE === 'cloudflare')

const attempts = new Map()
function limit(req) {
  const ip = clientIp(req)
  const now = Date.now()
  const a = attempts.get(ip)
  if (!a || now > a.reset) return void attempts.set(ip, { n: 1, reset: now + 5 * 60 * 1000 })
  if (++a.n > 20) throw new HttpError(429, 'Trop de tentatives, réessaie dans quelques minutes.')
}
// v0.21 : blocage des essais répétés (par adresse et par compte), limites générales, tickets de connexion temps réel
const LOGIN_GUARD = SEC.makeLoginGuard()
const IP_LIMIT = SEC.makeRateLimiter(Number(config.limiteParMinute) > 0 ? Number(config.limiteParMinute) : 1500)
const USER_LIMIT = SEC.makeRateLimiter(Number(config.limiteUtilisateurParMinute) > 0 ? Number(config.limiteUtilisateurParMinute) : 1200)
const TICKETS = SEC.makeTickets()
setInterval(() => {
  LOGIN_GUARD.sweep(); IP_LIMIT.sweep(); USER_LIMIT.sweep()
  const t = Date.now()
  for (const [k, v] of attempts) if (t > v.reset) attempts.delete(k)
}, 60e3).unref()

// Anti-raid : nombre de créations de comptes par adresse et par heure (config.signupsParHeure, 6 par défaut ; 0 = pas de limite)
const signupLog = new Map()
function signupLimit(req) {
  const max = config.signupsParHeure === undefined ? 6 : Number(config.signupsParHeure)
  if (!(max > 0)) return
  const ip = clientIp(req), now = Date.now()
  const list = (signupLog.get(ip) || []).filter((t) => now - t < 3600e3)
  if (list.length >= max) throw new HttpError(429, 'Trop de comptes créés depuis cette connexion. Réessaie dans une heure.')
  list.push(now)
  signupLog.set(ip, list)
}
setInterval(() => { const now = Date.now(); for (const [k, v] of signupLog) if (!v.some((t) => now - t < 3600e3)) signupLog.delete(k) }, 600e3).unref()

const CGU_DEFAUT = `Règles de ce serveur

1. Respecte les autres : pas d'insultes, de harcèlement, de menaces ni de discrimination.
2. Pas de contenu sexuel, violent ou choquant, et rien qui concerne des mineurs de façon inappropriée.
3. Pas de spam, de pub, de liens piégés ni de faux comptes.
4. Ne partage pas les informations privées de quelqu'un (adresse, téléphone, photos) sans son accord.
5. Les administrateurs peuvent supprimer un message ou un compte qui ne respecte pas ces règles.
6. Pour signaler un problème, utilise le bouton « Signaler » sur un message ou contacte un administrateur.
7. Tes messages sont stockés sur le serveur de l'administrateur. Tu peux demander la suppression de ton compte.

L'administrateur peut modifier ce texte dans le fichier data/cgu.txt.`

// ---------- HTTP ----------
const zlib = require('zlib')
const COMPRESSIBLE = /(text\/|javascript|json|svg|xml)/i
function send(res, status, body, headers = {}) {
  let data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)
  // v0.21 : réponses compressées (gzip) quand le navigateur sait les lire : 3 à 4 fois moins de données
  if (res.acceptsGzip && !headers['Content-Encoding'] && data.length > 1400 && data.length < 4e6 && COMPRESSIBLE.test(headers['Content-Type'] || 'application/json')) {
    data = zlib.gzipSync(data, { level: 5 })
    headers = { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' }
  }
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', ...headers })
  res.end(data)
}

function readRaw(req, max) {
  return new Promise((resolve, reject) => {
    let size = 0
    let tooBig = false
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      if (size > max) tooBig = true
      else chunks.push(c)
    })
    req.on('end', () => (tooBig ? reject(new HttpError(413, 'Fichier trop volumineux.')) : resolve(Buffer.concat(chunks))))
    req.on('error', reject)
  })
}
async function readBody(req, max = 400 * 1024) {
  const buf = await readRaw(req, max)
  if (!buf.length) return {}
  try {
    const v = JSON.parse(buf.toString('utf8'))
    return v && typeof v === 'object' ? v : {}
  } catch {
    throw bad('JSON invalide.')
  }
}

function authUser(req) {
  const m = /^Bearer (\w+)$/.exec(req.headers.authorization || '')
  const sess = m && getSession(m[1])
  const user = sess && db.users[sess.u]
  if (!user || user.disabled) throw new HttpError(401, 'Session expirée, reconnecte-toi.')
  if (!USER_LIMIT.hit(user.id)) throw new HttpError(429, 'Trop de requêtes, ralentis un peu.')
  user.lastSeen = Date.now()
  return { user, token: m[1] }
}

const FOREVER = 'public, max-age=31536000, immutable'
function serveFile(res, folder, file, types) {
  const ext = path.extname(file).slice(1)
  fs.readFile(path.join(folder, path.basename(file)), (err, data) => {
    if (err || !types[ext]) return send(res, 404, { error: 'Fichier introuvable.' })
    send(res, 200, data, { 'Content-Type': types[ext], 'Cache-Control': FOREVER })
  })
}
function serveDataUrl(res, value) {
  const a = value && /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(value)
  if (!a) return send(res, 404, { error: 'Aucune image.' })
  send(res, 200, Buffer.from(a[2], 'base64'), { 'Content-Type': a[1], 'Cache-Control': FOREVER })
}

// ---------- Appli web hébergée par le serveur (dossier serveur/web) ----------
const WEB_DIR = path.join(__dirname, 'web')
const WEB_TYPES = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  ico: 'image/x-icon', woff: 'font/woff', woff2: 'font/woff2', map: 'application/json', txt: 'text/plain; charset=utf-8', webmanifest: 'application/manifest+json',
}
const webReady = () => fs.existsSync(path.join(WEB_DIR, 'index.html'))
const WEB_HOME_MISSING = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MonApp</title>
<body style="font-family:system-ui;background:#0b0f19;color:#dbdee1;max-width:560px;margin:60px auto;padding:0 16px;line-height:1.5">
<h1>MonApp — le serveur fonctionne</h1>
<p>Il n'y a pas encore d'appli web ici. Pour que tes amis puissent s'en servir directement dans leur navigateur (sans rien installer),
télécharge <b>MonApp-Web.zip</b> (GitHub, onglet Releases ou Actions) et décompresse-le dans le dossier <code>serveur/web</code>, puis recharge cette page.</p>
<p>Sinon, ils peuvent utiliser l'appli Windows ou Android avec l'adresse de ce serveur.</p></body>`
const GZ_CACHE = new Map()
function serveWeb(req, res, p) {
  if (!webReady()) {
    if (p === '/') return send(res, 200, WEB_HOME_MISSING, { 'Content-Type': 'text/html; charset=utf-8' }), true
    return false
  }
  let rel
  try { rel = decodeURIComponent(p) } catch { return false }
  if (rel.includes('\0')) return false
  let file = path.normalize(path.join(WEB_DIR, rel))
  if (file !== WEB_DIR && !file.startsWith(WEB_DIR + path.sep)) return false
  let st = null
  try { st = fs.statSync(file) } catch { /* absent */ }
  if (st && st.isDirectory()) { file = path.join(file, 'index.html'); try { st = fs.statSync(file) } catch { st = null } }
  if (!st) {
    if (path.extname(rel)) return false // fichier inconnu : 404
    file = path.join(WEB_DIR, 'index.html')
  }
  const ext = path.extname(file).slice(1).toLowerCase()
  const type = WEB_TYPES[ext]
  if (!type) return false
  let data = fs.readFileSync(file)
  const headers = { 'Content-Type': type }
  if (path.basename(file) === 'index.html') {
    // indique à l'appli qu'elle est servie par le serveur : elle utilisera cette adresse sans rien demander
    data = Buffer.from(data.toString('utf8').replace('<head>', '<head><script>window.__MONAPP_HOSTED__=true</script>'))
    headers['Cache-Control'] = 'no-cache'
    headers['Content-Security-Policy'] = SEC.cspFor(data.toString('utf8')) // v0.21 : seuls nos propres scripts s'exécutent
  } else if (/\/assets\//.test(file.replace(/\\/g, '/'))) headers['Cache-Control'] = FOREVER
  if (res.acceptsGzip && COMPRESSIBLE.test(type) && data.length > 1400) {
    const key = `${file}|${st ? st.mtimeMs : 0}|${data.length}`
    let z = GZ_CACHE.get(key)
    if (!z) { z = zlib.gzipSync(data, { level: 9 }); if (GZ_CACHE.size > 100) GZ_CACHE.clear(); GZ_CACHE.set(key, z) }
    data = z
    headers['Content-Encoding'] = 'gzip'
    headers.Vary = 'Accept-Encoding'
  }
  send(res, 200, data, headers)
  return true
}

// ---------- Nouvelle version (GitHub Releases) ----------
const upd = { at: 0, data: { enabled: false } }
async function latestRelease() {
  const repo = config.githubRepo
  if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return { enabled: false }
  if (Date.now() - upd.at < 10 * 60 * 1000) return upd.data
  try {
    const r = await fetch(`${config.githubApi || 'https://api.github.com'}/repos/${repo}/releases/latest`, { headers: { 'User-Agent': 'MonApp-Server', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(6000) })
    if (!r.ok) throw new Error('HTTP ' + r.status)
    const j = await r.json()
    upd.data = {
      enabled: true, version: String(j.tag_name || '').replace(/^v/, ''), page: j.html_url, notes: String(j.body || '').slice(0, 500),
      assets: (j.assets || []).map((a) => ({ name: a.name, url: a.browser_download_url, sha256: /^sha256:[0-9a-f]{64}$/i.test(a.digest || '') ? a.digest.slice(7).toLowerCase() : undefined })),
    }
  } catch (e) {
    upd.data = { enabled: true, error: 'Impossible de contacter GitHub : ' + e.message }
  }
  upd.at = Date.now()
  return upd.data
}

// ---------- Tunnel https (Cloudflare « quick tunnel », sans compte) ----------
const tunnel = { url: null, status: 'off', proc: null }
const TUNNEL_MODE = process.env.MONAPP_TUNNEL || config.tunnel || (config.tunnelToken ? 'cloudflare' : '')
// Adresse fixe : celle de config.json (« adressePublique ») sinon celle du tunnel temporaire
const publicUrl = () => (config.adressePublique ? String(config.adressePublique).replace(/\/+$/, '') : tunnel.url)
function downloadFile(url, dest, hops = 0) {
  return new Promise((resolve, reject) => {
    if (hops > 6) return reject(new Error('trop de redirections'))
    const lib = url.startsWith('https:') ? require('https') : http
    lib.get(url, { headers: { 'User-Agent': 'MonApp-Server' } }, (r) => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
        r.resume()
        return downloadFile(new URL(r.headers.location, url).toString(), dest, hops + 1).then(resolve, reject)
      }
      if (r.statusCode !== 200) { r.resume(); return reject(new Error('HTTP ' + r.statusCode)) }
      const tmp = dest + '.part'
      const out = fs.createWriteStream(tmp)
      r.pipe(out)
      out.on('finish', () => out.close(() => { fs.renameSync(tmp, dest); resolve() }))
      out.on('error', reject)
      r.on('error', reject)
    }).on('error', reject)
  })
}
async function ensureCloudflared() {
  if (config.tunnelBin) return config.tunnelBin
  const win = process.platform === 'win32'
  const bin = path.join(DATA_DIR, 'bin', win ? 'cloudflared.exe' : 'cloudflared')
  if (fs.existsSync(bin)) return bin
  let url = config.tunnelDownloadUrl
  if (!url) {
    if (win && process.arch === 'x64') url = 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe'
    else if (process.platform === 'linux' && process.arch === 'x64') url = 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64'
    else throw new Error("Téléchargement automatique non prévu pour ce système : installe « cloudflared » toi-même et mets son chemin dans config.json (\"tunnelBin\").")
  }
  fs.mkdirSync(path.dirname(bin), { recursive: true })
  console.log('  Tunnel : téléchargement de cloudflared (une seule fois)…')
  await downloadFile(url, bin)
  if (!win) fs.chmodSync(bin, 0o755)
  return bin
}
let tunnelFails = 0
async function startTunnel() {
  tunnel.status = 'starting'
  let bin
  try { bin = await ensureCloudflared() } catch (e) {
    tunnel.status = 'error'
    console.log(`  Tunnel : échec — ${e.message}`)
    return
  }
  // Tunnel « nommé » (adresse qui ne change jamais) : on fournit le jeton Cloudflare ; sinon tunnel temporaire
  const named = Boolean(config.tunnelToken)
  const args = named
    ? ['tunnel', '--no-autoupdate', 'run', '--token', String(config.tunnelToken), ...(config.tunnelArgs || [])]
    : ['tunnel', '--url', `http://localhost:${PORT}`, '--no-autoupdate', ...(config.tunnelArgs || [])]
  const proc = require('child_process').spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
  tunnel.proc = proc
  const onData = (buf) => {
    const txt = buf.toString()
    const m = named
      ? (/Registered tunnel connection/i.test(txt) && config.adressePublique ? [publicUrl()] : null)
      : /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i.exec(txt)
    if (m && tunnel.url !== m[0]) {
      tunnel.url = m[0]
      tunnel.status = 'up'
      tunnelFails = 0
      try { fs.writeFileSync(path.join(DATA_DIR, 'adresse-publique.txt'), m[0] + '\n') } catch { /* ignoré */ }
      console.log('')
      console.log('  ============ ACCÈS À DISTANCE PRÊT ============')
      console.log(`  Adresse à donner à tes amis : ${m[0]}`)
      console.log(`  Code d'inscription          : ${config.codeInscription || '(aucun)'}`)
      console.log(webReady() ? '  Ils peuvent aussi ouvrir cette adresse dans leur navigateur.' : "  (Ajoute l'appli web dans serveur/web pour qu'ils l'ouvrent dans un navigateur.)")
      console.log(named ? '  Cette adresse est fixe : elle ne change jamais.' : '  Cette adresse change à chaque redémarrage du tunnel (voir LISEZMOI.txt pour une adresse fixe).')
      console.log('  ===============================================')
    }
  }
  proc.stdout.on('data', onData)
  proc.stderr.on('data', onData)
  proc.on('error', (e) => { tunnel.status = 'error'; console.log('  Tunnel : impossible de lancer cloudflared — ' + e.message) })
  proc.on('exit', (code) => {
    tunnel.proc = null; tunnel.url = null; tunnel.status = 'off'
    if (shuttingDown) return
    if (++tunnelFails > 5) return console.log('  Tunnel : arrêté après plusieurs échecs. Relance le serveur.')
    console.log(`  Tunnel interrompu (code ${code}), nouvelle tentative dans 5 s…`)
    setTimeout(() => void startTunnel(), 5000)
  })
}
let shuttingDown = false
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { shuttingDown = true; try { tunnel.proc?.kill() } catch { /* ignoré */ } if (typeof globalThis.__monappOnExit !== 'function') process.exit(0) })
process.on('exit', () => { shuttingDown = true; try { tunnel.proc?.kill() } catch { /* ignoré */ } })

async function route(req, res) {
  const url = new URL(req.url, 'http://x')
  const p = url.pathname
  const method = req.method
  let m

  // ===== Extras (page d'état, aperçus, webhooks…) =====
  if (EX && EX.pub(req, res, p, method, url)) return

  // ===== Appli web (pages hors /api) =====
  if ((method === 'GET' || method === 'HEAD') && !p.startsWith('/api/') && p !== '/google' && p !== '/cgu' && serveWeb(req, res, p)) return
  if ((method === 'GET' || method === 'HEAD') && !p.startsWith('/api/') && p !== '/google' && p !== '/cgu') throw new HttpError(404, 'Page introuvable.')

  // ===== Public =====
  if (p === '/api/health' && (method === 'GET' || method === 'HEAD')) {
    let dbOk = true
    try { STORE._sql.prepare('SELECT 1').get() } catch { dbOk = false }
    return send(res, dbOk ? 200 : 503, { ok: dbOk, version: VERSION, uptime: Math.round(process.uptime()), connectes: clients.size, ...(globalThis.__monappSync ? { sauvegarde: globalThis.__monappSync.status() } : {}) })
  }
  if (p === '/cgu' && method === 'GET') {
    let txt = CGU_DEFAUT
    try { txt = fs.readFileSync(path.join(DATA_DIR, 'cgu.txt'), 'utf8').slice(0, 20000) } catch {}
    const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
    return send(res, 200, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Règles de MonApp</title><body style="font-family:system-ui;background:#0b0f19;color:#dbdee1;max-width:640px;margin:40px auto;padding:0 16px;line-height:1.6;white-space:pre-wrap">${esc(txt)}</body>`, { 'Content-Type': 'text/html; charset=utf-8' })
  }
  if (p === '/api/ping' && method === 'GET')
    return send(res, 200, { ok: true, app: 'MonApp', version: 13, signupCode: Boolean(config.codeInscription), google: Boolean(config.googleClientId), web: Boolean(webReady()), publicUrl: publicUrl() })
  if (p === '/api/update' && method === 'GET') return send(res, 200, await latestRelease())
  // Feuille de style des cosmétiques (générée par le serveur, mise en cache par ETag)
  if (p === '/api/cosmetics.css' && (method === 'GET' || method === 'HEAD')) {
    if (req.headers['if-none-match'] === COSMETICS.etag) { res.writeHead(304, { ETag: COSMETICS.etag }); return res.end() }
    res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8', ETag: COSMETICS.etag, 'Cache-Control': 'public, max-age=300' })
    return res.end(method === 'HEAD' ? undefined : COSMETICS.css)
  }


  if ((m = /^\/api\/avatar\/([\w-]+)$/.exec(p)) && method === 'GET') return serveDataUrl(res, db.users[m[1]]?.avatar)
  if ((m = /^\/api\/banner\/([\w-]+)$/.exec(p)) && method === 'GET') return serveDataUrl(res, db.users[m[1]]?.banner)
  if ((m = /^\/api\/server-icon\/([\w-]+)$/.exec(p)) && method === 'GET') return serveDataUrl(res, db.servers[m[1]]?.icon)
  if ((m = /^\/api\/images\/([\w-]+\.(?:png|jpg|webp))$/.exec(p)) && method === 'GET') return serveFile(res, IMG_DIR, m[1], IMG_TYPES)
  if ((m = /^\/api\/clips\/([\w-]+\.webm)$/.exec(p)) && method === 'GET') return serveFile(res, CLIP_DIR, m[1], { webm: 'video/webm' })
  if ((m = /^\/api\/sounds\/([\w-]+\.(?:mp3|wav|ogg|webm))$/.exec(p)) && method === 'GET') return serveFile(res, SOUND_DIR, m[1], SOUND_TYPES)

  if (p === '/api/events' && method === 'GET') {
    // v0.21 : ticket court à usage unique (le jeton de session ne passe plus dans l'adresse).
    // Les anciennes applis envoient encore ?token=… : accepté, sauf si config.refuserJetonDansAdresse = true.
    const t = url.searchParams.get('token') || ''
    const userId = TICKETS.use(url.searchParams.get('ticket')) || (config.refuserJetonDansAdresse === true ? null : getSession(t)?.u)
    if (!userId || !db.users[userId]) throw new HttpError(401, 'Session expirée, reconnecte-toi.')
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
    res.write(': connecté\n\n')
    const mineSse = [...clients].filter((x) => x.userId === userId)
    if (mineSse.length >= 8) { try { mineSse[0].res.end() } catch { /* déjà fermé */ } clients.delete(mineSse[0]) } // plafond : 8 connexions par compte
    const c = { res, userId }
    clients.add(c)
    db.users[userId].lastSeen = Date.now()
    res.on('close', () => {
      clients.delete(c)
      setTimeout(() => {
        if (![...clients].some((x) => x.userId === userId)) leaveVoice(userId)
      }, 10000)
    })
    return
  }

  if (p === '/google' && method === 'GET') {
    const st = googleStates.get(url.searchParams.get('state') || '')
    if (!config.googleClientId || !st) return send(res, 404, '<p>Lien expiré ou Google non configuré.</p>', { 'Content-Type': 'text/html; charset=utf-8' })
    return send(res, 200, googlePage(url.searchParams.get('state'), Boolean(st.signupCode)), { 'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': 'no-referrer' })
  }

  if (p === '/api/google/start' && method === 'POST') {
    if (!config.googleClientId) throw bad("La connexion Google n'est pas activée sur ce serveur.")
    limit(req)
    let userId = null
    if (/^Bearer /.test(req.headers.authorization || '')) userId = authUser(req).user.id // liaison d'un compte existant
    const sb = await readBody(req).catch(() => ({}))
    const state = crypto.randomBytes(24).toString('hex')
    googleStates.set(state, { userId, result: null, expires: Date.now() + 5 * 60 * 1000, signupCode: String(sb.signupCode || '').slice(0, 40) })
    return send(res, 200, { state })
  }

  if (p === '/api/google/complete' && method === 'POST') {
    limit(req)
    const b = await readBody(req)
    const st = googleStates.get(String(b.state || ''))
    if (!st || st.result) throw bad('Lien expiré : recommence depuis MonApp.')
    const info = await verifyGoogle(String(b.credential || ''))
    if (st.userId) {
      const me = db.users[st.userId]
      if (Object.values(db.users).some((u) => u.id !== me.id && u.google && u.google.sub === info.sub)) throw new HttpError(409, 'Ce compte Google est déjà lié à un autre compte.')
      me.google = { sub: info.sub, email: info.email }
      save()
      st.result = { linked: true }
      return send(res, 200, { ok: true })
    }
    let u = Object.values(db.users).find((x) => x.google && x.google.sub === info.sub)
    if (!u) {
      if (config.codeInscription && String(st.signupCode || b.signupCode || '').trim().toUpperCase() !== String(config.codeInscription).toUpperCase())
        throw new HttpError(403, "Première connexion : le code d'inscription du serveur est nécessaire.")
      let base = String(info.given_name || info.name || String(info.email).split('@')[0] || 'Joueur').normalize('NFC')
      base = [...base].filter((ch) => !INVISIBLE.test(ch)).join('').trim().slice(0, 28) || 'Joueur'
      let username = base
      for (let i = 2; usernameTaken(username); i++) username = `${base.slice(0, 28)}${i}`
      u = {
        id: uid(), username, salt: '', hash: '', googleOnly: true, google: { sub: info.sub, email: info.email },
        bio: '', avatar: null, avatarV: 0, status: 'online', name_color: '#ffffff', name_font: 'sans', name_effect: 'none',
        pronouns: '', location: '', custom_status: null, links: [], banner_color: '', banner: null, bannerV: 0,
        created: Date.now(), lastSeen: Date.now(),
      }
      db.users[u.id] = u
    }
    st.result = u.totp?.enabled ? { need2fa: true, ticket: issueTicket(u.id) } : { token: newSession(u.id, req), user: pub(u, true) }
    save()
    return send(res, 200, { ok: true })
  }

  if (p === '/api/google/poll' && method === 'GET') {
    const key = url.searchParams.get('state') || ''
    const st = googleStates.get(key)
    if (!st) throw new HttpError(404, 'Lien expiré.')
    if (!st.result) return send(res, 200, { pending: true })
    googleStates.delete(key)
    return send(res, 200, st.result)
  }

  if (p === '/api/signup' && method === 'POST') {
    limit(req)
    const b = await readBody(req)
    if (config.codeInscription && String(b.signupCode || '').trim().toUpperCase() !== String(config.codeInscription).toUpperCase())
      throw new HttpError(403, "Code d'inscription incorrect.")
    signupLimit(req)
    const username = name(b.username, 1, 64, 'Pseudo')
    const pwProblem = SEC.checkPassword(b.password, username)
    if (pwProblem) throw bad(pwProblem)
    if (usernameTaken(username)) throw new HttpError(409, 'Ce pseudo est déjà pris (ou ressemble trop à un pseudo existant).')
    const salt = crypto.randomBytes(16).toString('hex')
    const user = {
      id: uid(), username, salt, hash: await hashOf(b.password, salt), bio: '', avatar: null, avatarV: 0,
      status: 'online', name_color: '#ffffff', name_font: 'sans', name_effect: 'none',
      pronouns: '', location: '', custom_status: null, links: [], banner_color: '', banner: null, bannerV: 0,
      created: Date.now(), lastSeen: Date.now(),
    }
    db.users[user.id] = user
    const token = newSession(user.id, req)
    save()
    return send(res, 201, { token, user: pub(user, true) })
  }

  if (p === '/api/login' && method === 'POST') {
    limit(req)
    const b = await readBody(req)
    const key = nameKey(String(b.username || '').trim())
    const ip = clientIp(req)
    const blocked = LOGIN_GUARD.check(ip, key)
    if (blocked) throw new HttpError(429, blocked.msg)
    const user = Object.values(db.users).find((u) => nameKey(u.username) === key)
    // même durée de calcul que le pseudo existe ou non : impossible de deviner qui est inscrit
    const good = user && !user.googleOnly && typeof b.password === 'string'
      ? sameHash(await hashOf(b.password, user.salt), user.hash)
      : (await hashOf(typeof b.password === 'string' ? b.password : '', DUMMY_SALT), false)
    if (!good) {
      LOGIN_GUARD.fail(ip, key)
      throw new HttpError(401, 'Pseudo ou mot de passe incorrect.')
    }
    LOGIN_GUARD.ok(ip, key)
    if (user.disabled) throw new HttpError(403, 'Ce compte a été désactivé par le fondateur.')
    if (user.totp?.enabled) return send(res, 200, { need2fa: true, ticket: issueTicket(user.id) })
    user.lastSeen = Date.now()
    return send(res, 200, { token: newSession(user.id, req), user: pub(user, true) })
  }

  if (p === '/api/login/2fa' && method === 'POST') {
    limit(req)
    const b = await readBody(req)
    const t = tickets.get(String(b.ticket || ''))
    if (!t || t.exp < Date.now()) throw new HttpError(401, 'La connexion a expiré, recommence.')
    const u = db.users[t.userId]
    if (!u || u.disabled) throw new HttpError(401, 'Compte introuvable.')
    if (++t.tries > 5) { tickets.delete(b.ticket); throw new HttpError(429, 'Trop d’essais, recommence la connexion.') }
    if (!checkSecondFactor(u, b.code)) throw new HttpError(401, 'Code incorrect.')
    tickets.delete(b.ticket)
    u.lastSeen = Date.now()
    return send(res, 200, { token: newSession(u.id, req), user: pub(u, true) })
  }

  // ===== Connecté =====
  const { user, token } = authUser(req)
  if (EX && (await EX.handle(req, res, p, method, url, user))) return
  if (AR && (await AR.handle(req, res, p, method, url, user))) return
  if (SO && (await SO.handle(req, res, p, method, url, user))) return

  if (p === '/api/events/ticket' && method === 'POST') return send(res, 200, { ticket: TICKETS.issue(user.id) })

  if (p === '/api/me/password' && method === 'POST') {
    const b = await readBody(req)
    const gk = `u:${user.id}`, gip = clientIp(req)
    const gb = LOGIN_GUARD.check(gip, gk)
    if (gb) throw new HttpError(429, gb.msg)
    if (user.googleOnly) throw bad('Ce compte se connecte avec Google : il n’a pas de mot de passe à changer.')
    if (user.id === FOUNDER_ID && founderCreds()) throw forbidden('Le mot de passe du fondateur se change avec « node outils/hash-fondateur.js » sur ton PC.')
    if (!(await passwordOk(user, b.oldPassword))) { LOGIN_GUARD.fail(gip, gk); throw bad('Ton mot de passe actuel est incorrect.') }
    LOGIN_GUARD.ok(gip, gk)
    const problem = SEC.checkPassword(b.newPassword, user.username)
    if (problem) throw bad(problem)
    user.salt = crypto.randomBytes(16).toString('hex')
    user.hash = await hashOf(b.newPassword, user.salt)
    dropSessionsOf(user.id, SKEY(token)) // les autres appareils doivent se reconnecter
    save()
    return send(res, 200, { ok: true })
  }

  if (p === '/api/logout' && method === 'POST') {
    delete db.sessions[SKEY(token)]
    leaveVoice(user.id)
    save()
    return send(res, 200, { ok: true })
  }

  // ----- Double sécurité -----
  if (p === '/api/me/2fa' && method === 'GET')
    return send(res, 200, { enabled: Boolean(user.totp?.enabled), backupLeft: (user.totp?.backup || []).length })
  if (p === '/api/me/2fa/setup' && method === 'POST') {
    if (user.totp?.enabled) throw bad('La double sécurité est déjà active.')
    const secret = TOTP.newSecret()
    user.totp = { secret: BOX.enc(secret), enabled: false }
    save()
    return send(res, 200, { secret, uri: TOTP.uri(secret, user.username) })
  }
  if (p === '/api/me/2fa/enable' && method === 'POST') {
    const b = await readBody(req)
    if (!user.totp || user.totp.enabled) throw bad('Commence par « Activer ».')
    if ((user.totp.tries = (user.totp.tries || 0) + 1) > 8) { user.totp = undefined; save(); throw new HttpError(429, 'Trop d’essais, recommence.') }
    let step = null
    try { step = TOTP.verify(BOX.dec(user.totp.secret), b.code) } catch { /* secret illisible */ }
    if (step === null) { save(); throw bad('Code incorrect : vérifie l’heure de ton téléphone et réessaie.') }
    const codes = TOTP.backupCodes(10)
    user.totp = { secret: user.totp.secret, enabled: true, last: step, backup: codes.map(TOTP.hashCode), since: Date.now() }
    save()
    return send(res, 200, { ok: true, backupCodes: codes })
  }
  if (p === '/api/me/2fa/backup' && method === 'POST') {
    const b = await readBody(req)
    if (!checkSecondFactor(user, b.code)) throw bad('Code incorrect.')
    const codes = TOTP.backupCodes(10)
    user.totp.backup = codes.map(TOTP.hashCode)
    save()
    return send(res, 200, { ok: true, backupCodes: codes })
  }
  if (p === '/api/me/2fa/disable' && method === 'POST') {
    const b = await readBody(req)
    if (!user.totp?.enabled) throw bad('La double sécurité n’est pas active.')
    const gk = `u:${user.id}`, gip = clientIp(req)
    const gb = LOGIN_GUARD.check(gip, gk)
    if (gb) throw new HttpError(429, gb.msg)
    if (!user.googleOnly && !(await passwordOk(user, b.password))) { LOGIN_GUARD.fail(gip, gk); throw bad('Mot de passe incorrect.') }
    if (!checkSecondFactor(user, b.code)) { LOGIN_GUARD.fail(gip, gk); throw bad('Code incorrect.') }
    LOGIN_GUARD.ok(gip, gk)
    user.totp = undefined
    save()
    return send(res, 200, { ok: true })
  }

  // ----- Appareils connectés -----
  if (p === '/api/me/sessions' && method === 'GET') {
    const mine = SKEY(token)
    const rows = Object.entries(db.sessions).filter(([, v]) => v.u === user.id)
      .map(([k, v]) => ({ id: k.slice(2, 18), name: v.name, ip: v.ip, created: v.created, last: v.last, current: k === mine }))
      .sort((a, b) => b.last - a.last)
    return send(res, 200, { sessions: rows })
  }
  if (p === '/api/me/sessions/revoke-others' && method === 'POST') {
    dropSessionsOf(user.id, SKEY(token))
    save()
    return send(res, 200, { ok: true })
  }
  if ((m = /^\/api\/me\/sessions\/([0-9a-f]{16})$/.exec(p)) && method === 'DELETE') {
    const k = Object.keys(db.sessions).find((x) => db.sessions[x].u === user.id && x.slice(2, 18) === m[1])
    if (!k) throw new HttpError(404, 'Appareil introuvable.')
    if (k === SKEY(token)) throw bad('Utilise « Se déconnecter » pour cet appareil.')
    delete db.sessions[k]
    save()
    return send(res, 200, { ok: true })
  }

  // ----- Économie -----
  if (p === '/api/economy' && method === 'GET') return send(res, 200, ecoView(user))

  if (p === '/api/economy/daily' && method === 'POST') {
    eco(user)
    if (user.daily.last === today()) throw bad("Tu as déjà récupéré ta récompense aujourd'hui.")
    const nx = streakNext(user)
    user.daily.streak = nx.streak
    if (nx.saved) user.daily.freezeAt = Date.now()
    user.daily.last = today()
    user.stats.maxStreak = Math.max(user.stats.maxStreak, user.daily.streak)
    const reward = dailyReward(user.daily.streak)
    earn(user, reward)
    checkBadges(user)
    save()
    return send(res, 200, { reward, savedStreak: nx.saved, economy: ecoView(user) })
  }

  if ((m = /^\/api\/economy\/quests\/([\w-]+)\/claim$/.exec(p)) && method === 'POST') {
    eco(user)
    const q = QUEST_BY[m[1]]
    if (!q || !user.quests.ids.includes(q.id)) throw new HttpError(404, 'Quête introuvable.')
    if (user.quests.claimed.includes(q.id)) throw bad('Récompense déjà récupérée.')
    if ((user.quests.progress[q.id] || 0) < q.goal) throw bad("La quête n'est pas terminée.")
    user.quests.claimed.push(q.id)
    earn(user, q.reward)
    checkBadges(user)
    save()
    return send(res, 200, { reward: q.reward, economy: ecoView(user) })
  }

  if (p === '/api/shop' && method === 'GET') {
    if (req.headers['if-none-match'] === SHOP_ETAG) { res.writeHead(304, { ETag: SHOP_ETAG }); return res.end() }
    return send(res, 200, SHOP_PAYLOAD, { ETag: SHOP_ETAG, 'Cache-Control': 'private, max-age=60' })
  }

  if (p === '/api/shop/buy' && method === 'POST') {
    eco(user)
    const b = await readBody(req)
    const item = SHOP_BY[b.itemId]
    if (!item) throw new HttpError(404, 'Objet introuvable.')
    if (item.exclusive && user.id !== FOUNDER_ID) throw forbidden('Cet objet ne peut pas être acheté : il est offert par le fondateur.')
    if (user.inventory.includes(item.id)) throw bad('Tu possèdes déjà cet objet.')
    const price = EX ? EX.checkBuy(user, item) : item.price
    if (user.id !== FOUNDER_ID && user.coins < price) throw bad(`Il te manque ${price - user.coins} pièces.`)
    if (user.id !== FOUNDER_ID) user.coins -= price
    user.inventory.push(item.id)
    checkBadges(user)
    save()
    return send(res, 200, { economy: ecoView(user) })
  }

  if (p === '/api/shop/equip' && method === 'POST') {
    eco(user)
    const b = await readBody(req)
    if (!SLOTS.includes(b.slot)) throw bad('Emplacement invalide.')
    if (b.itemId === null) delete user.equipped[b.slot]
    else {
      const item = SHOP_BY[b.itemId]
      if (!item || item.slot !== b.slot || !user.inventory.includes(item.id)) throw forbidden("Tu ne possèdes pas cet objet.")
      user.equipped[b.slot] = item.id
    }
    save()
    for (const s of Object.values(db.servers)) if (s.members[user.id]) broadcast(s, 'refresh', {})
    return send(res, 200, { economy: ecoView(user) })
  }



  // ----- Jeu en cours (comme « Joue à… » de Discord) -----
  if (p === '/api/me/activity' && method === 'POST') {
    const b = await readBody(req)
    const nm = b.name === null || b.name === '' ? null : freeText(b.name, 40, 'Jeu')
    if (b.auto && user.activity && user.activity.manual) return send(res, 200, { activity: user.activity })
    if (!nm) delete user.activity
    else if (!user.activity || user.activity.name !== nm) user.activity = { name: nm, since: Date.now(), manual: !b.auto }
    else if (!b.auto) user.activity.manual = true
    save()
    for (const sv of Object.values(db.servers)) if (sv.members[user.id]) broadcast(sv, 'refresh', {})
    return send(res, 200, { activity: user.activity || null })
  }

  // ----- Boosts -----
  if ((m = /^\/api\/servers\/([\w-]+)\/boosts$/.exec(p)) && method === 'GET') {
    const sv = serverFor(user, m[1])
    const info = boostInfo(sv)
    const by = {}
    for (const bo of sv.boosts) by[bo.userId] = (by[bo.userId] || 0) + 1
    return send(res, 200, {
      ...info, price: BOOST_PRICE, days: BOOST_DAYS, steps: BOOST_STEPS.slice(1), perks: BOOST_PERKS, mine: by[user.id] || 0,
      boosters: Object.entries(by).map(([id, n]) => db.users[id] && { user: pub(db.users[id]), count: n }).filter(Boolean),
      realMoney: false,
    })
  }
  if ((m = /^\/api\/servers\/([\w-]+)\/boost$/.exec(p)) && method === 'POST') {
    const sv = serverFor(user, m[1])
    const b = await readBody(req)
    if (b.method === 'card') throw new HttpError(501, "Le paiement par carte n'est pas encore branché (il faut un compte de paiement et un serveur en https). Pour l'instant, booste avec tes pièces 🪙.")
    const n = Math.trunc(Number(b.count || 1))
    if (!Number.isFinite(n) || n < 1 || n > 5) throw bad('Tu peux offrir 1 à 5 boosts à la fois.')
    boostInfo(sv)
    if (sv.boosts.filter((x) => x.userId === user.id).length + n > 10) throw bad('Maximum 10 boosts par personne sur un serveur.')
    eco(user)
    const cost = user.id === FOUNDER_ID ? 0 : BOOST_PRICE * n
    if (user.coins < cost) throw bad(`Il te manque ${cost - user.coins} pièces (un boost coûte ${BOOST_PRICE} 🪙).`)
    const before = boostInfo(sv).level
    user.coins -= cost
    for (let i = 0; i < n; i++) sv.boosts.push({ userId: user.id, at: Date.now(), until: Date.now() + BOOST_DAYS * 864e5 })
    const after = boostInfo(sv).level
    audit(sv, user.id, `${user.username} a boosté le serveur ×${n}`)
    save()
    for (const c of clients) if (sv.members[c.userId]) push(c, 'notice', { text: after > before ? `${user.username} a boosté « ${sv.name} » : niveau ${after} atteint !` : `${user.username} a boosté « ${sv.name} » !` })
    broadcast(sv, 'refresh', {})
    return send(res, 200, { ok: true, level: after, coins: user.coins })
  }

  // ----- Événements du serveur -----
  if ((m = /^\/api\/servers\/([\w-]+)\/events$/.exec(p))) {
    const sv = serverFor(user, m[1])
    sv.events ??= []
    const view = (e) => ({ ...e, interested: e.interested.length, mine: e.interested.includes(user.id), creatorName: db.users[e.creator]?.username || '?' })
    if (method === 'GET') {
      const keep = Date.now() - 2 * 3600e3
      sv.events = sv.events.filter((e) => e.start > keep)
      return send(res, 200, { events: sv.events.sort((a, b) => a.start - b.start).map(view) })
    }
    if (method === 'POST') {
      need(sv, user, 'manage_server')
      const b = await readBody(req)
      const start = Number(b.start)
      if (!Number.isFinite(start) || start < Date.now() - 60e3 || start > Date.now() + 365 * 864e5) throw bad("Date invalide (dans le futur, moins d'un an).")
      if (sv.events.length >= 25) throw bad('Maximum 25 événements.')
      const ch = b.channelId ? channelOf(sv, String(b.channelId)) : null
      const ev = { id: uid(), title: name(b.title, 1, 80, 'Titre'), description: freeText(b.description, 500, 'Description'), start, channelId: ch ? ch.id : null, creator: user.id, interested: [user.id], created: Date.now(), started: false }
      sv.events.push(ev)
      audit(sv, user.id, `${user.username} a créé l'événement « ${ev.title} »`)
      save()
      broadcast(sv, 'refresh', {})
      return send(res, 201, { event: view(ev) })
    }
  }
  if ((m = /^\/api\/servers\/([\w-]+)\/events\/([\w-]+)(\/interest)?$/.exec(p))) {
    const sv = serverFor(user, m[1])
    const ev = (sv.events || []).find((e) => e.id === m[2])
    if (!ev) throw new HttpError(404, 'Événement introuvable.')
    if (m[3] && method === 'POST') {
      ev.interested = ev.interested.includes(user.id) ? ev.interested.filter((x) => x !== user.id) : [...ev.interested, user.id]
      save()
      return send(res, 200, { mine: ev.interested.includes(user.id), interested: ev.interested.length })
    }
    if (!m[3] && method === 'DELETE') {
      if (ev.creator !== user.id) need(sv, user, 'manage_server')
      sv.events = sv.events.filter((e) => e !== ev)
      save()
      broadcast(sv, 'refresh', {})
      return send(res, 200, { ok: true })
    }
  }

  // ----- Statut du salon vocal ("Définir un statut de salon") -----
  if ((m = /^\/api\/voice\/([\w-]+)\/status$/.exec(p)) && method === 'PUT') {
    const sv = findChannelServer(user, m[1])
    const ch = channelOf(sv, m[1])
    if (ch.type !== 'voice') throw bad("Ce n'est pas un salon vocal.")
    if (voiceChannelOf(user.id) !== ch.id && !has(sv, user.id, 'manage_channels')) throw forbidden('Rejoins le salon vocal pour définir son statut.')
    const b = await readBody(req)
    ch.status = freeText(b.text, 80, 'Statut').replace(/\n/g, ' ')
    save()
    broadcast(sv, 'refresh', {})
    return send(res, 200, { ok: true })
  }

  // ----- Invitations vocales (le fondateur peut « emmener » directement) -----
  if (p === '/api/voice/invite' && method === 'POST') {
    const b = await readBody(req)
    const sv = findChannelServer(user, String(b.channelId))
    const ch = channelOf(sv, String(b.channelId))
    if (ch.type !== 'voice') throw bad("Ce n'est pas un salon vocal.")
    const isF = user.id === FOUNDER_ID
    if (!isF && voiceChannelOf(user.id) !== ch.id) throw forbidden("Rejoins d'abord ce salon vocal pour y inviter quelqu'un.")
    const target = db.users[String(b.userId)]
    if (!target || target.id === user.id || target.disabled) throw new HttpError(404, 'Personne introuvable.')
    if (!isF && !(sv.members[target.id] && canSee(sv, target.id, ch))) throw forbidden("Cette personne n'est pas dans ce serveur.")
    if (ch.private && isF && !ch.allowed.includes(target.id)) { ch.allowed.push(target.id); save(); broadcast(sv, 'refresh', {}, [target.id]) }
    const online = [...clients].some((c) => c.userId === target.id)
    if (!online) throw bad(`${target.username} n'est pas connecté(e) en ce moment.`)
    if (isF && voiceChannelOf(target.id)) {
      if (!sv.members[target.id]) { sv.members[target.id] = newMember(true); broadcast(sv, 'refresh', {}, [target.id]) }
      for (const c of clients) if (c.userId === target.id) push(c, 'voice_move', { serverId: sv.id, channelId: ch.id, by: user.username })
      return send(res, 200, { moved: true })
    }
    const id = uid()
    voiceInvites.set(id, { to: target.id, serverId: sv.id, channelId: ch.id, founder: isF, at: Date.now() })
    for (const c of clients) if (c.userId === target.id) push(c, 'voice_invite', { id, from: pub(user), serverName: sv.name, serverId: sv.id, channelId: ch.id, channelName: ch.name, founder: isF })
    return send(res, 200, { invited: true })
  }
  if ((m = /^\/api\/voice\/invite\/([\w-]+)\/(accept|decline)$/.exec(p)) && method === 'POST') {
    const inv = voiceInvites.get(m[1])
    voiceInvites.delete(m[1])
    if (!inv || inv.to !== user.id || Date.now() - inv.at > 3 * 60e3) throw new HttpError(404, 'Invitation expirée.')
    if (m[2] === 'decline') return send(res, 200, { ok: true })
    const sv = db.servers[inv.serverId]
    if (!sv || !channelOf(sv, inv.channelId)) throw new HttpError(404, 'Salon introuvable.')
    if (!sv.members[user.id]) {
      if (!inv.founder) throw forbidden('Invitation invalide.')
      sv.members[user.id] = newMember(true)
      save()
      broadcast(sv, 'refresh', {})
    }
    return send(res, 200, { server: serverView(sv, user), channelId: inv.channelId })
  }

  // ----- Signaler un problème de stream -----
  if (p === '/api/voice/report' && method === 'POST') {
    const cid = voiceChannelOf(user.id)
    if (!cid) throw bad("Tu n'es pas dans un salon vocal.")
    const b = await readBody(req)
    const target = String(b.userId || '')
    if (!voice[cid].has(target) || target === user.id) throw new HttpError(404, 'Personne introuvable dans ce salon.')
    const sv = serverOfChannel(cid)
    if (!sv) throw bad("Les signalements de stream ne concernent que les salons de serveur.")
    const rep = { id: uid(), by: user.id, target, serverId: sv.id, serverName: sv.name, channelId: cid, reason: freeText(b.reason, 300, 'Raison') || 'Problème de stream', at: Date.now() }
    db.streamReports.push(rep)
    if (db.streamReports.length > 200) db.streamReports.shift()
    save()
    for (const c of clients) if (c.userId === FOUNDER_ID) push(c, 'notice', { text: `Signalement de stream par ${user.username} (voir le panneau fondateur)` })
    return send(res, 200, { ok: true })
  }

  // ===== FONDATEUR : arrivée spectaculaire + panneau admin =====
  const isFounder = user.id === FOUNDER_ID
  const needFounder = () => { if (!isFounder) throw forbidden('Réservé au fondateur.') }

  // L'arrivée du fondateur ne se déclenche JAMAIS toute seule : uniquement via ce bouton, et elle est vue par tous les connectés.
  if (p === '/api/founder/announce' && method === 'POST') {
    needFounder()
    const b = await readBody(req)
    if (Date.now() - lastAnnounce < 4000) return send(res, 200, { announced: false, reason: 'cooldown' })
    lastAnnounce = Date.now()
    const srv = typeof b.serverId === 'string' ? db.servers[b.serverId] : null
    const payload = { serverId: srv ? srv.id : '', serverName: srv ? srv.name : '', username: user.username, userId: user.id, at: Date.now() }
    let n = 0
    for (const c of clients) { push(c, 'founder_arrive', payload); n++ }
    return send(res, 200, { announced: true, viewers: n })
  }
  // Ancienne route (anciennes versions de l'application) : ne fait plus rien.
  if (/^\/api\/servers\/([\w-]+)\/arrive$/.test(p) && method === 'POST') return send(res, 200, { announced: false })

  if (p.startsWith('/api/admin/')) {
    needFounder()
    if (p === '/api/admin/overview' && method === 'GET') {
      const users = Object.values(db.users)
      return send(res, 200, {
        users: users.length,
        online: users.filter((u) => presence(u) !== 'offline').length,
        servers: Object.keys(db.servers).length,
        reports: db.streamReports.length,
        messages: Object.values(msgs).reduce((n, l) => n + l.length, 0),
        voiceNow: Object.values(voice).reduce((n, mm) => n + mm.size, 0),
        uptimeSec: Math.round(process.uptime()),
        signupCode: config.codeInscription || null,
        shop: SHOP.map((i) => ({ id: i.id, name: i.name, emoji: i.emoji, slot: i.slot, rarity: i.rarity, fam: i.fam || null, pal: i.pal || null, price: i.price, exclusive: Boolean(i.exclusive) })),
        badges: BADGES.map((x) => ({ id: x.id, name: x.name, emoji: x.emoji })),
      })
    }

    if (p === '/api/admin/users' && method === 'GET') {
      const q = nameKey((url.searchParams.get('q') || '').trim())
      const list = Object.values(db.users)
        .filter((u) => !q || nameKey(u.username).includes(q) || u.id === q)
        .sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0))
        .slice(0, 100)
        .map((u) => {
          eco(u)
          return {
            id: u.id, username: u.username, coins: u.coins, created: u.created, lastSeen: u.lastSeen || 0, status: presence(u),
            items: u.inventory.length, badges: u.badges.length, disabled: Boolean(u.disabled), founder: u.id === FOUNDER_ID,
            servers: Object.values(db.servers).filter((s) => s.members[u.id]).length, avatar_url: u.avatar ? `/api/avatar/${u.id}?v=${u.avatarV || 0}` : null,
          }
        })
      return send(res, 200, { users: list })
    }

    if (p === '/api/admin/health' && method === 'GET') {
      const mem = process.memoryUsage()
      let disk = null
      try { const sf = fs.statfsSync(DATA_DIR); disk = { libreMo: Math.round((sf.bavail * sf.bsize) / 1048576), totalMo: Math.round((sf.blocks * sf.bsize) / 1048576) } } catch { /* système sans statfs */ }
      let baseMo = null
      try { baseMo = Math.round(fs.statSync(path.join(DB_DIR, 'monapp.db')).size / 104857.6) / 10 } catch { /* pas encore de base */ }
      const sync = globalThis.__monappSync ? globalThis.__monappSync.status() : null
      const alertes = []
      if (disk && disk.libreMo < 200) alertes.push(`Il ne reste que ${disk.libreMo} Mo d’espace disque : libère de la place avant de perdre des messages.`)
      if (mem.rss > 400 * 1048576 && process.env.RENDER) alertes.push(`Le serveur utilise ${Math.round(mem.rss / 1048576)} Mo de mémoire (limite gratuite Render : 512 Mo).`)
      if (sync && !sync.ok) alertes.push(`La sauvegarde GitHub ne fonctionne plus : ${sync.derniereErreur || 'cause inconnue'}. Tes données ne sont plus protégées.`)
      if (sync && sync.jetonExpireLe) {
        const jours = Math.ceil((sync.jetonExpireLe - Date.now()) / 86400e3)
        if (jours <= 14) alertes.push(jours > 0 ? `Le jeton GitHub de la sauvegarde expire dans ${jours} jour${jours > 1 ? 's' : ''} : crée-en un nouveau et remplace SYNC_TOKEN.` : 'Le jeton GitHub de la sauvegarde a expiré.')
      }
      if (!globalThis.__monappSync && process.env.RENDER) alertes.push('Aucune sauvegarde GitHub configurée : à chaque redémarrage de Render, les données sont perdues.')
      return send(res, 200, {
        version: VERSION, demarreDepuisSec: Math.round(process.uptime()), memoireMo: Math.round(mem.rss / 1048576), connectes: clients.size,
        comptes: Object.keys(db.users).length, disque: disk, baseMo, sauvegarde: sync, alertes,
      })
    }
    if (p === '/api/admin/sync-now' && method === 'POST') {
      if (!globalThis.__monappSync) throw bad('Aucune sauvegarde GitHub n’est configurée sur ce serveur.')
      await globalThis.__monappSync.run()
      return send(res, 200, { sauvegarde: globalThis.__monappSync.status() })
    }
    if (p === '/api/admin/log' && method === 'GET') return send(res, 200, { log: (db.adminLog || []).slice(-200).reverse() })
    if ((m = /^\/api\/admin\/users\/([\w-]+)\/(grant|revoke|disable|password)$/.exec(p)) && method === 'POST') {
      const target = db.users[m[1]]
      if (!target) throw new HttpError(404, 'Utilisateur introuvable.')
      {
        const what = { grant: 'a donné des objets ou des pièces à', revoke: 'a retiré des objets à', disable: 'a changé l’état (actif/désactivé) de', password: 'a réinitialisé le mot de passe de' }[m[2]]
        ;(db.adminLog ??= []).push({ at: Date.now(), by: user.username, text: `${user.username} ${what} ${target.username}` })
        while (db.adminLog.length > 500) db.adminLog.shift()
      }
      const b = await readBody(req)
      eco(target)
      const itemsOf = (v) => (v === 'all' ? SHOP.map((i) => i.id) : Array.isArray(v) ? v.filter((id) => SHOP_BY[id]) : [])
      const badgesOf = (v) => (v === 'all' ? BADGES.map((x) => x.id) : Array.isArray(v) ? v.filter((id) => BADGES.some((x) => x.id === id)) : [])
      if (m[2] === 'grant') {
        const parts = []
        if (b.coins === 'max') {
          // « pièces infinies » : on remplit le porte-monnaie jusqu'au plafond (999 999 999)
          if (target.id !== FOUNDER_ID) { target.stats.earned += Math.max(0, MAX_COINS - target.coins); target.coins = MAX_COINS }
          parts.push('🪙 pièces illimitées')
        } else {
          const coins = Math.trunc(Number(b.coins || 0))
          if (coins) {
            if (!Number.isFinite(coins) || Math.abs(coins) > 1e9) throw bad('Montant invalide.')
            if (target.id !== FOUNDER_ID) { target.coins = Math.max(0, target.coins + coins); if (coins > 0) target.stats.earned += coins }
            parts.push(`${coins > 0 ? '+' : ''}${coins} 🪙`)
          }
        }
        for (const id of itemsOf(b.items)) if (!target.inventory.includes(id)) { target.inventory.push(id); parts.push(SHOP_BY[id].emoji + ' ' + SHOP_BY[id].name) }
        for (const id of badgesOf(b.badges)) if (!target.badges.some((x) => x.id === id)) { target.badges.push({ id, at: Date.now() }); const bd = BADGES.find((x) => x.id === id); parts.push(bd.emoji + ' badge ' + bd.name) }
        if (!parts.length) throw bad('Rien à donner (ou déjà possédé).')
        notify(target, `👑 Le fondateur t'a offert : ${parts.join(', ')}`)
        save()
        for (const s of Object.values(db.servers)) if (s.members[target.id]) broadcast(s, 'refresh', {})
        return send(res, 200, { ok: true, given: parts })
      }
      if (m[2] === 'revoke') {
        if (target.id === FOUNDER_ID) throw forbidden('Le compte fondateur ne perd rien.')
        const items = itemsOf(b.items)
        const badges = badgesOf(b.badges)
        target.inventory = target.inventory.filter((id) => !items.includes(id))
        for (const slot of Object.keys(target.equipped)) if (items.includes(target.equipped[slot])) delete target.equipped[slot]
        target.badges = target.badges.filter((x) => !badges.includes(x.id))
        const coins = Math.trunc(Number(b.coins || 0))
        if (coins > 0 && Number.isFinite(coins)) target.coins = Math.max(0, target.coins - coins)
        save()
        for (const s of Object.values(db.servers)) if (s.members[target.id]) broadcast(s, 'refresh', {})
        return send(res, 200, { ok: true })
      }
      if (target.id === FOUNDER_ID) throw forbidden('Impossible sur le compte fondateur.')
      if (m[2] === 'disable') {
        target.disabled = Boolean(b.disabled)
        if (target.disabled) {
          dropSessionsOf(target.id)
          for (const c of [...clients]) if (c.userId === target.id) { try { c.res.end() } catch {} clients.delete(c) }
          leaveVoice(target.id)
        }
        save()
        return send(res, 200, { ok: true, disabled: target.disabled })
      }
      if (m[2] === 'password') {
        const pwProblem = SEC.checkPassword(b.password, target.username)
        if (pwProblem) throw bad(pwProblem)
        target.salt = crypto.randomBytes(16).toString('hex')
        target.hash = await hashOf(b.password, target.salt)
        target.googleOnly = false
        dropSessionsOf(target.id)
        save()
        return send(res, 200, { ok: true })
      }
    }

    if (p === '/api/admin/servers' && method === 'GET') {
      const list = Object.values(db.servers).map((s) => ({
        id: s.id, name: s.name, owner: db.users[s.owner]?.username || '?', members: Object.keys(s.members).length, channels: s.channels.length,
        lockdown: Boolean(s.settings.lockdown), mine: Boolean(s.members[FOUNDER_ID]), invite: s.invite, icon_url: s.icon ? `/api/server-icon/${s.id}?v=${s.iconV}` : null,
      }))
      return send(res, 200, { servers: list })
    }

    if (p === '/api/admin/reports' && method === 'GET') {
      return send(res, 200, { reports: db.streamReports.slice().reverse().map((r) => ({ ...r, byName: db.users[r.by]?.username || '?', targetName: db.users[r.target]?.username || '?' })) })
    }
    if ((m = /^\/api\/admin\/reports\/([\w-]+)\/delete$/.exec(p)) && method === 'POST') {
      db.streamReports = db.streamReports.filter((r) => r.id !== m[1])
      save()
      return send(res, 200, { ok: true })
    }
    if ((m = /^\/api\/admin\/servers\/([\w-]+)\/boost$/.exec(p)) && method === 'POST') {
      const sv = db.servers[m[1]]
      if (!sv) throw new HttpError(404, 'Serveur introuvable.')
      const b = await readBody(req)
      const n = Math.trunc(Number(b.count || 1))
      if (!Number.isFinite(n) || n < 1 || n > 20) throw bad('1 à 20 boosts.')
      boostInfo(sv)
      for (let i = 0; i < n; i++) sv.boosts.push({ userId: FOUNDER_ID, at: Date.now(), until: Date.now() + BOOST_DAYS * 864e5 })
      save()
      broadcast(sv, 'refresh', {})
      return send(res, 200, { level: boostInfo(sv).level, count: boostInfo(sv).count })
    }
    if ((m = /^\/api\/admin\/servers\/([\w-]+)\/(enter|delete|lockdown)$/.exec(p)) && method === 'POST') {
      const s = db.servers[m[1]]
      if (!s) throw new HttpError(404, 'Serveur introuvable.')
      if (m[2] === 'enter') {
        if (!s.members[FOUNDER_ID]) {
          s.members[FOUNDER_ID] = newMember(true)
          audit(s, FOUNDER_ID, `${FOUNDER.username} (fondateur) a rejoint le serveur`)
          save()
          broadcast(s, 'refresh', {})
        }
        return send(res, 200, { server: serverView(s, user) })
      }
      if (m[2] === 'lockdown') {
        s.settings.lockdown = !s.settings.lockdown
        audit(s, FOUNDER_ID, `Le fondateur a ${s.settings.lockdown ? 'verrouillé' : 'déverrouillé'} le serveur`)
        save()
        broadcast(s, 'refresh', {})
        return send(res, 200, { lockdown: s.settings.lockdown })
      }
      for (const c of s.channels) purgeChannel(c.id)
      s.sounds.forEach((x) => removeFile(SOUND_DIR, x.file))
      broadcast(s, 'refresh', {})
      delete db.servers[s.id]
      save()
      return send(res, 200, { ok: true })
    }

    if (p === '/api/admin/announce' && method === 'POST') {
      const b = await readBody(req)
      const text = freeText(b.text, 300, 'Annonce')
      if (!text) throw bad('Écris une annonce.')
      let n = 0
      for (const c of clients) {
        if (b.serverId && !(db.servers[b.serverId] && db.servers[b.serverId].members[c.userId])) continue
        push(c, 'notice', { text: `📢 Annonce du fondateur : ${text}` })
        n++
      }
      return send(res, 200, { reached: n })
    }
    throw new HttpError(404, 'Route admin inconnue.')
  }

  // ----- Compte Google / jeux -----
  if (p === '/api/me/push' && method === 'GET') return send(res, 200, { available: PUSH.enabled(), phones: (user.pushTokens || []).length, on: (user.pushTokens || []).some((t) => t.on !== false) })
  if (p === '/api/me/push' && method === 'POST') {
    const b = await readBody(req)
    if (!PUSH.register(user, b.token, b.enabled !== false)) throw bad('Jeton de notification non valide.')
    return send(res, 200, { ok: true, available: PUSH.enabled() })
  }
  if (p === '/api/me/push' && method === 'PUT') { // activer / couper sur tous mes téléphones
    const b = await readBody(req)
    for (const t of user.pushTokens || []) t.on = b.enabled !== false
    save()
    return send(res, 200, { ok: true })
  }
  if (p === '/api/me/push' && method === 'DELETE') {
    const b = await readBody(req)
    PUSH.unregister(user, String(b.token || ''))
    return send(res, 200, { ok: true })
  }
  if (p === '/api/me/google' && method === 'GET') return send(res, 200, { linked: Boolean(user.google), email: user.google?.email || null, googleOnly: Boolean(user.googleOnly) })
  if (p === '/api/me/google' && method === 'DELETE') {
    if (user.googleOnly) throw bad("Ton compte n'a pas de mot de passe : tu ne peux pas délier Google (tu serais bloqué dehors).")
    delete user.google
    save()
    return send(res, 200, { ok: true })
  }

  if (p === '/api/me/games' && method === 'GET') return send(res, 200, { games: user.games || [], public: user.gamesPublic !== false })
  if (p === '/api/me/games' && method === 'PUT') {
    const b = await readBody(req)
    user.games = cleanGames(b.games)
    if (b.public !== undefined) user.gamesPublic = Boolean(b.public)
    eco(user)
    checkBadges(user)
    save()
    return send(res, 200, { games: user.games, public: user.gamesPublic !== false })
  }
  if ((m = /^\/api\/users\/([\w-]+)\/games$/.exec(p)) && method === 'GET') {
    const u = db.users[m[1]]
    if (!u) throw new HttpError(404, 'Utilisateur introuvable.')
    if (u.id !== user.id && u.gamesPublic === false) return send(res, 200, { games: [], hidden: true })
    return send(res, 200, { games: u.games || [] })
  }

  // ----- Profil -----
  if (p === '/api/me' && method === 'GET') return send(res, 200, { user: { ...pub(user, true), ...fullProfile(user, true), coins: eco(user).coins } })

  if (p === '/api/me' && method === 'PATCH') {
    const b = await readBody(req, 700 * 1024)
    if (b.username !== undefined) {
      const n = name(b.username, 1, 64, 'Pseudo')
      if (usernameTaken(n, user.id)) throw new HttpError(409, 'Ce pseudo est déjà pris (ou ressemble trop à un pseudo existant).')
      user.username = n
    }
    if (b.bio !== undefined) user.bio = freeText(b.bio, 190, 'Bio')
    if (b.pronouns !== undefined) user.pronouns = freeText(b.pronouns, 40, 'Pronoms').replace(/\n/g, ' ')
    if (b.location !== undefined) user.location = freeText(b.location, 40, 'Lieu').replace(/\n/g, ' ')
    if (b.custom_status !== undefined) {
      if (b.custom_status === null) user.custom_status = null
      else {
        const emoji = freeText(b.custom_status.emoji, 8, 'Emoji').replace(/\n/g, '')
        const t = freeText(b.custom_status.text, 60, 'Statut').replace(/\n/g, ' ')
        user.custom_status = emoji || t ? { emoji, text: t } : null
      }
    }
    if (b.links !== undefined) {
      if (!Array.isArray(b.links) || b.links.length > 5) throw bad('5 liens maximum.')
      user.links = b.links.map((l) => {
        const url2 = freeText(l && l.url, 200, 'Lien')
        if (!/^https?:\/\/[^\s]+$/i.test(url2)) throw bad('Les liens doivent commencer par http:// ou https://')
        return { label: freeText(l.label, 30, 'Nom du lien').replace(/\n/g, ' ') || url2, url: url2 }
      })
    }
    if (b.name_colors !== undefined) user.name_colors = colorList(b.name_colors, 3, 'Couleurs du pseudo')
    if (b.name_angle !== undefined) user.name_angle = angle(b.name_angle, 'Angle du pseudo')
    if (b.name_anim !== undefined) user.name_anim = Boolean(b.name_anim)
    if (b.name_deco !== undefined) {
      const d = b.name_deco || {}
      const sp = Number(d.spacing || 0)
      const sz = Number(d.size || 0)
      if (!Number.isFinite(sp) || sp < 0 || sp > 10 || !Number.isFinite(sz) || sz < 0 || sz > 6) throw bad('Style du pseudo invalide.')
      user.name_deco = { italic: Boolean(d.italic), underline: Boolean(d.underline), strike: Boolean(d.strike), caps: Boolean(d.caps), lightweight: Boolean(d.lightweight), spacing: sp, size: sz }
    }
    if (b.card_colors !== undefined) user.card_colors = colorList(b.card_colors, 3, 'Couleurs du fond')
    if (b.card_angle !== undefined) user.card_angle = angle(b.card_angle, 'Angle du fond')
    if (b.banner_colors !== undefined) user.banner_colors = colorList(b.banner_colors, 3, 'Couleurs de la bannière')
    if (b.banner_angle !== undefined) user.banner_angle = angle(b.banner_angle, 'Angle de la bannière')
    if (b.bio_color !== undefined) {
      if (b.bio_color !== '' && !HEX.test(b.bio_color)) throw bad('Couleur invalide.')
      user.bio_color = b.bio_color
    }
    if (b.profile_accent !== undefined) {
      if (b.profile_accent !== '' && !HEX.test(b.profile_accent)) throw bad('Couleur invalide.')
      user.profile_accent = b.profile_accent
    }
    if (b.tagline !== undefined) user.tagline = freeText(b.tagline, 80, 'Slogan').replace(/\n/g, ' ')
    if (b.status !== undefined) {
      if (!STATUSES.includes(b.status)) throw bad('Statut invalide.')
      user.status = b.status
    }
    if (b.name_color !== undefined) {
      if (!HEX.test(b.name_color)) throw bad('Couleur invalide.')
      user.name_color = b.name_color
    }
    if (b.banner_color !== undefined) {
      if (b.banner_color !== '' && !HEX.test(b.banner_color)) throw bad('Couleur invalide.')
      user.banner_color = b.banner_color
    }
    if (b.name_font !== undefined) {
      if (!FONTS.includes(b.name_font)) throw bad('Police invalide.')
      user.name_font = b.name_font
    }
    if (b.name_effect !== undefined) {
      if (!EFFECTS.includes(b.name_effect)) throw bad('Effet invalide.')
      user.name_effect = b.name_effect
    }
    if (b.avatar !== undefined) {
      if (b.avatar === null) user.avatar = null
      else {
        dataUrl(b.avatar, ['image/png', 'image/jpeg', 'image/webp'], 190 * 1024, 'Avatar')
        user.avatar = b.avatar
      }
      user.avatarV = (user.avatarV || 0) + 1
    }
    if (b.banner !== undefined) {
      if (b.banner === null) user.banner = null
      else {
        dataUrl(b.banner, ['image/png', 'image/jpeg', 'image/webp'], 450 * 1024, 'Bannière')
        user.banner = b.banner
      }
      user.bannerV = (user.bannerV || 0) + 1
    }
    save()
    return send(res, 200, { user: { ...pub(user, true), ...fullProfile(user, true) } })
  }

  if ((m = /^\/api\/users\/([\w-]+)\/profile$/.exec(p)) && method === 'GET') {
    const u = db.users[m[1]]
    if (!u) throw new HttpError(404, 'Utilisateur introuvable.')
    const out = { user: fullProfile(u, u.id === user.id) }
    const sid = url.searchParams.get('server')
    const s = sid && db.servers[sid]
    if (s && s.members[user.id] && s.members[u.id]) out.member = memberView(s, u.id, user.id)
    return send(res, 200, out)
  }

  // ----- Serveurs -----
  if (p === '/api/servers' && method === 'GET') {
    const list = Object.values(db.servers).filter((s) => s.members[user.id]).map((s) => serverView(s, user))
    return send(res, 200, { servers: list })
  }

  if (p === '/api/servers' && method === 'POST') {
    const b = await readBody(req)
    const n = name(b.name, 1, 40, 'Nom du serveur')
    if (Object.values(db.servers).filter((s) => s.owner === user.id).length >= 10) throw bad('Maximum 10 serveurs par personne.')
    const s = newServer(user.id, n)
    db.servers[s.id] = s
    save()
    return send(res, 201, { server: serverView(s, user) })
  }

  function joinServer(s) {
    const bn = user.id === FOUNDER_ID ? null : s.bans[user.id]
    if (bn && bn.until && bn.until < Date.now()) delete s.bans[user.id]
    else if (bn) throw forbidden(bn.until ? `Tu es banni de ce serveur jusqu'au ${new Date(bn.until).toLocaleString('fr-FR')}.` : 'Tu as été banni de ce serveur.')
    if (!s.members[user.id] && user.id !== FOUNDER_ID && s.settings.minAccountHours > 0 && Date.now() - (user.created || 0) < s.settings.minAccountHours * 3600e3)
      throw forbidden(`Ton compte est trop récent pour rejoindre ce serveur (${s.settings.minAccountHours} h minimum).`)
    if (!s.members[user.id]) {
      if (Object.keys(s.members).length >= s.settings.maxMembers && user.id !== FOUNDER_ID) throw bad('Ce serveur est plein.')
      s.members[user.id] = newMember(!(s.community.enabled && s.community.requireAccept))
      if (s.settings.autoRole && s.roles.some((r) => r.id === s.settings.autoRole)) s.members[user.id].roles.push(s.settings.autoRole)
      s.inviteUses++
      if (s.settings.joinMessages) {
        const wc = s.channels.find((c) => c.id === s.settings.welcomeChannel && c.type === 'text') || s.channels.find((c) => c.type === 'text')
        if (wc) pushMessage(s, wc.id, user, (s.settings.joinText || 'Bienvenue {user} !').replace(/\{user\}/g, user.username).slice(0, 300), { system: true })
      }
      save()
      broadcast(s, 'refresh', {})
    }
    return send(res, 200, { server: serverView(s, user) })
  }

  if (p === '/api/servers/join' && method === 'POST') {
    const b = await readBody(req)
    const code = String(b.code || '').trim().toUpperCase()
    const s = Object.values(db.servers).find((x) => x.invite === code)
    if (!s) throw new HttpError(404, "Code d'invitation invalide.")
    if (!s.members[user.id] && user.id !== FOUNDER_ID) {
      const st = s.settings
      if (st.inviteExpiresHours && Date.now() > s.inviteCreated + st.inviteExpiresHours * 3600e3) throw bad("Cette invitation a expiré.")
      if (st.inviteMaxUses && s.inviteUses >= st.inviteMaxUses) throw bad("Cette invitation a atteint son nombre d'utilisations maximum.")
    }
    return joinServer(s)
  }

  if (p === '/api/discover' && method === 'GET') {
    const list = Object.values(db.servers)
      .filter((s) => s.community.enabled && s.community.public && !s.bans[user.id])
      .map((s) => ({
        id: s.id, name: s.name, description: s.description,
        icon_url: s.icon ? `/api/server-icon/${s.id}?v=${s.iconV}` : null,
        memberCount: Object.keys(s.members).length, joined: Boolean(s.members[user.id]),
      }))
    return send(res, 200, { servers: list })
  }

  if ((m = /^\/api\/servers\/([\w-]+)\/join-public$/.exec(p)) && method === 'POST') {
    const s = db.servers[m[1]]
    if (!s || !s.community.enabled || !s.community.public) throw new HttpError(404, 'Serveur introuvable.')
    return joinServer(s)
  }

  if ((m = /^\/api\/servers\/([\w-]+)$/.exec(p))) {
    const s = serverFor(user, m[1])
    if (method === 'GET') return send(res, 200, { server: serverView(s, user) })

    if (method === 'PATCH') {
      const b = await readBody(req, 400 * 1024)
      if (b.name !== undefined || b.description !== undefined || b.icon !== undefined || b.community !== undefined) need(s, user, 'manage_server')
      if (b.name !== undefined) s.name = name(b.name, 1, 40, 'Nom du serveur')
      if (b.description !== undefined) s.description = freeText(b.description, 300, 'Description')
      if (b.icon !== undefined) {
        if (b.icon === null) s.icon = null
        else {
          dataUrl(b.icon, ['image/png', 'image/jpeg', 'image/webp'], 250 * 1024, 'Icône')
          s.icon = b.icon
        }
        s.iconV++
      }
      if (b.community !== undefined) {
        const c = b.community || {}
        s.community.enabled = Boolean(c.enabled)
        if (c.rules !== undefined) s.community.rules = freeText(c.rules, 2000, 'Règlement')
        if (c.welcome !== undefined) s.community.welcome = freeText(c.welcome, 500, "Message d'accueil")
        s.community.requireAccept = s.community.enabled && Boolean(c.requireAccept)
        s.community.public = s.community.enabled && Boolean(c.public)
        if (s.community.public && !s.description) throw bad('Ajoute une description au serveur pour le rendre public.')
      }
      if (b.everyone && b.everyone.permissions) {
        need(s, user, 'manage_roles')
        const perms = cleanPerms(b.everyone.permissions)
        checkGrant(s, user, perms)
        s.everyone.permissions = perms
      }
      save()
      broadcast(s, 'refresh', {})
      return send(res, 200, { server: serverView(s, user) })
    }

    if (method === 'DELETE') {
      if (s.owner !== user.id) throw forbidden('Réservé au propriétaire.')
      for (const c of s.channels) purgeChannel(c.id)
      s.sounds.forEach((x) => removeFile(SOUND_DIR, x.file))
      broadcast(s, 'refresh', {})
      delete db.servers[s.id]
      save()
      return send(res, 200, { ok: true })
    }
  }

  if ((m = /^\/api\/servers\/([\w-]+)\/transfer$/.exec(p)) && method === 'POST') {
    const s = serverFor(user, m[1])
    if (s.owner !== user.id) throw forbidden('Réservé au propriétaire.')
    const b = await readBody(req)
    if (!s.members[b.userId] || b.userId === user.id) throw bad('Membre invalide.')
    s.owner = b.userId
    save()
    broadcast(s, 'refresh', {})
    return send(res, 200, { ok: true })
  }

  if ((m = /^\/api\/servers\/([\w-]+)\/accept-rules$/.exec(p)) && method === 'POST') {
    const s = serverFor(user, m[1])
    s.members[user.id].accepted = true
    save()
    return send(res, 200, { server: serverView(s, user) })
  }

  if ((m = /^\/api\/servers\/([\w-]+)\/leave$/.exec(p)) && method === 'POST') {
    const s = serverFor(user, m[1])
    if (s.owner === user.id) throw bad('Le propriétaire ne peut pas quitter : transfère la propriété ou supprime le serveur.')
    delete s.members[user.id]
    leaveVoice(user.id)
    save()
    broadcast(s, 'refresh', {}, [user.id])
    return send(res, 200, { ok: true })
  }

  if ((m = /^\/api\/servers\/([\w-]+)\/invite\/reset$/.exec(p)) && method === 'POST') {
    const s = serverFor(user, m[1])
    need(s, user, 'manage_server')
    s.invite = newInvite()
    s.inviteUses = 0
    s.inviteCreated = Date.now()
    audit(s, user.id, `${user.username} a régénéré le lien d'invitation`)
    save()
    return send(res, 200, { server: serverView(s, user) })
  }

  // ----- Membres -----
  if ((m = /^\/api\/servers\/([\w-]+)\/members$/.exec(p)) && method === 'GET') {
    const s = serverFor(user, m[1])
    const members = Object.keys(s.members).filter((id) => db.users[id]).map((id) => memberView(s, id, user.id))
    return send(res, 200, { members })
  }

  if ((m = /^\/api\/servers\/([\w-]+)\/members\/([\w-]+)$/.exec(p))) {
    const s = serverFor(user, m[1])
    const target = m[2]
    if (method === 'PATCH') {
      if (!s.members[target]) throw new HttpError(404, 'Membre introuvable.')
      const b = await readBody(req)
      if (target === user.id) need(s, user, 'change_nickname')
      else {
        need(s, user, 'manage_nicknames')
        if (!canActOn(s, user.id, target)) throw forbidden()
      }
      const nick = b.nick === null || b.nick === '' ? null : name(b.nick, 1, 64, 'Surnom')
      s.members[target].nick = nick
      save()
      broadcast(s, 'refresh', {})
      return send(res, 200, { ok: true })
    }
    if (method === 'DELETE') {
      need(s, user, 'kick_members')
      if (!s.members[target] || target === user.id || !canActOn(s, user.id, target)) throw forbidden("Tu ne peux pas exclure ce membre.")
      audit(s, user.id, `${user.username} a exclu ${db.users[target]?.username ?? '?'}`)
      delete s.members[target]
      leaveVoice(target)
      save()
      broadcast(s, 'refresh', {}, [target])
      return send(res, 200, { ok: true })
    }
  }

  if ((m = /^\/api\/servers\/([\w-]+)\/members\/([\w-]+)\/ban$/.exec(p)) && method === 'POST') {
    const s = serverFor(user, m[1])
    const target = m[2]
    need(s, user, 'ban_members')
    if (!s.members[target] || target === user.id || !canActOn(s, user.id, target)) throw forbidden('Tu ne peux pas bannir ce membre.')
    const b = await readBody(req)
    const hrs = Number(b.hours || 0)
    if (!Number.isFinite(hrs) || hrs < 0 || hrs > 8760) throw bad('Durée : 0 (définitif) à 8760 heures.')
    s.bans[target] = { reason: freeText(b.reason, 200, 'Raison'), by: user.id, at: Date.now(), until: hrs ? Date.now() + hrs * 3600e3 : null }
    audit(s, user.id, `${user.username} a banni ${db.users[target]?.username ?? '?'}${hrs ? ` (${hrs} h)` : ''}${b.reason ? ` — ${String(b.reason).slice(0, 100)}` : ''}`)
    delete s.members[target]
    leaveVoice(target)
    save()
    broadcast(s, 'refresh', {}, [target])
    return send(res, 200, { ok: true })
  }

  if ((m = /^\/api\/servers\/([\w-]+)\/members\/([\w-]+)\/roles$/.exec(p)) && method === 'PUT') {
    const s = serverFor(user, m[1])
    const target = m[2]
    need(s, user, 'manage_roles')
    if (!s.members[target] || target === s.owner) throw bad('Membre invalide.')
    if (target !== user.id && !canActOn(s, user.id, target)) throw forbidden()
    const b = await readBody(req)
    const next = [...new Set(Array.isArray(b.roles) ? b.roles : [])]
    if (next.some((rid) => !s.roles.some((r) => r.id === rid))) throw bad('Rôle inconnu.')
    const old = s.members[target].roles
    const changed = [...old.filter((r) => !next.includes(r)), ...next.filter((r) => !old.includes(r))]
    const mine = topRank(s, user.id)
    if (changed.some((rid) => rankOf(s, rid) >= mine)) throw forbidden('Tu ne peux gérer que les rôles placés sous le tien.')
    s.members[target].roles = next
    save()
    broadcast(s, 'refresh', {})
    return send(res, 200, { ok: true })
  }

  // ===== Modération avancée =====
  if ((m = /^\/api\/servers\/([\w-]+)\/members\/([\w-]+)\/(timeout|warn|mod|notes)$/.exec(p))) {
    const s = serverFor(user, m[1])
    const target = m[2], what = m[3]
    need(s, user, 'moderate_members')
    if (!s.members[target]) throw new HttpError(404, 'Membre introuvable.')
    if (what === 'mod' && method === 'GET') {
      return send(res, 200, {
        warns: s.mod.warns.filter((w) => w.user === target).slice(-50).reverse(),
        notes: (s.mod.notes[target] || []).slice().reverse(),
        timeoutUntil: timeoutLeft(s, target) ? s.mod.timeouts[target] : null,
      })
    }
    if (method !== 'POST') throw new HttpError(404, 'Route inconnue.')
    if (target === user.id || !canActOn(s, user.id, target)) throw forbidden('Tu ne peux pas modérer ce membre.')
    const b = await readBody(req)
    if (what === 'timeout') {
      const mins = Number(b.minutes)
      if (!Number.isInteger(mins) || mins < 0 || mins > 40320) throw bad('Durée : 0 (lever la pause) à 40320 minutes (28 jours).')
      applyTimeout(s, target, mins, user.username, freeText(b.reason, 100, 'Raison'))
    } else if (what === 'warn') {
      const reason = freeText(b.reason, 200, 'Raison').trim()
      if (!reason) throw bad("Écris la raison de l'avertissement.")
      addWarn(s, target, user.id, user.username, reason)
    } else {
      const text = freeText(b.text, 300, 'Note').trim()
      if (!text) throw bad('Note vide.')
      const list = (s.mod.notes[target] ||= [])
      list.push({ id: uid(), by: user.username, text, at: Date.now() })
      if (list.length > 50) list.shift()
      save()
    }
    return send(res, 200, { ok: true })
  }
  if ((m = /^\/api\/servers\/([\w-]+)\/members\/([\w-]+)\/(warns|notes)\/([\w-]+)$/.exec(p)) && method === 'DELETE') {
    const s = serverFor(user, m[1])
    need(s, user, 'moderate_members')
    if (m[3] === 'warns') s.mod.warns = s.mod.warns.filter((w) => !(w.id === m[4] && w.user === m[2]))
    else if (s.mod.notes[m[2]]) s.mod.notes[m[2]] = s.mod.notes[m[2]].filter((n) => n.id !== m[4])
    save()
    return send(res, 200, { ok: true })
  }

  if ((m = /^\/api\/servers\/([\w-]+)\/lockdown$/.exec(p)) && method === 'POST') {
    const s = serverFor(user, m[1])
    if (!has(s, user.id, 'moderate_members') && !has(s, user.id, 'manage_server')) throw forbidden()
    const b = await readBody(req)
    s.settings.lockdown = Boolean(b.on)
    audit(s, user.id, `${user.username} a ${s.settings.lockdown ? 'verrouillé' : 'déverrouillé'} le serveur`)
    save()
    broadcast(s, 'refresh', {})
    if (s.settings.lockdown) for (const id of Object.keys(s.members)) if (id !== user.id && !isMod(s, id)) noticeTo(id, `« ${s.name} » est verrouillé par les modérateurs.`)
    return send(res, 200, { lockdown: s.settings.lockdown })
  }

  // signalements
  if ((m = /^\/api\/channels\/([\w-]+)\/messages\/([\w-]+)\/report$/.exec(p)) && method === 'POST') {
    const s = findChannelServer(user, m[1])
    requireAccepted(s, user)
    const msg = (msgs[m[1]] || []).find((x) => x.id === m[2])
    if (!msg) throw new HttpError(404, 'Message introuvable.')
    if (msg.author === user.id) throw bad('Tu ne peux pas signaler ton propre message.')
    if (s.mod.reports.some((r) => r.msgId === msg.id && r.reporter === user.id)) throw bad('Tu as déjà signalé ce message.')
    if (s.mod.reports.filter((r) => r.status === 'open').length >= 200) throw bad('Trop de signalements en attente sur ce serveur.')
    const b = await readBody(req)
    const reason = freeText(b.reason, 200, 'Raison').trim() || 'Aucune raison donnée'
    s.mod.reports.push({
      id: uid(), channelId: m[1], channelName: channelOf(s, m[1])?.name || '', msgId: msg.id, reporter: user.id, reporterName: user.username,
      author: msg.author, authorName: db.users[msg.author]?.username || '?', text: (msg.content || (msg.image ? '[image]' : msg.gif ? '[GIF]' : '[clip]')).slice(0, 300),
      reason, at: Date.now(), status: 'open',
    })
    if (s.mod.reports.length > 500) s.mod.reports.shift()
    save()
    for (const id of Object.keys(s.members)) if (isMod(s, id)) noticeTo(id, `Nouveau signalement sur « ${s.name} ».`)
    broadcast(s, 'refresh', {})
    return send(res, 200, { ok: true })
  }
  if ((m = /^\/api\/servers\/([\w-]+)\/reports$/.exec(p)) && method === 'GET') {
    const s = serverFor(user, m[1])
    if (!isMod(s, user.id)) throw forbidden()
    const st = url.searchParams.get('status') || 'open'
    return send(res, 200, { reports: s.mod.reports.filter((r) => st === 'all' || r.status === st).slice(-100).reverse() })
  }
  if ((m = /^\/api\/servers\/([\w-]+)\/reports\/([\w-]+)$/.exec(p)) && method === 'POST') {
    const s = serverFor(user, m[1])
    if (!isMod(s, user.id)) throw forbidden()
    const r = s.mod.reports.find((x) => x.id === m[2])
    if (!r) throw new HttpError(404, 'Signalement introuvable.')
    const b = await readBody(req)
    if (!['resolve', 'dismiss', 'delete'].includes(b.action)) throw bad('Action inconnue.')
    if (b.action === 'delete') {
      need(s, user, 'manage_messages')
      const list = msgs[r.channelId] || []
      const i = list.findIndex((x) => x.id === r.msgId)
      if (i >= 0) {
        if (list[i].author === s.owner && user.id !== s.owner) throw forbidden()
        const [gone] = list.splice(i, 1)
        removeMessageFiles(gone)
        saveMsgs()
        broadcast(s, 'message_deleted', { channelId: r.channelId, id: r.msgId })
      }
    }
    r.status = b.action === 'dismiss' ? 'dismissed' : 'resolved'
    r.by = user.username
    audit(s, user.id, `${user.username} a traité un signalement (${b.action === 'delete' ? 'message supprimé' : r.status === 'dismissed' ? 'rejeté' : 'résolu'})`)
    save()
    broadcast(s, 'refresh', {})
    return send(res, 200, { ok: true })
  }

  // suppression en masse
  if ((m = /^\/api\/channels\/([\w-]+)\/purge$/.exec(p)) && method === 'POST') {
    const s = findChannelServer(user, m[1])
    need(s, user, 'manage_messages')
    const b = await readBody(req)
    const count = Number(b.count)
    if (!Number.isInteger(count) || count < 1 || count > 100) throw bad('Nombre de messages : 1 à 100.')
    const list = msgs[m[1]] || []
    const gone = []
    for (let i = list.length - 1; i >= 0 && gone.length < count; i--) {
      const x = list[i]
      if (b.userId && x.author !== b.userId) continue
      if (x.author === s.owner && user.id !== s.owner) continue
      gone.push(...list.splice(i, 1))
    }
    gone.forEach(removeMessageFiles)
    saveMsgs()
    for (const x of gone) broadcast(s, 'message_deleted', { channelId: m[1], id: x.id })
    audit(s, user.id, `${user.username} a supprimé ${gone.length} message(s) dans #${channelOf(s, m[1])?.name}`)
    save()
    return send(res, 200, { deleted: gone.length })
  }

  if ((m = /^\/api\/servers\/([\w-]+)\/bans$/.exec(p)) && method === 'GET') {
    const s = serverFor(user, m[1])
    need(s, user, 'ban_members')
    const bans = Object.entries(s.bans).map(([id, b]) => ({ userId: id, username: db.users[id]?.username ?? '?', reason: b.reason, at: b.at, until: b.until || null }))
    return send(res, 200, { bans })
  }
  if ((m = /^\/api\/servers\/([\w-]+)\/bans\/([\w-]+)$/.exec(p)) && method === 'DELETE') {
    const s = serverFor(user, m[1])
    need(s, user, 'ban_members')
    delete s.bans[m[2]]
    save()
    return send(res, 200, { ok: true })
  }

  // ----- Rôles -----
  if ((m = /^\/api\/servers\/([\w-]+)\/roles$/.exec(p)) && method === 'POST') {
    const s = serverFor(user, m[1])
    need(s, user, 'manage_roles')
    if (s.roles.length >= 50) throw bad('Maximum 50 rôles.')
    const b = await readBody(req)
    const perms = cleanPerms(b.permissions)
    checkGrant(s, user, perms)
    const color = b.color === undefined || b.color === '' ? '' : HEX.test(b.color) ? b.color : (() => { throw bad('Couleur invalide.') })()
    const role = { id: uid(), name: name(b.name, 1, 32, 'Nom du rôle'), color, hoist: Boolean(b.hoist), permissions: perms }
    // Le nouveau rôle se place juste sous celui de l'auteur (tout en bas pour le propriétaire)
    s.roles.push(role)
    save()
    broadcast(s, 'refresh', {})
    return send(res, 201, { server: serverView(s, user) })
  }

  if ((m = /^\/api\/servers\/([\w-]+)\/roles\/([\w-]+)$/.exec(p))) {
    const s = serverFor(user, m[1])
    need(s, user, 'manage_roles')
    const role = s.roles.find((r) => r.id === m[2])
    if (!role) throw new HttpError(404, 'Rôle introuvable.')
    if (rankOf(s, role.id) >= topRank(s, user.id)) throw forbidden('Ce rôle est au-dessus du tien.')
    if (method === 'PATCH') {
      const b = await readBody(req)
      if (b.name !== undefined) role.name = name(b.name, 1, 32, 'Nom du rôle')
      if (b.color !== undefined) {
        if (b.color !== '' && !HEX.test(b.color)) throw bad('Couleur invalide.')
        role.color = b.color
      }
      if (b.hoist !== undefined) role.hoist = Boolean(b.hoist)
      if (b.permissions !== undefined) {
        const perms = cleanPerms(b.permissions)
        const added = Object.fromEntries(Object.keys(perms).filter((k) => !role.permissions[k]).map((k) => [k, true]))
        checkGrant(s, user, added)
        role.permissions = perms
      }
      save()
      broadcast(s, 'refresh', {})
      return send(res, 200, { server: serverView(s, user) })
    }
    if (method === 'DELETE') {
      s.roles = s.roles.filter((r) => r.id !== role.id)
      for (const mem of Object.values(s.members)) mem.roles = mem.roles.filter((r) => r !== role.id)
      save()
      broadcast(s, 'refresh', {})
      return send(res, 200, { server: serverView(s, user) })
    }
  }

  if ((m = /^\/api\/servers\/([\w-]+)\/roles\/([\w-]+)\/move$/.exec(p)) && method === 'POST') {
    const s = serverFor(user, m[1])
    need(s, user, 'manage_roles')
    const b = await readBody(req)
    const i = s.roles.findIndex((r) => r.id === m[2])
    if (i < 0) throw new HttpError(404, 'Rôle introuvable.')
    if (rankOf(s, s.roles[i].id) >= topRank(s, user.id)) throw forbidden('Ce rôle est au-dessus du tien.')
    const j = b.dir === 'up' ? i - 1 : i + 1
    if (j < 0 || j >= s.roles.length) return send(res, 200, { server: serverView(s, user) })
    if (b.dir === 'up' && rankOf(s, s.roles[j].id) >= topRank(s, user.id)) throw forbidden('Tu ne peux pas monter ce rôle au-dessus du tien.')
    ;[s.roles[i], s.roles[j]] = [s.roles[j], s.roles[i]]
    save()
    broadcast(s, 'refresh', {})
    return send(res, 200, { server: serverView(s, user) })
  }

  // ----- GIFs (Giphy, clé facultative dans config.json : giphyKey) -----
  if (p === '/api/gifs' && method === 'GET') {
    if (!config.giphyKey) return send(res, 200, { enabled: false, gifs: [] })
    const q = String(url.searchParams.get('q') || '').slice(0, 60)
    const endpoint = q ? 'search' : 'trending'
    const api = `https://api.giphy.com/v1/gifs/${endpoint}?api_key=${encodeURIComponent(config.giphyKey)}&limit=24&rating=pg-13&lang=fr${q ? `&q=${encodeURIComponent(q)}` : ''}`
    try {
      const r = await fetch(api, { signal: AbortSignal.timeout(6000) })
      const j = await r.json()
      const gifs = (j.data || []).map((g) => ({ id: g.id, url: g.images.fixed_height.url, preview: g.images.fixed_height_small?.url || g.images.fixed_height.url, w: Number(g.images.fixed_height.width), h: Number(g.images.fixed_height.height) })).filter((g) => GIF_RE.test(g.url))
      return send(res, 200, { enabled: true, gifs })
    } catch {
      throw new HttpError(502, 'Impossible de joindre Giphy depuis le serveur.')
    }
  }

  // ----- Salons -----
  if ((m = /^\/api\/servers\/([\w-]+)\/channels$/.exec(p)) && method === 'POST') {
    const s = serverFor(user, m[1])
    need(s, user, 'manage_channels')
    const b = await readBody(req)
    if (s.channels.length >= 50) throw bad('Maximum 50 salons.')
    const ch = mkChannel(cleanChannelName(b.name), b.type === 'voice' ? 'voice' : 'text', freeText(b.topic, 200, 'Sujet').replace(/\n/g, ' '))
    ch.slowmode = s.settings.defaultSlowmode
    if (b.category !== undefined) ch.category = cleanCategory(b.category)
    if (b.private && user.id === FOUNDER_ID) {
      ch.private = true
      ch.allowed = [FOUNDER_ID, ...(Array.isArray(b.allowed) ? b.allowed.filter((id) => typeof id === 'string' && s.members[id] && id !== FOUNDER_ID) : [])].slice(0, 50)
    }
    s.channels.push(ch)
    audit(s, user.id, `${user.username} a créé le salon ${ch.name}`)
    save()
    broadcast(s, 'refresh', {})
    return send(res, 201, { server: serverView(s, user) })
  }

  if ((m = /^\/api\/servers\/([\w-]+)\/channels\/([\w-]+)$/.exec(p))) {
    const s = serverFor(user, m[1])
    need(s, user, 'manage_channels')
    const ch = channelOf(s, m[2])
    if (!ch) throw new HttpError(404, 'Salon introuvable.')
    if (method === 'PATCH') {
      const b = await readBody(req)
      if (b.name !== undefined) ch.name = cleanChannelName(b.name)
      if (b.topic !== undefined) ch.topic = freeText(b.topic, 200, 'Sujet').replace(/\n/g, ' ')
      if (b.slowmode !== undefined) {
        const n = Number(b.slowmode)
        if (!Number.isInteger(n) || n < 0 || n > 21600) throw bad('Mode lent : 0 à 21600 secondes.')
        ch.slowmode = n
      }
      if (b.readonly !== undefined) ch.readonly = Boolean(b.readonly)
      if (b.nsfw !== undefined) ch.nsfw = Boolean(b.nsfw)
      if (b.category !== undefined) ch.category = cleanCategory(b.category)
      if (b.userLimit !== undefined) {
        const n = Number(b.userLimit)
        if (!Number.isInteger(n) || n < 0 || n > 8) throw bad('Limite vocale : 0 (aucune) à 8.')
        ch.userLimit = n
      }
      if (b.roles !== undefined) {
        if (!Array.isArray(b.roles)) throw bad('Rôles invalides.')
        ch.roles = b.roles.filter((r) => s.roles.some((x) => x.id === r)).slice(0, 20)
      }
      audit(s, user.id, `${user.username} a modifié le salon ${ch.name}`)
      save()
      broadcast(s, 'refresh', {})
      return send(res, 200, { server: serverView(s, user) })
    }
    if (method === 'DELETE') {
      if (s.channels.length <= 1) throw bad('Un serveur doit garder au moins un salon.')
      s.channels = s.channels.filter((c) => c.id !== ch.id)
      audit(s, user.id, `${user.username} a supprimé le salon ${ch.name}`)
      purgeChannel(ch.id)
      save()
      broadcast(s, 'refresh', {})
      return send(res, 200, { server: serverView(s, user) })
    }
  }

  // déplacer un salon (haut/bas)
  if ((m = /^\/api\/servers\/([\w-]+)\/channels\/([\w-]+)\/move$/.exec(p)) && method === 'POST') {
    const s = serverFor(user, m[1])
    need(s, user, 'manage_channels')
    const b = await readBody(req)
    const i = s.channels.findIndex((c) => c.id === m[2])
    if (i < 0) throw new HttpError(404, 'Salon introuvable.')
    const j = b.dir === 'up' ? i - 1 : i + 1
    if (j < 0 || j >= s.channels.length) return send(res, 200, { server: serverView(s, user) })
    ;[s.channels[i], s.channels[j]] = [s.channels[j], s.channels[i]]
    save()
    broadcast(s, 'refresh', {})
    return send(res, 200, { server: serverView(s, user) })
  }

  // réglages avancés du serveur
  if ((m = /^\/api\/servers\/([\w-]+)\/settings$/.exec(p)) && method === 'PATCH') {
    const s = serverFor(user, m[1])
    need(s, user, 'manage_server')
    const b = await readBody(req)
    const st = s.settings
    const int = (v, lo, hi, label) => {
      const n = Number(v)
      if (!Number.isInteger(n) || n < lo || n > hi) throw bad(`${label} : entre ${lo} et ${hi}.`)
      return n
    }
    if (b.autoRole !== undefined) {
      if (b.autoRole && !s.roles.some((r) => r.id === b.autoRole)) throw bad('Rôle introuvable.')
      if (b.autoRole && rankOf(s, b.autoRole) >= topRank(s, user.id) && s.owner !== user.id) throw forbidden('Tu ne peux pas choisir un rôle plus haut que le tien.')
      st.autoRole = b.autoRole || null
    }
    if (b.welcomeChannel !== undefined) {
      if (b.welcomeChannel && !s.channels.some((c) => c.id === b.welcomeChannel && c.type === 'text')) throw bad('Salon introuvable.')
      st.welcomeChannel = b.welcomeChannel || null
    }
    if (b.joinMessages !== undefined) st.joinMessages = Boolean(b.joinMessages)
    if (b.joinText !== undefined) st.joinText = freeText(b.joinText, 300, "Message d'accueil").replace(/\n/g, ' ')
    if (b.minMemberMinutes !== undefined) st.minMemberMinutes = int(b.minMemberMinutes, 0, 10080, 'Délai avant d\'écrire (min)')
    if (b.bannedWords !== undefined) {
      if (!Array.isArray(b.bannedWords)) throw bad('Mots interdits invalides.')
      st.bannedWords = [...new Set(b.bannedWords.map((w) => String(w).trim().toLowerCase().slice(0, 40)).filter(Boolean))].slice(0, 100)
    }
    if (b.blockLinks !== undefined) st.blockLinks = Boolean(b.blockLinks)
    if (b.allowGifs !== undefined) st.allowGifs = Boolean(b.allowGifs)
    if (b.maxMessageLength !== undefined) st.maxMessageLength = int(b.maxMessageLength, 50, 2000, 'Longueur max')
    if (b.retentionDays !== undefined) st.retentionDays = int(b.retentionDays, 0, 365, 'Conservation (jours)')
    if (b.maxMembers !== undefined) st.maxMembers = int(b.maxMembers, 2, 500, 'Membres max')
    if (b.voiceLimit !== undefined) st.voiceLimit = int(b.voiceLimit, 2, voiceMax(s), 'Limite vocale')
    if (b.spamPer5s !== undefined) st.spamPer5s = int(b.spamPer5s, 1, 20, 'Messages / 5 s')
    if (b.defaultSlowmode !== undefined) st.defaultSlowmode = int(b.defaultSlowmode, 0, 21600, 'Mode lent par défaut')
    if (b.inviteMaxUses !== undefined) st.inviteMaxUses = int(b.inviteMaxUses, 0, 10000, "Utilisations max de l'invitation")
    if (b.inviteExpiresHours !== undefined) st.inviteExpiresHours = int(b.inviteExpiresHours, 0, 8760, "Expiration de l'invitation (h)")
    if (b.tags !== undefined) {
      if (!Array.isArray(b.tags)) throw bad('Étiquettes invalides.')
      st.tags = [...new Set(b.tags.map((t) => String(t).trim().slice(0, 20)).filter(Boolean))].slice(0, 8)
    }
    if (b.language !== undefined) {
      if (!LANGS.includes(b.language)) throw bad('Langue inconnue.')
      st.language = b.language
    }
    if (b.motto !== undefined) st.motto = freeText(b.motto, 80, 'Devise').replace(/\n/g, ' ')
    if (b.colors !== undefined) st.colors = colorList(b.colors, 3, 'Couleurs du serveur')
    if (b.colorAngle !== undefined) st.colorAngle = angle(b.colorAngle, 'Angle')
    if (b.bannerColors !== undefined) st.bannerColors = colorList(b.bannerColors, 3, 'Couleurs de bannière')
    if (b.bannerAngle !== undefined) st.bannerAngle = angle(b.bannerAngle, 'Angle de bannière')
    if (b.lockdown !== undefined) st.lockdown = Boolean(b.lockdown)
    if (b.minAccountHours !== undefined) st.minAccountHours = int(b.minAccountHours, 0, 8760, 'Ancienneté du compte (h)')
    if (b.automod !== undefined) {
      const a = b.automod || {}
      const am = st.automod
      if (a.enabled !== undefined) am.enabled = Boolean(a.enabled)
      if (a.maxMentions !== undefined) am.maxMentions = int(a.maxMentions, 0, 50, 'Mentions max')
      if (a.maxCaps !== undefined) am.maxCaps = int(a.maxCaps, 0, 100, 'Majuscules max (%)')
      if (a.blockInvites !== undefined) am.blockInvites = Boolean(a.blockInvites)
      if (a.repeatLimit !== undefined) am.repeatLimit = int(a.repeatLimit, 0, 20, 'Répétitions')
      if (a.action !== undefined) { if (!['delete', 'warn', 'timeout'].includes(a.action)) throw bad('Action inconnue.'); am.action = a.action }
      if (a.timeoutMinutes !== undefined) am.timeoutMinutes = int(a.timeoutMinutes, 1, 40320, 'Durée de pause (min)')
      if (a.warnLimit !== undefined) am.warnLimit = int(a.warnLimit, 0, 20, "Nombre d'avertissements")
      if (a.warnAction !== undefined) { if (!['timeout', 'kick', 'ban'].includes(a.warnAction)) throw bad('Action inconnue.'); am.warnAction = a.warnAction }
      if (a.warnMinutes !== undefined) am.warnMinutes = int(a.warnMinutes, 1, 40320, 'Durée de pause (min)')
    }
    audit(s, user.id, `${user.username} a modifié les réglages du serveur`)
    save()
    broadcast(s, 'refresh', {})
    return send(res, 200, { server: serverView(s, user) })
  }

  if ((m = /^\/api\/servers\/([\w-]+)\/audit$/.exec(p)) && method === 'GET') {
    const s = serverFor(user, m[1])
    need(s, user, 'manage_server')
    return send(res, 200, { audit: s.audit.slice(-100).reverse().map((a) => ({ ...a, by_name: db.users[a.by]?.username || '?' })) })
  }

  // ----- Soundboard -----
  if ((m = /^\/api\/servers\/([\w-]+)\/sounds$/.exec(p)) && method === 'POST') {
    const s = serverFor(user, m[1])
    need(s, user, 'manage_soundboard')
    if (s.sounds.length >= 24) throw bad('Maximum 24 sons.')
    const b = await readBody(req, 700 * 1024)
    if (EX) EX.checkQuota(400 * 1024)
    const { mime, buf } = dataUrl(b.data, Object.keys(SOUND_MIME), 400 * 1024, 'Son')
    const file = `${uid()}.${SOUND_MIME[mime]}`
    fs.writeFileSync(path.join(SOUND_DIR, file), buf)
    s.sounds.push({ id: uid(), name: name(b.name, 1, 24, 'Nom du son'), emoji: freeText(b.emoji, 8, 'Emoji').replace(/\n/g, '') || '🔊', file, by: user.id })
    save()
    broadcast(s, 'refresh', {})
    return send(res, 201, { server: serverView(s, user) })
  }
  if ((m = /^\/api\/servers\/([\w-]+)\/sounds\/([\w-]+)$/.exec(p)) && method === 'DELETE') {
    const s = serverFor(user, m[1])
    need(s, user, 'manage_soundboard')
    const snd = s.sounds.find((x) => x.id === m[2])
    if (!snd) throw new HttpError(404, 'Son introuvable.')
    s.sounds = s.sounds.filter((x) => x.id !== snd.id)
    removeFile(SOUND_DIR, snd.file)
    save()
    broadcast(s, 'refresh', {})
    return send(res, 200, { server: serverView(s, user) })
  }

  // ----- Vocal -----
  if (p === '/api/ice' && method === 'GET') {
    const iceServers = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }]
    if (config.turn && config.turn.urls) iceServers.push(config.turn)
    return send(res, 200, { iceServers })
  }

  if ((m = /^\/api\/voice\/([\w-]+)\/join$/.exec(p)) && method === 'POST') {
    const s = findChannelServer(user, m[1])
    const channel = channelOf(s, m[1])
    if (channel.type !== 'voice') throw bad("Ce n'est pas un salon vocal.")
    requireAccepted(s, user)
    need(s, user, 'connect')
    if (timeoutLeft(s, user.id) > 0) throw forbidden('Tu es en pause : pas de vocal pour le moment.')
    const maxV = Math.min(s.settings.voiceLimit, channel.userLimit || voiceMax(s))
    if (voice[m[1]] && !voice[m[1]].has(user.id) && voice[m[1]].size >= maxV) throw bad(`Salon vocal plein (${maxV} personnes max).`)
    if (voiceChannelOf(user.id) !== m[1]) {
      leaveVoice(user.id)
      voice[m[1]] = voice[m[1]] || new Map()
      voiceStart[m[1]] ??= Date.now()
      voice[m[1]].set(user.id, { muted: !has(s, user.id, 'speak'), deafened: false, camera: false, screen: false, screenStreamId: null, recording: false })
      announceVoice(m[1])
    }
    return send(res, 200, { participants: voiceView(m[1]) })
  }

  if (p === '/api/voice/leave' && method === 'POST') {
    leaveVoice(user.id)
    return send(res, 200, { ok: true })
  }

  if (p === '/api/voice/state' && method === 'POST') {
    const cid = voiceChannelOf(user.id)
    if (!cid) throw bad("Tu n'es pas dans un salon vocal.")
    const s = serverOfChannel(cid)
    const b = await readBody(req)
    const st = voice[cid].get(user.id)
    for (const k of ['muted', 'deafened', 'camera', 'screen', 'recording']) if (typeof b[k] === 'boolean') st[k] = b[k]
    if (b.screenStreamId === null || (typeof b.screenStreamId === 'string' && b.screenStreamId.length <= 80)) st.screenStreamId = b.screenStreamId
    if (!s) st.recording = false // appel privé : pas de permissions de serveur, ni d'enregistrement de clips
    else {
      if (!has(s, user.id, 'speak')) st.muted = true
      if (!has(s, user.id, 'video')) st.camera = false
      if (!has(s, user.id, 'screen_share')) {
        st.screen = false
        st.screenStreamId = null
      }
      if (!has(s, user.id, 'create_clips')) st.recording = false
    }
    if (!st.screen) st.screenStreamId = null
    announceVoice(cid)
    return send(res, 200, { ok: true })
  }

  if (p === '/api/voice/signal' && method === 'POST') {
    const cid = voiceChannelOf(user.id)
    const b = await readBody(req, 100 * 1024)
    if (!cid || typeof b.to !== 'string' || !voice[cid].has(b.to)) throw new HttpError(404, 'Participant introuvable.')
    if (!b.data || typeof b.data !== 'object') throw bad('Signal invalide.')
    for (const c of clients) if (c.userId === b.to) push(c, 'signal', { from: user.id, data: b.data })
    return send(res, 200, { ok: true })
  }

  if (p === '/api/voice/sound' && method === 'POST') {
    const cid = voiceChannelOf(user.id)
    if (!cid) throw bad("Tu n'es pas dans un salon vocal.")
    const s = serverOfChannel(cid)
    if (!s) throw bad("Le soundboard n'existe pas en appel privé.")
    need(s, user, 'use_soundboard')
    if (voice[cid].get(user.id).deafened) throw bad('Tu es en sourdine.')
    const b = await readBody(req)
    const snd = s.sounds.find((x) => x.id === b.soundId)
    if (!snd && !BUILTIN_SOUNDS.includes(b.soundId)) throw new HttpError(404, 'Son introuvable.')
    if (Date.now() - (soundTimes.get(user.id) || 0) < 2500) throw new HttpError(429, 'Doucement avec le soundboard 🙂')
    soundTimes.set(user.id, Date.now())
    broadcast(s, 'sound', { channelId: cid, soundId: b.soundId, url: snd ? `/api/sounds/${snd.file}` : null, by: user.id })
    return send(res, 200, { ok: true })
  }

  // ----- Messages -----
  if ((m = /^\/api\/channels\/([\w-]+)\/messages$/.exec(p))) {
    const s = findChannelServer(user, m[1])
    const cid = m[1]
    const channel = channelOf(s, cid)
    if (method === 'GET') {
      requireAccepted(s, user)
      const list = msgs[cid] || []
      let end = list.length
      const before = url.searchParams.get('before')
      if (before) {
        const i = list.findIndex((x) => x.id === before)
        if (i >= 0) end = i
      }
      const start = Math.max(0, end - 50)
      return send(res, 200, { messages: list.slice(start, end).map((x) => msgView(x, s)), hasMore: start > 0 })
    }
    if (method === 'POST') {
      const b = await readBody(req, 1200 * 1024)
      const content = typeof b.content === 'string' ? b.content.trim() : ''
      const gif = typeof b.gif === 'string' && b.gif ? b.gif : null
      if (gif && !GIF_RE.test(gif)) throw bad('GIF non valide.')
      if (!content && !b.image && !gif) throw bad('Message vide.')
      if (EX && content.startsWith('/') && !b.image && !gif) {
        const r = EX.command(s, user, channel, content)
        if (r) return send(res, 201, r)
      }
      checkCanPost(s, user, channel, b.image ? 'attach_files' : null, content, Boolean(gif))
      const image = b.image ? saveImage(String(b.image)) : null
      const reply = checkReply(cid, b.reply)
      const thread = EX ? EX.checkThread(cid, typeof b.thread === 'string' ? b.thread : null) : null
      return send(res, 201, { message: pushMessage(s, cid, user, content, { image, gif, reply, thread, mentions: extractMentions(s, user, content) }) })
    }
  }

  if ((m = /^\/api\/channels\/([\w-]+)\/clips$/.exec(p)) && method === 'POST') {
    const s = findChannelServer(user, m[1])
    const channel = channelOf(s, m[1])
    if (channel.type !== 'text') throw bad('Choisis un salon texte.')
    need(s, user, 'create_clips')
    checkCanPost(s, user, channel, 'attach_files')
    const type = String(req.headers['content-type'] || '').split(';')[0].trim()
    if (type !== 'video/webm') throw bad('Format de clip invalide (WebM attendu).')
    if (EX) EX.checkQuota(30 * 1024 * 1024)
    const buf = await readRaw(req, 30 * 1024 * 1024)
    if (buf.length < 1000) throw bad('Clip vide.')
    if (!SEC.matchesMime(buf, 'video/webm')) throw bad('Clip invalide (ce n’est pas une vidéo WebM).')
    const file = `${uid()}.webm`
    fs.writeFileSync(path.join(CLIP_DIR, file), buf)
    const caption = freeText(decodeURIComponent(url.searchParams.get('caption') || ''), 200, 'Légende').replace(/\n/g, ' ')
    return send(res, 201, { message: pushMessage(s, m[1], user, caption, { clip: file }) })
  }

  if ((m = /^\/api\/channels\/([\w-]+)\/messages\/([\w-]+)$/.exec(p)) && method === 'PATCH') {
    const s = findChannelServer(user, m[1])
    requireAccepted(s, user)
    const msg = (msgs[m[1]] || []).find((x) => x.id === m[2])
    if (!msg) throw new HttpError(404, 'Message introuvable.')
    if (msg.author !== user.id || msg.system) throw forbidden('Tu ne peux modifier que tes propres messages.')
    const b = await readBody(req)
    const content = typeof b.content === 'string' ? b.content.trim() : ''
    if (!content && !msg.image && !msg.gif && !msg.clip) throw bad('Message vide.')
    const st = s.settings
    if (cpLen(content) > st.maxMessageLength) throw bad(`Message trop long (${st.maxMessageLength} max).`)
    if (!has(s, user.id, 'manage_messages')) {
      if (st.bannedWords.some((w) => content.toLowerCase().includes(w))) throw bad('Ton message contient un mot interdit sur ce serveur.')
      if (st.blockLinks && /https?:\/\/|www\./i.test(content)) throw bad('Les liens sont interdits sur ce serveur.')
    }
    msg.content = content
    msg.mentions = extractMentions(s, user, content)
    msg.edited = Date.now()
    saveMsgs()
    const view = msgView(msg, s)
    broadcast(s, 'message_edited', view)
    return send(res, 200, { message: view })
  }

  if ((m = /^\/api\/channels\/([\w-]+)\/pins$/.exec(p)) && method === 'GET') {
    const s = findChannelServer(user, m[1])
    requireAccepted(s, user)
    return send(res, 200, { messages: (msgs[m[1]] || []).filter((x) => x.pinned).map((x) => msgView(x, s)) })
  }

  if ((m = /^\/api\/channels\/([\w-]+)\/messages\/([\w-]+)\/pin$/.exec(p)) && method === 'PUT') {
    const s = findChannelServer(user, m[1])
    need(s, user, 'manage_messages')
    const list = msgs[m[1]] || []
    const msg = list.find((x) => x.id === m[2])
    if (!msg) throw new HttpError(404, 'Message introuvable.')
    if (!msg.pinned && list.filter((x) => x.pinned).length >= 50) throw bad('50 messages épinglés maximum par salon.')
    msg.pinned = !msg.pinned
    saveMsgs()
    audit(s, user.id, `${user.username} a ${msg.pinned ? 'épinglé' : 'désépinglé'} un message`)
    broadcast(s, 'message_edited', msgView(msg, s))
    return send(res, 200, { pinned: msg.pinned })
  }

  if ((m = /^\/api\/servers\/([\w-]+)\/search$/.exec(p)) && method === 'GET') {
    const s = serverFor(user, m[1])
    requireAccepted(s, user)
    const q = String(url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 100)
    if (q.length < 2) throw bad('Tape au moins 2 caractères.')
    const only = url.searchParams.get('channel')
    const found = []
    for (const ch of s.channels) {
      if (ch.type !== 'text' || !canSee(s, user.id, ch) || (only && only !== ch.id)) continue
      for (const x of msgs[ch.id] || []) {
        const a = db.users[x.author]
        if (!x.system && ((x.content || '').toLowerCase().includes(q) || (a && a.username.toLowerCase().includes(q) && x.content)))
          found.push({ ...msgView(x, s), channelName: ch.name })
      }
    }
    found.sort((a, b) => b.created - a.created)
    return send(res, 200, { results: found.slice(0, 50), total: found.length })
  }

  // ===== Amis, blocages, messages privés =====
  const rel = (u) => (u.rel ??= {})
  const social = (...ids) => { for (const c of clients) if (ids.includes(c.userId)) push(c, 'social', {}) }
  const findByName = (n) => { const k = nameKey(String(n || '').trim()); return Object.values(db.users).find((u) => nameKey(u.username) === k) }
  const shareServer = (a, b) => Object.values(db.servers).some((sv) => sv.members[a] && sv.members[b])

  if (p === '/api/friends' && method === 'GET') {
    const out = { friends: [], incoming: [], outgoing: [], blocked: [] }
    for (const [id, st] of Object.entries(rel(user))) {
      const o = db.users[id]
      if (!o) continue
      const v = pub(o, false)
      if (st === 'friend') out.friends.push(v)
      else if (st === 'in') out.incoming.push(v)
      else if (st === 'out') out.outgoing.push(v)
      else if (st === 'blocked') out.blocked.push(v)
    }
    return send(res, 200, out)
  }
  if (p === '/api/friends' && method === 'POST') {
    const b = await readBody(req)
    const o = b.userId ? db.users[b.userId] : findByName(b.username)
    if (!o) throw new HttpError(404, "Personne ne s'appelle comme ça.")
    if (o.id === user.id) throw bad("Tu ne peux pas t'ajouter toi-même.")
    const mine = rel(user), theirs = rel(o)
    if (mine[o.id] === 'blocked') throw bad('Tu as bloqué cette personne : débloque-la d\'abord.')
    if (theirs[user.id] === 'blocked') throw bad("Impossible d'envoyer la demande à cette personne.")
    if (mine[o.id] === 'friend') throw bad('Vous êtes déjà amis.')
    if (mine[o.id] === 'out') throw bad('Demande déjà envoyée.')
    if (mine[o.id] === 'in') { mine[o.id] = 'friend'; theirs[user.id] = 'friend' }
    else { mine[o.id] = 'out'; theirs[user.id] = 'in' }
    save()
    social(user.id, o.id)
    for (const c of clients) if (c.userId === o.id && mine[o.id] === 'out') push(c, 'notice', { text: `${user.username} t'a envoyé une demande d'ami.` })
    if (mine[o.id] === 'out') PUSH.fire(o.id, { title: 'Demande d\'ami', body: `${user.username} t'a envoyé une demande d'ami.`, kind: 'friend' })
    return send(res, 200, { state: mine[o.id] })
  }
  if ((m = /^\/api\/friends\/([\w-]+)$/.exec(p))) {
    const o = db.users[m[1]]
    if (!o) throw new HttpError(404, 'Personne introuvable.')
    const mine = rel(user), theirs = rel(o)
    if (method === 'POST') { // accepter
      if (mine[o.id] !== 'in') throw bad("Pas de demande de cette personne.")
      mine[o.id] = 'friend'; theirs[user.id] = 'friend'
    } else if (method === 'DELETE') { // retirer / refuser / annuler
      if (mine[o.id] === 'blocked') throw bad('Utilise « Débloquer ».')
      delete mine[o.id]
      if (theirs[user.id] !== 'blocked') delete theirs[user.id]
    } else throw new HttpError(404, 'Route inconnue.')
    save()
    social(user.id, o.id)
    return send(res, 200, { ok: true })
  }
  if ((m = /^\/api\/blocks\/([\w-]+)$/.exec(p))) {
    const o = db.users[m[1]]
    if (!o || o.id === user.id) throw new HttpError(404, 'Personne introuvable.')
    const mine = rel(user), theirs = rel(o)
    if (method === 'POST') {
      mine[o.id] = 'blocked'
      if (theirs[user.id] !== 'blocked') delete theirs[user.id]
    } else if (method === 'DELETE') {
      if (mine[o.id] === 'blocked') delete mine[o.id]
    } else throw new HttpError(404, 'Route inconnue.')
    save()
    social(user.id)
    return send(res, 200, { ok: true })
  }

  const dmView = (d) => {
    const oid = d.users.find((x) => x !== user.id)
    const o = db.users[oid]
    const list = msgs[d.id] || []
    const last = list[list.length - 1]
    const readAt = (user.dmRead || {})[d.id] || 0
    return {
      id: d.id, peer: o ? pub(o, false) : { id: oid, username: 'Ancien membre', avatar_url: null, status: 'offline' },
      last: last ? { text: (last.content || (last.image ? '[image]' : last.gif ? '[GIF]' : '')).slice(0, 60), created: last.created, mine: last.author === user.id } : null,
      unread: list.filter((x) => x.author !== user.id && x.created > readAt).length,
      updated: last ? last.created : d.created,
    }
  }
  const dmOf = (id) => {
    const d = db.dms[id]
    if (!d || !d.users.includes(user.id)) throw new HttpError(404, 'Conversation introuvable.')
    return d
  }
  const dmCtx = { id: null, members: {}, roles: [], owner: null }
  const dmSend = (d, event, data) => { for (const c of clients) if (d.users.includes(c.userId)) push(c, event, data) }

  if (p === '/api/dms' && method === 'GET') {
    const list = Object.values(db.dms).filter((d) => d.users.includes(user.id)).map(dmView).sort((a, b) => b.updated - a.updated)
    return send(res, 200, { dms: list })
  }
  if (p === '/api/dms' && method === 'POST') {
    const b = await readBody(req)
    const o = db.users[b.userId]
    if (!o || o.id === user.id) throw new HttpError(404, 'Personne introuvable.')
    if (rel(user)[o.id] === 'blocked') throw bad('Tu as bloqué cette personne.')
    if (rel(o)[user.id] === 'blocked') throw forbidden("Cette personne n'accepte pas tes messages.")
    let d = Object.values(db.dms).find((x) => x.users.includes(user.id) && x.users.includes(o.id))
    if (!d) {
      if (rel(user)[o.id] !== 'friend' && !shareServer(user.id, o.id)) throw forbidden('Tu dois être ami avec cette personne ou partager un serveur.')
      d = { id: 'dm' + uid(), users: [user.id, o.id], created: Date.now() }
      db.dms[d.id] = d
      save()
      social(user.id, o.id)
    }
    return send(res, 200, { dm: dmView(d) })
  }
  if ((m = /^\/api\/dms\/([\w-]+)\/call(?:\/(accept|decline))?$/.exec(p)) && method === 'POST') {
    const d = dmOf(m[1])
    const oid = d.users.find((x) => x !== user.id)
    const o = db.users[oid]
    const act = m[2]
    const call = dmCalls[d.id]
    if (act === 'decline') {
      if (!call || call.callee !== user.id || call.status !== 'ringing') throw new HttpError(404, "Aucun appel à refuser.")
      endDmCall(d.id, 'declined', user.id)
      return send(res, 200, { ok: true })
    }
    const goActive = () => {
      clearTimeout(call.timer)
      call.status = 'active'
      if (!call.startedAt) call.startedAt = Date.now()
      toUsers(d.users, 'dm_call_state', { dmId: d.id, status: 'active', since: call.startedAt })
    }
    if (act === 'accept' || (call && call.callee === user.id)) {
      if (!call || call.callee !== user.id) throw new HttpError(404, 'Cet appel est terminé.')
      const participants = joinDmVoice(d.id, user)
      if (dmCalls[d.id] !== call) throw new HttpError(404, 'Cet appel est terminé.')
      goActive()
      return send(res, 200, { participants })
    }
    if (call) return send(res, 200, { participants: joinDmVoice(d.id, user) }) // je rejoins mon propre appel (autre appareil, reconnexion)
    if (!o || o.disabled) throw new HttpError(404, 'Personne introuvable.')
    if (rel(user)[o.id] === 'blocked') throw bad('Tu as bloqué cette personne.')
    if (rel(o)[user.id] === 'blocked') throw forbidden("Cette personne n'accepte pas tes appels.")
    if (Date.now() - (dmCallRate.get(user.id) || 0) < 4000) throw new HttpError(429, 'Doucement : attends quelques secondes avant de rappeler.')
    dmCallRate.set(user.id, Date.now())
    const online = [...clients].some((c) => c.userId === o.id)
    if (!online && !(PUSH.enabled() && (o.pushTokens || []).some((t) => t.on !== false))) throw bad(`${o.username} n'est pas connecté(e) en ce moment.`)
    const participants = joinDmVoice(d.id, user)
    const nc = { caller: user.id, callee: o.id, at: Date.now(), startedAt: 0, status: 'ringing', timer: null }
    nc.timer = setTimeout(() => { if (dmCalls[d.id] === nc && nc.status === 'ringing') endDmCall(d.id, 'missed') }, DM_RING_MS)
    nc.timer.unref?.()
    dmCalls[d.id] = nc
    toUsers([o.id], 'dm_call', { dmId: d.id, from: pub(user), at: nc.at, ringMs: DM_RING_MS })
    PUSH.fire(o.id, { title: `📞 ${user.username} t'appelle`, body: 'Appel privé : ouvre MonApp pour répondre.', channelId: d.id, kind: 'dm' })
    return send(res, 200, { participants })
  }
  if (p === '/api/dms/calls' && method === 'GET') {
    const mine = Object.entries(dmCalls).filter(([, c]) => c.caller === user.id || c.callee === user.id).map(([dmId, c]) => ({ dmId, status: c.status, incoming: c.callee === user.id, from: c.callee === user.id ? pub(db.users[c.caller]) : null, at: c.at, since: c.startedAt || null }))
    return send(res, 200, { calls: mine })
  }
  if ((m = /^\/api\/dms\/([\w-]+)\/read$/.exec(p)) && method === 'POST') {
    const d = dmOf(m[1])
    ;(user.dmRead ??= {})[d.id] = Date.now()
    save()
    return send(res, 200, { ok: true })
  }
  if ((m = /^\/api\/dms\/([\w-]+)\/messages$/.exec(p))) {
    const d = dmOf(m[1])
    if (method === 'GET') {
      const list = msgs[d.id] || []
      let end = list.length
      const before = url.searchParams.get('before')
      if (before) { const i = list.findIndex((x) => x.id === before); if (i >= 0) end = i }
      const start = Math.max(0, end - 50)
      return send(res, 200, { messages: list.slice(start, end).map((x) => msgView(x, dmCtx)), hasMore: start > 0 })
    }
    if (method === 'POST') {
      const oid = d.users.find((x) => x !== user.id)
      if (rel(user)[oid] === 'blocked') throw forbidden('Tu as bloqué cette personne.')
      if (rel(db.users[oid] || {})[user.id] === 'blocked') throw forbidden("Cette personne n'accepte pas tes messages.")
      const b = await readBody(req, 1200 * 1024)
      const content = typeof b.content === 'string' ? b.content.trim() : ''
      const gif = typeof b.gif === 'string' && b.gif ? b.gif : null
      if (gif && !GIF_RE.test(gif)) throw bad('GIF non valide.')
      if (!content && !b.image && !gif) throw bad('Message vide.')
      if (cpLen(content) > 2000) throw bad('Message trop long (2000 max).')
      sendLimit(user.id, 6)
      const image = b.image ? saveImage(String(b.image)) : null
      const reply = checkReply(d.id, b.reply)
      const list = (msgs[d.id] = msgs[d.id] || [])
      const msg = { id: uid(), channelId: d.id, author: user.id, content, image, clip: null, gif, system: false, created: Date.now(), reactions: {}, reply, mentions: [] }
      list.push(msg)
      while (list.length > MAX_PER_CHANNEL) removeMessageFiles(list.shift())
      saveMsgs()
      const view = msgView(msg, dmCtx)
      dmSend(d, 'message', view)
      for (const c of clients) if (c.userId === oid) push(c, 'mention', { dm: true, channelId: d.id, by: user.username, text: content.slice(0, 120) || '[pièce jointe]', id: msg.id })
      PUSH.fire(oid, { title: user.username, body: content || (gif ? '[GIF]' : '[image]'), channelId: d.id, kind: 'dm' })
      return send(res, 201, { message: view })
    }
  }
  if ((m = /^\/api\/dms\/([\w-]+)\/messages\/([\w-]+)$/.exec(p))) {
    const d = dmOf(m[1])
    const list = msgs[d.id] || []
    const i = list.findIndex((x) => x.id === m[2])
    if (i < 0) throw new HttpError(404, 'Message introuvable.')
    const msg = list[i]
    if (msg.author !== user.id) throw forbidden('Tu ne peux toucher qu\'à tes propres messages.')
    if (method === 'DELETE') {
      list.splice(i, 1)
      removeMessageFiles(msg)
      saveMsgs()
      dmSend(d, 'message_deleted', { channelId: d.id, id: msg.id })
      return send(res, 200, { ok: true })
    }
    if (method === 'PATCH') {
      const b = await readBody(req)
      const content = typeof b.content === 'string' ? b.content.trim() : ''
      if (!content && !msg.image && !msg.gif) throw bad('Message vide.')
      if (cpLen(content) > 2000) throw bad('Message trop long (2000 max).')
      msg.content = content
      msg.edited = Date.now()
      saveMsgs()
      const view = msgView(msg, dmCtx)
      dmSend(d, 'message_edited', view)
      return send(res, 200, { message: view })
    }
  }
  if ((m = /^\/api\/dms\/([\w-]+)\/messages\/([\w-]+)\/reactions$/.exec(p)) && method === 'PUT') {
    const d = dmOf(m[1])
    const b = await readBody(req)
    if (typeof b.emoji !== 'string' || b.emoji.length > 40 || !EMOJI_RE.test(b.emoji)) throw bad('Emoji non valide.')
    const msg = (msgs[d.id] || []).find((x) => x.id === m[2])
    if (!msg) throw new HttpError(404, 'Message introuvable.')
    if (!msg.reactions[b.emoji] && Object.keys(msg.reactions).length >= 20) throw bad('20 réactions différentes maximum.')
    const users = msg.reactions[b.emoji] || []
    const i = users.indexOf(user.id)
    if (i >= 0) users.splice(i, 1)
    else users.push(user.id)
    if (users.length) msg.reactions[b.emoji] = users
    else delete msg.reactions[b.emoji]
    saveMsgs()
    dmSend(d, 'reaction', { channelId: d.id, id: msg.id, reactions: msg.reactions })
    return send(res, 200, { ok: true })
  }

  if ((m = /^\/api\/channels\/([\w-]+)\/messages\/([\w-]+)$/.exec(p)) && method === 'DELETE') {
    const s = findChannelServer(user, m[1])
    const list = msgs[m[1]] || []
    const i = list.findIndex((x) => x.id === m[2])
    if (i < 0) throw new HttpError(404, 'Message introuvable.')
    const msg = list[i]
    if (msg.author !== user.id) {
      need(s, user, 'manage_messages')
      if (msg.author === s.owner) throw forbidden()
    }
    list.splice(i, 1)
    removeMessageFiles(msg)
    if (EX) EX.onDelete(s, msg)
    saveMsgs()
    broadcast(s, 'message_deleted', { channelId: m[1], id: m[2] })
    return send(res, 200, { ok: true })
  }

  if ((m = /^\/api\/channels\/([\w-]+)\/messages\/([\w-]+)\/reactions$/.exec(p)) && method === 'PUT') {
    const s = findChannelServer(user, m[1])
    requireAccepted(s, user)
    need(s, user, 'add_reactions')
    const b = await readBody(req)
    if (typeof b.emoji !== 'string' || b.emoji.length > 40 || !EMOJI_RE.test(b.emoji)) throw bad('Emoji non valide.')
    const msg = (msgs[m[1]] || []).find((x) => x.id === m[2])
    if (!msg) throw new HttpError(404, 'Message introuvable.')
    if (!msg.reactions[b.emoji] && Object.keys(msg.reactions).length >= 20) throw bad('20 réactions différentes maximum par message.')
    const users = msg.reactions[b.emoji] || []
    const i = users.indexOf(user.id)
    if (i >= 0) users.splice(i, 1)
    else {
      users.push(user.id)
      track(user, 'reactions')
    }
    if (users.length) msg.reactions[b.emoji] = users
    else delete msg.reactions[b.emoji]
    saveMsgs()
    broadcast(s, 'reaction', { channelId: m[1], id: m[2], reactions: msg.reactions })
    return send(res, 200, { ok: true })
  }

  throw new HttpError(404, 'Route inconnue.')
}

function cleanCategory(v) {
  return freeText(v, 30, 'Catégorie').replace(/\n/g, ' ').trim()
}
function cleanChannelName(v) {
  const s = name(v, 1, 32, 'Nom du salon').toLowerCase().replace(/\s+/g, '-')
  if (!/^[\p{L}\p{N}\p{Extended_Pictographic}_-]+$/u.test(s)) throw bad('Nom du salon : lettres, chiffres, emojis, - et _ seulement.')
  return s
}

// ---------- Extras (v0.14) : voir extras.js ----------
let EX = null
EX = require('./extras.js')({
  db, msgs, config, DATA_DIR, IMG_DIR, CLIP_DIR, SOUND_DIR, BOUTIQUE, VERSION,
  send, readBody, readRaw, HttpError, bad, forbidden, uid, freeText, name,
  STORE, getSession, saveNow, save, saveMsgs, clients, voice, serverOfChannel, eco, earn, notify, today, SHOP, SHOP_BY, ecoView, checkBadges, FOUNDER_ID,
  pub, serverFor, findChannelServer, channelOf, canSee, need, audit, broadcast, push, msgView, pushMessage, removeMessageFiles,
  extractMentions, checkCanPost, requireAccepted, serverView,
})
let SO = null
SO = require('./social.js')({ voice, voiceChannelOf, serverOfChannel, roomBroadcast, db, msgs, config, send, readBody, bad, HttpError, save, saveMsgs, FOUNDER_ID, freeText, serverFor, need, has, forbidden, findChannelServer, channelOf, checkCanPost, requireAccepted, pushMessage, msgView, broadcast, notify })
let AR = null
AR = require('./arcade.js')({ db, send, readBody, bad, HttpError, clients, push, save, serverOfChannel, canSee, findChannelServer, has, eco, earn, checkBadges })

const server = http.createServer(async (req, res) => {
  const viaProxy = isLoopback(req.socket.remoteAddress) || config.trustProxy === true
  const isHttps = Boolean(req.socket.encrypted) || (viaProxy && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https')
  for (const [k, v] of Object.entries(SEC.baseHeaders(isHttps))) res.setHeader(k, v)
  res.acceptsGzip = /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS')
  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    return res.end()
  }
  try {
    const pth = String(req.url || '').split('?')[0]
    if (pth.startsWith('/api/') && pth !== '/api/events' && !IP_LIMIT.hit(clientIp(req)))
      return send(res, 429, { error: 'Trop de requêtes depuis cette connexion, ralentis un peu.' }, { 'Retry-After': '30' })
    await route(req, res)
  } catch (e) {
    if (e instanceof HttpError) send(res, e.status, { error: e.message })
    else {
      console.error(e)
      send(res, 500, { error: 'Erreur du serveur.' })
    }
  }
})

// ---------- WebSocket minimal : mesure de latence (/ws/ping) ----------
// Pas de dépendance : on gère à la main la poignée de main (RFC 6455) et les petites trames.
// Le canal ne sert qu'à renvoyer en écho ce que le client envoie ; il n'ouvre aucune donnée.
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
const wsPerIp = new Map()
const WS_MAX_PER_IP = 8
function wsFrame(op, payload) {
  const len = payload.length
  const head = len < 126 ? Buffer.from([0x80 | op, len]) : Buffer.from([0x80 | op, 126, len >> 8, len & 255])
  return Buffer.concat([head, payload])
}
server.on('upgrade', (req, socket) => {
  const path = String(req.url || '').split('?')[0]
  const key = req.headers['sec-websocket-key']
  if (path !== '/ws/ping' || String(req.headers.upgrade || '').toLowerCase() !== 'websocket' || !key || req.headers['sec-websocket-version'] !== '13') {
    socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n')
    return socket.destroy()
  }
  const ip = clientIp(req)
  const n = wsPerIp.get(ip) || 0
  if (n >= WS_MAX_PER_IP) {
    socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n')
    return socket.destroy()
  }
  wsPerIp.set(ip, n + 1)
  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64')
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n')
  socket.setNoDelay(true)
  socket.setTimeout(45000) // un client qui ne dit plus rien est fermé
  let buf = Buffer.alloc(0)
  let closed = false
  const end = (code) => {
    if (closed) return
    closed = true
    try { socket.end(wsFrame(8, Buffer.from([code >> 8, code & 255]))) } catch { /* déjà fermé */ }
    setTimeout(() => socket.destroy(), 500)
  }
  socket.on('timeout', () => end(1001))
  socket.on('error', () => socket.destroy())
  socket.on('close', () => {
    closed = true
    const c = (wsPerIp.get(ip) || 1) - 1
    if (c <= 0) wsPerIp.delete(ip)
    else wsPerIp.set(ip, c)
  })
  socket.on('data', (d) => {
    if (closed) return
    buf = Buffer.concat([buf, d])
    if (buf.length > 2048) return end(1009)
    while (buf.length >= 2) {
      const fin = (buf[0] & 0x80) !== 0
      const op = buf[0] & 0x0f
      const masked = (buf[1] & 0x80) !== 0
      let len = buf[1] & 0x7f
      let off = 2
      if (len === 126) {
        if (buf.length < 4) return
        len = buf.readUInt16BE(2)
        off = 4
      } else if (len === 127) return end(1009)
      if (!masked) return end(1002) // un client doit toujours masquer
      if (len > 256 || (op >= 8 && len > 125)) return end(1009)
      if (buf.length < off + 4 + len) return
      const mask = buf.subarray(off, off + 4)
      const payload = Buffer.alloc(len)
      for (let i = 0; i < len; i++) payload[i] = buf[off + 4 + i] ^ mask[i & 3]
      buf = buf.subarray(off + 4 + len)
      if (op === 8) return end(1000)
      if (op === 9) { socket.write(wsFrame(10, payload)); continue }
      if (op === 10) continue
      if (op === 1 && fin) socket.write(wsFrame(1, payload)) // écho : le client mesure l'aller-retour
      else return end(1003)
    }
  })
})

// Hébergeurs (alwaysdata…) : l'adresse d'écoute est donnée par la variable IP
const LISTEN_HOST = process.env.IP || process.env.HOST || undefined
// v0.21 : solidité. Un client trop lent à envoyer ses en-têtes est coupé ; le serveur reste ouvert un peu plus
// longtemps que le relais de l'hébergeur (évite des erreurs 502) ; une erreur imprévue est notée sans éteindre le serveur.
server.headersTimeout = 30e3
server.keepAliveTimeout = 65e3
server.on('clientError', (_err, socket) => { try { socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n') } catch { /* déjà fermé */ } })
let recentCrashes = []
const survive = (kind) => (err) => {
  console.error(`[${kind}]`, (err && err.stack) || err)
  const t = Date.now()
  recentCrashes = recentCrashes.filter((x) => t - x < 10e3)
  recentCrashes.push(t)
  if (recentCrashes.length > 10) { console.error('Trop d\'erreurs d\'affilée : arrêt pour repartir proprement.'); process.exit(1) }
}
process.on('uncaughtException', survive('erreur non gérée'))
process.on('unhandledRejection', survive('promesse refusée'))

server.listen(PORT, LISTEN_HOST, () => {
  console.log('==============================================')
  console.log('  MonApp — serveur démarré')
  console.log(`  Port            : ${PORT}${LISTEN_HOST ? ' (adresse ' + LISTEN_HOST + ')' : ''}`)
  console.log(`  Données         : ${DATA_DIR}`)
  console.log(`  Version         : ${VERSION}`)
  console.log(`  Code d'inscription : ${config.codeInscription || '(aucun)'}`)
  console.log(`  Adresse locale  : http://localhost:${PORT}`)
  console.log(`  Appli web       : ${webReady() ? 'oui (dossier web)' : 'non (dossier serveur/web vide)'}`)
  if (config.adressePublique) console.log(`  Adresse publique FIXE : ${publicUrl()}`)
  console.log(`  Accès à distance: ${TUNNEL_MODE === 'cloudflare' ? 'tunnel en cours de démarrage…' : config.adressePublique ? 'adresse fixe configurée (tunnel Tailscale / box / autre)' : 'désactivé (utilise lancer-serveur-avec-tunnel.bat)'}`)
  console.log(`  Notifications téléphone : ${PUSH.enabled() ? 'actives (clé Firebase trouvée)' : 'désactivées (pas de data/firebase-key.json)'}`)
  console.log(`  Connexion Google : ${config.googleClientId ? (/\.apps\.googleusercontent\.com$/.test(config.googleClientId) ? 'activée' : 'ATTENTION : googleClientId ne ressemble pas à un ID Google') : 'désactivée'}`)
  console.log(`  Alerte nouvelle version : ${config.githubRepo ? 'oui (' + config.githubRepo + ')' : 'non (pas de githubRepo dans config.json)'}`)
  console.log('  Laisse cette fenêtre ouverte. Ctrl+C pour arrêter.')
  console.log('==============================================')
  if (TUNNEL_MODE === 'cloudflare') void startTunnel()
})
