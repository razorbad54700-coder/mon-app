// MonApp — extras serveur (v0.14) : sauvegardes auto, page d'état, quotas, fils, sondages, rappels,
// messages programmés, aperçus de liens, vocaux, commandes /, mini-jeux, XP, classements,
// boutique du jour, cadeaux, échanges, saisons, webhooks, traduction.
// Aucune dépendance. Ce fichier doit être dans le même dossier que server.js.
'use strict'
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const net = require('net')
const dns = require('dns').promises
const crypto = require('crypto')

module.exports = function init(X) {
  const { db, msgs, config, DATA_DIR, send, readBody, readRaw, HttpError, bad, forbidden, uid, freeText, name } = X
  const BOUT = X.BOUTIQUE
  const now = () => Date.now()
  const int = (v, lo, hi, label) => {
    const n = Number(v)
    if (!Number.isInteger(n) || n < lo || n > hi) throw bad(`${label} : ${lo} à ${hi}.`)
    return n
  }
  const plainLine = (v, max, label) => freeText(v, max, label).replace(/\n/g, ' ')

  // =====================================================================
  // 1. SAUVEGARDES AUTOMATIQUES
  // =====================================================================
  const BK_DIR = path.join(DATA_DIR, 'sauvegardes')
  let lastBackup = null
  const pad = (n) => String(n).padStart(2, '0')
  const stamp = () => {
    const d = new Date()
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}h${pad(d.getMinutes())}`
  }
  function pruneBackups() {
    const keep = Math.max(3, Number(config.sauvegardesGardees) || 40)
    const files = fs.readdirSync(BK_DIR).filter((f) => f.startsWith('auto-monapp-') && f.endsWith('.db')).sort().reverse()
    for (const f of files.slice(keep)) fs.unlink(path.join(BK_DIR, f), () => {})
    // anciennes sauvegardes JSON (avant la 0.18) : on ne garde que les plus récentes
    for (const kind of ['data', 'messages']) {
      const old = fs.readdirSync(BK_DIR).filter((f) => f.startsWith(`auto-${kind}-`) && f.endsWith('.json.gz')).sort().reverse()
      for (const f of old.slice(keep)) fs.unlink(path.join(BK_DIR, f), () => {})
    }
  }
  function backupNow(reason = 'auto') {
    X.saveNow()
    const st = stamp()
    // VACUUM INTO : copie cohérente de la base (jamais une copie brute du fichier), vérifiée juste après
    X.STORE.backup(path.join(BK_DIR, `auto-monapp-${st}.db`))
    pruneBackups()
    lastBackup = { at: now(), reason, name: st }
    return lastBackup
  }
  function listBackups() {
    return fs.readdirSync(BK_DIR).filter((f) => f.startsWith('auto-') && (f.endsWith('.json.gz') || f.endsWith('.db'))).sort().reverse().slice(0, 80)
      .map((f) => ({ file: f, bytes: fs.statSync(path.join(BK_DIR, f)).size }))
  }
  const BK_EVERY = Math.max(0.02, Number(config.sauvegardeHeures) || 6) * 3600e3
  setTimeout(() => { try { backupNow('démarrage') } catch (e) { console.error('Sauvegarde :', e.message) } }, 60e3).unref()
  setInterval(() => { try { backupNow('auto') } catch (e) { console.error('Sauvegarde :', e.message) } }, BK_EVERY).unref()

  // =====================================================================
  // 2. ÉTAT DU SERVEUR + QUOTAS DE FICHIERS
  // =====================================================================
  let diskCache = null
  function diskUsage() {
    if (diskCache && now() - diskCache.at < 60e3) return diskCache
    let total = 0
    for (const d of [X.IMG_DIR, X.CLIP_DIR, X.SOUND_DIR]) {
      try { for (const f of fs.readdirSync(d)) total += fs.statSync(path.join(d, f)).size } catch { /* dossier absent */ }
    }
    diskCache = { at: now(), total }
    return diskCache
  }
  const quotaBytes = () => (Number(config.quotaMo) || 2048) * 1048576
  function checkQuota(extra = 0) {
    if (diskUsage().total + extra >= quotaBytes()) throw new HttpError(507, "Le serveur n'a plus de place pour les fichiers (quota atteint).")
    diskCache = null
  }
  const startedAt = now()
  function statusInfo() {
    const online = new Set([...X.clients].map((c) => c.userId)).size
    return {
      ok: true, app: 'MonApp', version: X.VERSION, since: startedAt, uptime: Math.round(process.uptime()), online,
      users: Object.keys(db.users).length, servers: Object.keys(db.servers).length,
      inVoice: Object.values(X.voice).reduce((a, m) => a + m.size, 0),
      lastBackup: lastBackup ? lastBackup.at : null,
      filesMo: Math.round(diskUsage().total / 1048576), quotaMo: Math.round(quotaBytes() / 1048576),
    }
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  function statusPage() {
    const i = statusInfo()
    const up = i.uptime
    const dur = up >= 86400 ? `${Math.floor(up / 86400)} j ${Math.floor((up % 86400) / 3600)} h` : up >= 3600 ? `${Math.floor(up / 3600)} h ${Math.floor((up % 3600) / 60)} min` : `${Math.floor(up / 60)} min`
    const row = (k, v) => `<div class="r"><span>${k}</span><b>${esc(v)}</b></div>`
    return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="15"><title>État de MonApp</title>
<style>:root{color-scheme:dark}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0f19;font:16px system-ui,sans-serif;color:#e8ecf6}
.c{width:min(420px,92vw);padding:28px;border-radius:18px;background:rgba(10,14,24,.8);border:1px solid rgba(255,255,255,.08);box-shadow:0 18px 50px #000a}
h1{margin:0 0 4px;font-size:22px}.ok{display:inline-flex;gap:8px;align-items:center;color:#23d56b;font-weight:700;margin-bottom:18px}.ok i{width:10px;height:10px;border-radius:50%;background:#23d56b;box-shadow:0 0 10px #23d56b}
.r{display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid rgba(255,255,255,.06)}.r span{color:#8f98ad}small{display:block;margin-top:14px;color:#6b7894}</style></head>
<body><div class="c"><h1>MonApp</h1><div class="ok"><i></i> Le serveur est en ligne</div>
${row('Connectés maintenant', i.online)}${row('En vocal', i.inVoice)}${row('Membres', i.users)}${row('Serveurs', i.servers)}${row('Allumé depuis', dur)}${row('Version', i.version)}
${row('Dernière sauvegarde', i.lastBackup ? new Date(i.lastBackup).toLocaleString('fr-FR') : 'bientôt')}<small>Cette page se rafraîchit toute seule.</small></div></body></html>`
  }

  // =====================================================================
  // 3. NIVEAUX / XP PAR SERVEUR
  // =====================================================================
  const levelOf = (xp) => Math.max(0, Math.floor((-1 + Math.sqrt(1 + (xp || 0) / 12.5)) / 2))
  const xpFor = (lvl) => 50 * lvl * (lvl + 1)
  function applyLevelRoles(s, userId) {
    const m = s.members[userId]
    if (!m) return false
    const lvl = levelOf(m.xp)
    let changed = false
    for (const lr of s.levelRoles || []) {
      if (lvl >= lr.level && s.roles.some((r) => r.id === lr.roleId) && !m.roles.includes(lr.roleId)) { m.roles.push(lr.roleId); changed = true }
    }
    return changed
  }
  function addXp(s, userId, n) {
    const m = s.members[userId]
    const u = db.users[userId]
    if (!m || !u || s.xpOff) return
    const before = levelOf(m.xp)
    m.xp = (m.xp || 0) + n
    const after = levelOf(m.xp)
    if (after > before) {
      const coins = Math.min(after * 10, 200)
      X.eco(u)
      if (userId !== X.FOUNDER_ID) X.earn(u, coins)
      X.notify(u, `⭐ Niveau ${after} sur « ${s.name} » ! +${coins} 🪙`)
      if (applyLevelRoles(s, userId)) X.broadcast(s, 'refresh', {})
    }
    X.save()
  }
  const xpLast = new Map()
  setInterval(() => {
    for (const [cid, members] of Object.entries(X.voice)) {
      if (members.size < 2) continue
      const s = X.serverOfChannel(cid)
      if (!s) continue
      for (const [userId, st] of members) if (!st.deafened) addXp(s, userId, 12)
    }
  }, Number(process.env.TICK_MS) || 60000).unref()

  // =====================================================================
  // 4. BOUTIQUE DU JOUR, SAISONS, CADEAUX, ÉCHANGES
  // =====================================================================
  let dailyCache = null
  function dailyShop() {
    const d = X.today()
    if (dailyCache && dailyCache.day === d) return dailyCache
    const pool = X.SHOP.filter((i) => !i.exclusive && i.price >= 100 && !i.season)
    const key = (i) => crypto.createHash('sha256').update(d + i.id).digest().readUInt32BE(0)
    const picks = [...pool].sort((a, b) => key(a) - key(b)).slice(0, 6)
    const map = {}
    picks.forEach((i, idx) => {
      const off = idx === 0 ? 50 : 30
      map[i.id] = { id: i.id, orig: i.price, price: Math.max(1, Math.round((i.price * (100 - off)) / 100)), off }
    })
    const end = new Date()
    end.setHours(24, 0, 0, 0)
    dailyCache = { day: d, endsAt: end.getTime(), map }
    return dailyCache
  }
  const priceOf = (item) => (dailyShop().map[item.id] ? dailyShop().map[item.id].price : item.price)
  function checkBuy(user, item) {
    if (item.season && user.id !== X.FOUNDER_ID && !BOUT.seasonActive(item.season)) {
      const sea = BOUT.SEASONS.find((x) => x.key === item.season)
      throw forbidden(`Objet de saison : disponible seulement pendant « ${sea ? sea.label : item.season} ».`)
    }
    return priceOf(item)
  }
  const seasonsView = () => BOUT.SEASONS.map((sea) => {
    const r = BOUT.seasonRange(sea)
    return { key: sea.key, label: sea.label, emoji: sea.emoji, active: BOUT.seasonActive(sea.key), start: r.a.getTime(), end: r.b.getTime() }
  })
  const tradable = (it) => it && !it.exclusive
  function unequipIfEquipped(u, itemId) {
    for (const [slot, id] of Object.entries(u.equipped || {})) if (id === itemId) delete u.equipped[slot]
  }
  const giftTimes = new Map()
  db.trades ??= []
  function tradeView(t) {
    const nm = (id) => (db.users[id] ? db.users[id].username : '?')
    return { id: t.id, from: t.from, from_name: nm(t.from), to: t.to, to_name: nm(t.to), give: t.give, want: t.want, status: t.status, created: t.created, expires: t.created + 3 * 864e5 }
  }

  // =====================================================================
  // 5. LEADERBOARD
  // =====================================================================
  const leaderKinds = {
    coins: (u) => u.coins || 0, earned: (u) => (u.stats && u.stats.earned) || 0, messages: (u) => (u.stats && u.stats.messages) || 0,
    voice_min: (u) => (u.stats && u.stats.voice_min) || 0, streak: (u) => (u.stats && u.stats.maxStreak) || 0,
  }
  function leaderboard(user, kind, serverId) {
    let rows
    if (kind === 'xp') {
      const s = X.serverFor(user, serverId)
      rows = Object.entries(s.members).filter(([id]) => id !== X.FOUNDER_ID && db.users[id]).map(([id, m]) => ({ u: db.users[id], v: m.xp || 0 }))
    } else {
      const f = leaderKinds[kind]
      if (!f) throw bad('Classement inconnu.')
      rows = Object.values(db.users).filter((u) => u.id !== X.FOUNDER_ID && !u.disabled).map((u) => ({ u, v: f(u) }))
    }
    rows.sort((a, b) => b.v - a.v)
    const me = rows.findIndex((r) => r.u.id === user.id)
    const view = ({ u, v }, i) => ({ rank: i + 1, value: v, level: kind === 'xp' ? levelOf(v) : undefined, user: (({ id, username, avatar_url, frame, name_fx, name_colors, name_angle, name_anim, name_color, name_font, name_effect, title, title_rarity }) => ({ id, username, avatar_url, frame, name_fx, name_colors, name_angle, name_anim, name_color, name_font, name_effect, title, title_rarity }))(X.pub(u, false)) })
    return { kind, top: rows.slice(0, 25).map(view), me: me >= 0 ? { rank: me + 1, value: rows[me].v } : null }
  }

  // =====================================================================
  // 6. MESSAGES : fils, sondages, vocaux, bots, jeux — vues et crochets
  // =====================================================================
  const pollView = (p) => ({ question: p.q, multi: p.multi, closes: p.closes || null, options: p.options.map((o) => ({ text: o.t, voters: o.v })) })
  function gameView(g) {
    if (g.type === 'ttt') return { type: 'ttt', players: g.players, board: g.board, turn: g.turn, status: g.status, winner: g.winner }
    if (g.type === 'pfc') {
      const done = g.status === 'done'
      return { type: 'pfc', players: g.players, status: g.status, winner: g.winner, played: Object.keys(g.moves), moves: done ? g.moves : undefined }
    }
    return { type: 'quiz', q: g.q, options: g.options, status: g.status, winner: g.winner, tried: g.tried, answer: g.status === 'done' ? g.answer : undefined, reward: g.reward }
  }
  function extraView(m) {
    const o = {}
    if (m.thread) o.thread = m.thread
    if (m.tc) o.thread_count = m.tc
    if (m.poll) o.poll = pollView(m.poll)
    if (m.audio) { o.audio_url = `/api/voice-notes/${m.audio}`; o.wave = m.wave || ''; o.dur = m.dur || 0 }
    if (m.game) o.game = gameView(m.game)
    if (m.bot) o.bot = true
    return o
  }
  function fixAuthor(m, author) {
    if (m.bot) Object.assign(author, { id: `bot:${m.bot.id}`, username: m.bot.name, avatar_url: null, frame: null, name_fx: null, title: 'BOT', nick: null, role_color: null })
    return author
  }
  function checkThread(cid, rid) {
    if (!rid) return null
    const root = (msgs[cid] || []).find((x) => x.id === rid)
    if (!root || root.thread || root.system) throw bad('Impossible de répondre dans ce fil.')
    return rid
  }
  function afterPush(s, msg, user) {
    if (msg.thread) {
      const root = (msgs[msg.channelId] || []).find((x) => x.id === msg.thread)
      if (root) { root.tc = (root.tc || 0) + 1; X.saveMsgs(); X.broadcast(s, 'message_edited', X.msgView(root, s)) }
    }
    if (user && !msg.system && !msg.bot && (msg.content || '').length >= 3) {
      const key = `${s.id}:${user.id}`
      if (now() - (xpLast.get(key) || 0) > 30e3) { xpLast.set(key, now()); addXp(s, user.id, 10) }
    }
  }
  function onDelete(s, msg) {
    if (msg.thread) {
      const root = (msgs[msg.channelId] || []).find((x) => x.id === msg.thread)
      if (root && root.tc) { root.tc--; X.broadcast(s, 'message_edited', X.msgView(root, s)) }
    } else if (msg.tc) {
      const list = msgs[msg.channelId] || []
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i].thread === msg.id) { const gone = list.splice(i, 1)[0]; X.removeMessageFiles(gone); X.broadcast(s, 'message_deleted', { channelId: msg.channelId, id: gone.id }) }
      }
    }
  }
  function postBot(s, channel, bot, content) {
    const msg = { id: uid(), channelId: channel.id, author: `bot:${bot.id}`, bot: { id: bot.id, name: bot.name }, content, image: null, clip: null, gif: null, system: false, created: now(), reactions: {}, reply: null, mentions: [] }
    const list = (msgs[channel.id] = msgs[channel.id] || [])
    list.push(msg)
    while (list.length > 5000) X.removeMessageFiles(list.shift())
    X.saveMsgs()
    const view = X.msgView(msg, s)
    X.broadcast(s, 'message', view)
    return view
  }

  // ---- Commandes « / » ----
  const BALL = ['Oui, clairement.', 'Sans aucun doute.', 'Je dirais oui.', 'Peut-être…', 'Redemande plus tard.', 'Mieux vaut ne pas te le dire.', 'Je ne pense pas.', 'Non.', "Très improbable.", 'Les signes disent oui.']
  const QUIZ = [
    ['Quelle est la capitale de l\'Australie ?', ['Sydney', 'Canberra', 'Melbourne', 'Perth'], 1], ['Combien y a-t-il de joueurs sur un terrain de football par équipe ?', ['9', '10', '11', '12'], 2],
    ['Quel est le plus grand océan du monde ?', ['Atlantique', 'Indien', 'Arctique', 'Pacifique'], 3], ['Dans Minecraft, quel minerai donne les meilleurs outils (avant la netherite) ?', ['Fer', 'Or', 'Diamant', 'Émeraude'], 2],
    ['Qui a peint la Joconde ?', ['Michel-Ange', 'Léonard de Vinci', 'Raphaël', 'Botticelli'], 1], ['Quel est le symbole chimique de l\'or ?', ['Ag', 'Au', 'Or', 'Go'], 1],
    ['Combien de côtés a un hexagone ?', ['5', '6', '7', '8'], 1], ['Quelle planète est la plus proche du Soleil ?', ['Vénus', 'Mars', 'Mercure', 'Terre'], 2],
    ['Quel jeu met en scène Mario et Luigi ?', ['Sonic', 'Super Mario Bros.', 'Zelda', 'Kirby'], 1], ['Quel pays a la forme d\'une botte ?', ['Espagne', 'Grèce', 'Italie', 'Portugal'], 2],
    ['Quel est le résultat de 7 × 8 ?', ['54', '56', '58', '64'], 1], ['Dans quelle ville se trouve la tour Eiffel ?', ['Lyon', 'Marseille', 'Paris', 'Lille'], 2],
    ['Quel animal est le plus rapide sur terre ?', ['Lion', 'Guépard', 'Antilope', 'Cheval'], 1], ['Combien de continents compte-t-on généralement ?', ['5', '6', '7', '8'], 2],
    ['Dans Fortnite, comment s\'appelle la monnaie du jeu ?', ['V-Bucks', 'Robux', 'Gems', 'Coins'], 0], ['Quel est le plus long fleuve de France ?', ['La Seine', 'La Loire', 'Le Rhône', 'La Garonne'], 1],
    ['Quelle est la racine carrée de 144 ?', ['10', '11', '12', '14'], 2], ['Quel est l\'élément le plus abondant dans l\'air ?', ['Oxygène', 'Azote', 'Hydrogène', 'CO₂'], 1],
    ['En quelle année l\'homme a-t-il marché sur la Lune ?', ['1965', '1969', '1972', '1975'], 1], ['Quel instrument a 88 touches ?', ['Orgue', 'Accordéon', 'Piano', 'Clavecin'], 2],
    ['Quel est le héros de la série de jeux Zelda ?', ['Zelda', 'Ganon', 'Link', 'Epona'], 2], ['Quel est le plus petit nombre premier ?', ['0', '1', '2', '3'], 2],
    ['Quelle langue parle-t-on au Brésil ?', ['Espagnol', 'Portugais', 'Brésilien', 'Anglais'], 1], ['Combien d\'os a un adulte (environ) ?', ['106', '206', '306', '406'], 1],
    ['Dans Among Us, comment appelle-t-on les ennemis ?', ['Les loups', 'Les imposteurs', 'Les traîtres', 'Les fantômes'], 1], ['Quel est le plus haut sommet du monde ?', ['K2', 'Mont Blanc', 'Everest', 'Kilimandjaro'], 2],
    ['Combien de joueurs dans une équipe de basket sur le terrain ?', ['4', '5', '6', '7'], 1], ['De quelle couleur est une émeraude ?', ['Rouge', 'Bleue', 'Verte', 'Jaune'], 2],
    ['Quel gaz respirent les plantes pour la photosynthèse ?', ['Oxygène', 'Azote', 'CO₂', 'Hélium'], 2], ['Qui a écrit « Les Misérables » ?', ['Zola', 'Victor Hugo', 'Balzac', 'Molière'], 1],
    ['Quelle console a été créée par Sony ?', ['Switch', 'Xbox', 'PlayStation', 'Dreamcast'], 2], ['Quel est le plus grand mammifère ?', ['Éléphant', 'Baleine bleue', 'Girafe', 'Orque'], 1],
    ['Combien de minutes dans une heure et demie ?', ['60', '75', '90', '100'], 2], ['Dans Pokémon, quel est le type de Pikachu ?', ['Feu', 'Eau', 'Électrique', 'Plante'], 2],
    ['Quelle est la capitale du Japon ?', ['Osaka', 'Kyoto', 'Tokyo', 'Nagoya'], 2], ['Quel est l\'état de l\'eau à 120 °C (pression normale) ?', ['Solide', 'Liquide', 'Gazeux', 'Plasma'], 2],
    ['Combien de lettres dans l\'alphabet français ?', ['24', '25', '26', '27'], 2], ['Quel est le plus grand désert chaud du monde ?', ['Gobi', 'Sahara', 'Kalahari', 'Atacama'], 1],
    ['Dans Minecraft, que craint le Creeper ?', ['L\'eau', 'Les chats', 'Le feu', 'La lumière'], 1], ['Quelle est la monnaie du Royaume-Uni ?', ['Euro', 'Dollar', 'Livre sterling', 'Franc'], 2],
    ['Combien de cordes a une guitare classique ?', ['4', '5', '6', '7'], 2], ['Quel est le contraire de « croissant » pour la Lune ?', ['Gibbeuse', 'Décroissant', 'Plein', 'Nouveau'], 1],
    ['Quelle est la vitesse de la lumière (environ) ?', ['300 000 km/s', '30 000 km/s', '3 000 km/s', '3 000 000 km/s'], 0], ['Quel peintre a coupé son oreille ?', ['Monet', 'Van Gogh', 'Picasso', 'Dalí'], 1],
  ]
  const gameCoins = (u, n) => {
    X.eco(u)
    const d = X.today()
    u.gameCoins = u.gameCoins && u.gameCoins.day === d ? u.gameCoins : { day: d, n: 0 }
    const give = Math.max(0, Math.min(n, 100 - u.gameCoins.n))
    if (give > 0 && u.id !== X.FOUNDER_ID) { u.gameCoins.n += give; X.earn(u, give); X.save() }
    return give
  }
  function findMember(s, arg) {
    const m = /<@([\w-]{8,40})>/.exec(arg)
    if (m && s.members[m[1]]) return m[1]
    const nm = arg.replace(/^@/, '').trim().toLowerCase()
    if (!nm) return null
    return Object.keys(s.members).find((id) => db.users[id] && (db.users[id].username.toLowerCase() === nm || (s.members[id].nick || '').toLowerCase() === nm)) || null
  }
  const WINS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]
  const RPS = { rock: '🪨', paper: '📄', scissors: '✂️' }
  function newGameMessage(s, channel, user, game, content, mentions = []) {
    X.checkCanPost(s, user, channel, null, content)
    return X.pushMessage(s, channel.id, user, content, { extra: { game }, mentions })
  }
  const COMMANDS = ['dé', 'de', 'roll', 'pile', 'choisir', '8ball', 'boule', 'shrug', 'sondage', 'rappel', 'pfc', 'morpion', 'quiz', 'aide', 'help']
  function command(s, user, channel, content) {
    const m = /^\/([\p{L}\p{N}_]+)\s*([\s\S]*)$/u.exec(content)
    if (!m) return null
    const cmd = m[1].toLowerCase()
    const arg = m[2].trim()
    if (!COMMANDS.includes(cmd)) return null
    const post = (text, mentions) => { X.checkCanPost(s, user, channel, null, text); return { message: X.pushMessage(s, channel.id, user, text, { mentions: mentions || [] }) } }
    const bot = (text) => ({ message: null, notice: text })
    if (cmd === 'aide' || cmd === 'help')
      return bot('Commandes : /dé [faces] · /pile · /choisir a | b | c · /8ball question · /shrug · /sondage Question | choix 1 | choix 2 · /rappel 10m texte · /pfc @pseudo · /morpion @pseudo · /quiz')
    if (['dé', 'de', 'roll'].includes(cmd)) {
      const faces = arg ? int(arg, 2, 1000, 'Faces du dé') : 6
      return post(`🎲 **${user.username}** lance un dé à ${faces} faces : **${1 + crypto.randomInt(faces)}**`)
    }
    if (cmd === 'pile') return post(`🪙 **${user.username}** lance une pièce : **${crypto.randomInt(2) ? 'Pile' : 'Face'}**`)
    if (cmd === 'choisir') {
      const opts = arg.split('|').map((x) => x.trim()).filter(Boolean)
      if (opts.length < 2) throw bad('Usage : /choisir pizza | burger | sushi')
      return post(`🤔 **${user.username}** hésite… je choisis : **${opts[crypto.randomInt(opts.length)].slice(0, 100)}**`)
    }
    if (cmd === '8ball' || cmd === 'boule') {
      if (!arg) throw bad('Usage : /8ball ta question')
      return post(`🎱 « ${arg.slice(0, 200)} » — **${BALL[crypto.randomInt(BALL.length)]}**`)
    }
    if (cmd === 'shrug') return post(`${arg ? arg + ' ' : ''}¯\\_(ツ)_/¯`)
    if (cmd === 'sondage') {
      const parts = arg.split('|').map((x) => x.trim()).filter(Boolean)
      if (parts.length < 3) throw bad('Usage : /sondage Ta question | choix 1 | choix 2')
      return { message: createPoll(s, channel, user, parts[0], parts.slice(1), false, 0) }
    }
    if (cmd === 'rappel') {
      const mm = /^(\d+)\s*(s|m|min|h|j)\s+([\s\S]+)$/i.exec(arg)
      if (!mm) throw bad('Usage : /rappel 10m acheter du pain  (s, m, h ou j)')
      const mult = { s: 1e3, m: 6e4, min: 6e4, h: 3600e3, j: 864e5 }[mm[2].toLowerCase()]
      addReminder(user, now() + Number(mm[1]) * mult, plainLine(mm[3], 200, 'Rappel'), { channelId: channel.id, serverId: s.id })
      return bot(`⏰ C'est noté, je te le rappelle dans ${mm[1]} ${mm[2]}.`)
    }
    if (cmd === 'pfc' || cmd === 'morpion') {
      const opp = findMember(s, arg)
      if (!opp) throw bad(`Usage : /${cmd} @pseudo`)
      if (opp === user.id) throw bad("Tu ne peux pas jouer contre toi-même.")
      const oname = db.users[opp].username
      if (cmd === 'pfc') return { message: newGameMessage(s, channel, user, { type: 'pfc', players: [user.id, opp], moves: {}, status: 'play', winner: null }, `✊ **${user.username}** défie **${oname}** à pierre-feuille-ciseaux !`, [opp]) }
      return { message: newGameMessage(s, channel, user, { type: 'ttt', players: [user.id, opp], board: '---------', turn: 0, status: 'play', winner: null }, `⭕ **${user.username}** défie **${oname}** au morpion !`, [opp]) }
    }
    if (cmd === 'quiz') {
      const q = QUIZ[crypto.randomInt(QUIZ.length)]
      return { message: newGameMessage(s, channel, user, { type: 'quiz', q: q[0], options: q[1], answer: q[2], tried: [], status: 'play', winner: null, reward: 15 }, '🧠 **Quiz !** Le premier qui trouve gagne 15 🪙') }
    }
    return null
  }
  function playGame(s, channelId, msg, user, b) {
    const g = msg.game
    if (!g) throw bad("Ce message n'est pas un jeu.")
    if (g.status === 'done') throw bad('Cette partie est terminée.')
    const u = user
    const finish = (winnerId, text) => {
      g.status = 'done'
      g.winner = winnerId
      if (winnerId) { const got = gameCoins(db.users[winnerId], 10); if (got) X.notify(db.users[winnerId], `🏆 Victoire ! +${got} 🪙`) }
    }
    if (g.type === 'ttt') {
      const idx = g.players.indexOf(u.id)
      if (idx < 0) throw forbidden("Ce n'est pas ta partie.")
      if (g.turn !== idx) throw bad("Ce n'est pas ton tour.")
      const cell = int(b.move, 0, 8, 'Case')
      if (g.board[cell] !== '-') throw bad('Case déjà prise.')
      g.board = g.board.slice(0, cell) + (idx === 0 ? 'X' : 'O') + g.board.slice(cell + 1)
      const mark = idx === 0 ? 'X' : 'O'
      if (WINS.some((w) => w.every((i) => g.board[i] === mark))) finish(u.id)
      else if (!g.board.includes('-')) { g.status = 'done'; g.winner = null }
      else g.turn = 1 - idx
    } else if (g.type === 'pfc') {
      if (!g.players.includes(u.id)) throw forbidden("Ce n'est pas ta partie.")
      if (g.moves[u.id]) throw bad('Tu as déjà joué.')
      if (!RPS[b.move]) throw bad('Coup invalide.')
      g.moves[u.id] = b.move
      if (Object.keys(g.moves).length === 2) {
        const [a, c] = g.players
        const beats = { rock: 'scissors', paper: 'rock', scissors: 'paper' }
        finish(g.moves[a] === g.moves[c] ? null : beats[g.moves[a]] === g.moves[c] ? a : c)
      }
    } else if (g.type === 'quiz') {
      if (g.tried.includes(u.id)) throw bad('Tu as déjà tenté ta chance.')
      const i = int(b.move, 0, g.options.length - 1, 'Réponse')
      g.tried.push(u.id)
      if (i === g.answer) {
        g.status = 'done'
        g.winner = u.id
        const got = gameCoins(u, g.reward)
        X.notify(u, `🧠 Bonne réponse !${got ? ` +${got} 🪙` : ''}`)
      }
    }
    X.saveMsgs()
    const view = X.msgView(msg, s)
    X.broadcast(s, 'message_edited', view)
    return view
  }

  // ---- Sondages ----
  function createPoll(s, channel, user, question, options, multi, hours) {
    if (channel.type !== 'text' && channel.type !== 'voice') throw bad('Choisis un salon texte ou vocal.')
    const q = plainLine(question, 200, 'Question')
    if (!q) throw bad('Question vide.')
    if (!Array.isArray(options) || options.length < 2 || options.length > 10) throw bad('Un sondage a 2 à 10 choix.')
    const opts = options.map((o) => ({ t: plainLine(String(o), 80, 'Choix'), v: [] }))
    if (opts.some((o) => !o.t)) throw bad('Un choix est vide.')
    X.checkCanPost(s, user, channel, null, q)
    const closes = hours > 0 ? now() + hours * 3600e3 : null
    return X.pushMessage(s, channel.id, user, '', { extra: { poll: { q, options: opts, multi: Boolean(multi), closes } } })
  }

  // ---- Rappels et messages programmés ----
  function addReminder(user, at, text, where = {}) {
    user.reminders = (user.reminders || []).filter((r) => r.at > now() - 7 * 864e5)
    if (user.reminders.length >= 20) throw bad('20 rappels maximum.')
    if (at < now() + 1000 || at > now() + 365 * 864e5) throw bad('Date invalide (dans le futur, moins d\'un an).')
    const r = { id: uid(), at, text, channelId: where.channelId || null, serverId: where.serverId || null, messageId: where.messageId || null }
    user.reminders.push(r)
    X.save()
    return r
  }
  function tick() {
    const t = now()
    for (const u of Object.values(db.users)) {
      if (u.reminders && u.reminders.length) {
        const online = [...X.clients].filter((c) => c.userId === u.id)
        if (online.length) {
          const due = u.reminders.filter((r) => r.at <= t)
          for (const r of due) for (const c of online) X.push(c, 'reminder', { id: r.id, text: r.text, channelId: r.channelId, serverId: r.serverId, messageId: r.messageId })
          if (due.length) { u.reminders = u.reminders.filter((r) => r.at > t); X.save() }
        } else if (u.reminders.some((r) => r.at < t - 7 * 864e5)) { u.reminders = u.reminders.filter((r) => r.at > t - 7 * 864e5); X.save() }
      }
      if (u.scheduled && u.scheduled.length) {
        const due = u.scheduled.filter((x) => x.at <= t)
        if (due.length) {
          u.scheduled = u.scheduled.filter((x) => x.at > t)
          for (const sc of due) {
            try {
              const s = db.servers[sc.serverId]
              if (!s || !s.members[u.id]) throw bad('serveur introuvable')
              const ch = X.channelOf(s, sc.channelId)
              if (!ch || !X.canSee(s, u.id, ch)) throw bad('salon introuvable')
              X.checkCanPost(s, u, ch, null, sc.content)
              X.pushMessage(s, ch.id, u, sc.content, { mentions: X.extractMentions(s, u, sc.content) })
            } catch (e) { X.notify(u, `⏱ Message programmé non envoyé : ${e.message}`) }
          }
          X.save()
        }
      }
    }
    // messages éphémères (durée de vie par salon)
    for (const s of Object.values(db.servers)) {
      for (const ch of s.channels) {
        if (!ch.ttlHours) continue
        const list = msgs[ch.id]
        if (!list || !list.length) continue
        const limit = t - ch.ttlHours * 3600e3
        const gone = list.filter((x) => x.created < limit && !x.pinned)
        if (!gone.length) continue
        msgs[ch.id] = list.filter((x) => !gone.includes(x))
        for (const x of gone) { X.removeMessageFiles(x); X.broadcast(s, 'message_deleted', { channelId: ch.id, id: x.id }) }
        X.saveMsgs()
      }
    }
    // échanges expirés
    let tchg = false
    for (const tr of db.trades) if (tr.status === 'pending' && tr.created + 3 * 864e5 < t) { tr.status = 'expired'; tchg = true }
    if (db.trades.length > 500) { db.trades = db.trades.filter((x) => x.status === 'pending').concat(db.trades.filter((x) => x.status !== 'pending').slice(-200)); tchg = true }
    if (tchg) X.save()
  }
  setInterval(tick, Math.min(15000, Number(process.env.TICK_MS) || 15000)).unref()

  // ---- Aperçus de liens (anti-SSRF : adresses privées interdites) ----
  const isPrivateIp = (ip) => {
    if (net.isIPv4(ip)) {
      const [a, b, c] = ip.split('.').map(Number)
      return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
        (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)) || (a === 192 && b === 0 && c === 0) || a >= 224
    }
    const l = ip.toLowerCase().replace(/^\[|\]$/g, '')
    if (l === '::1' || l === '::' || l.startsWith('fe') || l.startsWith('fc') || l.startsWith('fd')) return true
    // IPv4 écrite dans de l'IPv6 : « ::ffff:127.0.0.1 » ou, après normalisation par Node, « ::ffff:7f00:1 »
    const m = l.match(/^(?:0{0,4}:){2,5}(?:ffff:)?(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/)
    if (m) {
      if (m[1]) return isPrivateIp(m[1])
      const hi = parseInt(m[2], 16), lo = parseInt(m[3], 16)
      return isPrivateIp(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`)
    }
    // Passerelles IPv6 → IPv4 (NAT64, 6to4, Teredo) : on les refuse, elles peuvent viser une adresse interne
    if (l.startsWith('64:ff9b:') || l.startsWith('2002:') || l.startsWith('2001:0:') || l.startsWith('2001::')) return true
    return false
  }
  async function safeUrl(u) {
    let url
    try { url = new URL(u) } catch { throw bad('Lien invalide.') }
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw bad('Lien invalide.')
    const host = url.hostname.replace(/^\[|\]$/g, '')
    const ips = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true }).catch(() => [])).map((x) => x.address)
    if (!ips.length || ips.some(isPrivateIp)) throw bad('Adresse non autorisée.')
    return url
  }
  // v0.21 : la vérification de l'adresse se fait au moment exact de la connexion (lookup fixé), pour qu'un site
  // ne puisse pas répondre « adresse publique » à la vérification puis « adresse interne » à la vraie connexion.
  function pinnedLookup(hostname, opts, cb) {
    dns.lookup(hostname, { all: true }).then((list) => {
      if (!list.length || list.some((x) => isPrivateIp(x.address))) return cb(new Error('Adresse non autorisée.'))
      if (opts && opts.all) return cb(null, list)
      cb(null, list[0].address, list[0].family)
    }, cb)
  }
  const zlib = require('zlib')
  const httpMod = require('http'), httpsMod = require('https')
  function getOnce(url, maxBytes, accept) {
    return new Promise((resolve, reject) => {
      const mod = url.protocol === 'https:' ? httpsMod : httpMod
      let done = false
      const finish = (fn, v) => { if (done) return; done = true; clearTimeout(timer); fn(v) }
      const req = mod.request(url, { method: 'GET', lookup: pinnedLookup, agent: false, headers: { 'user-agent': 'Mozilla/5.0 (compatible; MonAppBot/1.0)', accept, 'accept-encoding': 'gzip, deflate' } }, (r) => {
        const status = r.statusCode || 0
        const loc = r.headers.location
        if (status >= 300 && status < 400 && loc) { r.resume(); return finish(resolve, { status, location: loc }) }
        if (status < 200 || status >= 300) { r.resume(); return finish(resolve, { status }) }
        const enc = String(r.headers['content-encoding'] || '').toLowerCase()
        const src = enc === 'gzip' ? r.pipe(zlib.createGunzip()) : enc === 'deflate' ? r.pipe(zlib.createInflate()) : r
        const chunks = []
        let size = 0
        src.on('data', (c) => {
          size += c.length
          chunks.push(c)
          if (size >= maxBytes) { r.destroy(); src.destroy && src.destroy(); finish(resolve, { status, type: r.headers['content-type'] || '', buf: Buffer.concat(chunks).subarray(0, maxBytes) }) }
        })
        src.on('end', () => finish(resolve, { status, type: r.headers['content-type'] || '', buf: Buffer.concat(chunks) }))
        src.on('error', (e) => finish(reject, e))
        r.on('error', (e) => finish(reject, e))
      })
      const timer = setTimeout(() => { req.destroy(); finish(reject, new Error('Le site met trop de temps à répondre.')) }, 6000)
      req.on('error', (e) => finish(reject, e))
      req.end()
    })
  }
  async function fetchLimited(u, maxBytes, accept) {
    for (let i = 0; i < 4; i++) {
      const url = await safeUrl(u)
      let r
      try { r = await getOnce(url, maxBytes, accept) } catch (e) { throw bad(/non autoris/i.test(e.message) ? 'Adresse non autorisée.' : 'Le site ne répond pas.') }
      if (r.status >= 300 && r.status < 400 && r.location) { u = new URL(r.location, url).href; continue }
      if (r.status < 200 || r.status >= 300) throw bad(`Le site a répondu ${r.status}.`)
      return { type: r.type, buf: r.buf, url: url.href }
    }
    throw bad('Trop de redirections.')
  }
  const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&nbsp;': ' ' }
  const unent = (s) => s.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (x) => ENT[x]).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
  function parseMeta(html, base) {
    const meta = {}
    for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
      const key = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)
      const val = /content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i.exec(tag)
      if (key && val) meta[key[1].toLowerCase()] ??= unent(val[1] ?? val[2] ?? '')
    }
    const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)
    let image = meta['og:image'] || meta['twitter:image'] || ''
    try { image = image ? new URL(image, base).href : '' } catch { image = '' }
    return {
      title: (meta['og:title'] || meta['twitter:title'] || (title ? unent(title[1]).trim() : '')).slice(0, 160),
      description: (meta['og:description'] || meta['description'] || meta['twitter:description'] || '').slice(0, 260),
      site: (meta['og:site_name'] || new URL(base).hostname).slice(0, 60),
      image: /^https?:/.test(image) ? image : '',
    }
  }
  const previewCache = new Map()
  async function preview(u) {
    const c = previewCache.get(u)
    if (c && now() - c.at < 3600e3) return c.v
    const r = await fetchLimited(u, 300 * 1024, 'text/html,application/xhtml+xml')
    if (!/html/i.test(r.type)) throw bad("Ce lien n'est pas une page web.")
    const v = parseMeta(r.buf.toString('utf8'), r.url)
    v.url = r.url
    if (!v.title && !v.description) throw bad('Aucun aperçu pour ce lien.')
    previewCache.set(u, { at: now(), v })
    if (previewCache.size > 300) previewCache.delete(previewCache.keys().next().value)
    return v
  }
  const imgCache = new Map()
  async function previewImage(u) {
    const c = imgCache.get(u)
    if (c) return c
    const r = await fetchLimited(u, 1500 * 1024, 'image/*')
    const type = r.type.split(';')[0].trim()
    if (!/^image\/(png|jpeg|webp|gif)$/.test(type)) throw bad('Image non autorisée.')
    const v = { type, buf: r.buf }
    imgCache.set(u, v)
    if (imgCache.size > 80) imgCache.delete(imgCache.keys().next().value)
    return v
  }

  // ---- Traduction (service gratuit MyMemory, au mieux) ----
  const trCache = new Map()
  async function translate(text, to) {
    const key = `${to}|${text}`
    if (trCache.has(key)) return trCache.get(key)
    const r = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent('Autodetect|' + to)}`, { signal: AbortSignal.timeout(6000) }).catch(() => null)
    if (!r || !r.ok) throw bad('Le service de traduction est indisponible pour le moment.')
    const j = await r.json().catch(() => null)
    const out = j && j.responseData && j.responseData.translatedText
    if (!out || /MYMEMORY WARNING|INVALID/i.test(out)) throw bad("Impossible de traduire ce message.")
    trCache.set(key, out)
    if (trCache.size > 300) trCache.delete(trCache.keys().next().value)
    return out
  }

  // ---- Vocaux (voice notes) ----
  const VN_TYPE = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a' }
  const VN_MIME = { webm: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4' }

  // =====================================================================
  // ROUTES PUBLIQUES (sans connexion)
  // =====================================================================
  function pub(req, res, p, method, url) {
    if ((p === '/status' || p === '/etat') && method === 'GET') { send(res, 200, statusPage(), { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return true }
    if (p === '/api/status' && method === 'GET') { send(res, 200, statusInfo(), { 'Cache-Control': 'no-store' }); return true }
    let m
    if ((m = /^\/api\/voice-notes\/([\w-]+\.(?:webm|ogg|m4a))$/.exec(p)) && method === 'GET') {
      const ext = m[1].split('.').pop()
      fs.readFile(path.join(X.CLIP_DIR, path.basename(m[1])), (err, data) => {
        if (err) return send(res, 404, { error: 'Fichier introuvable.' })
        send(res, 200, data, { 'Content-Type': VN_MIME[ext], 'Cache-Control': 'public, max-age=31536000, immutable' })
      })
      return true
    }
    if (p === '/api/preview-img' && method === 'GET') {
      const t = url.searchParams.get('token') || ''
      if (!X.getSession(t)) { send(res, 401, { error: 'Session expirée.' }); return true }
      previewImage(String(url.searchParams.get('u') || '')).then(
        (v) => send(res, 200, v.buf, { 'Content-Type': v.type, 'Cache-Control': 'public, max-age=86400' }),
        (e) => send(res, e.status || 400, { error: e.message }),
      )
      return true
    }
    if ((m = /^\/api\/webhooks\/([\w-]{20,80})$/.exec(p)) && method === 'POST') {
      return (async () => {
        let hook = null
        let srv = null
        for (const s of Object.values(db.servers)) { const h = (s.webhooks || []).find((x) => x.token === m[1]); if (h) { hook = h; srv = s } }
        if (!hook) throw new HttpError(404, 'Webhook inconnu.')
        const t = now()
        hook.hits = (hook.hits || []).filter((x) => t - x < 60e3)
        if (hook.hits.length >= 30) throw new HttpError(429, 'Trop de messages, doucement.')
        hook.hits.push(t)
        const b = await readBody(req, 20 * 1024)
        const content = freeText(b.content, 2000, 'Message')
        if (!content) throw bad('Message vide.')
        const ch = X.channelOf(srv, hook.channelId)
        if (!ch) throw new HttpError(404, 'Le salon du webhook a été supprimé.')
        const botName = b.username ? plainLine(b.username, 32, 'Nom') : hook.name
        const view = postBot(srv, ch, { id: hook.id, name: botName || hook.name }, content)
        send(res, 201, { ok: true, id: view.id })
      })().catch((e) => { if (e instanceof HttpError) send(res, e.status, { error: e.message }); else { console.error(e); send(res, 500, { error: 'Erreur du serveur.' }) } }) && true
    }
    return false
  }

  // =====================================================================
  // ROUTES CONNECTÉES
  // =====================================================================
  async function handle(req, res, p, method, url, user) {
    let m
    const founder = user.id === X.FOUNDER_ID

    // ----- Administration (fondateur) : sauvegardes et redémarrage -----
    if (p === '/api/admin/backups' && method === 'GET') {
      if (!founder) throw forbidden()
      send(res, 200, { backups: listBackups(), last: lastBackup, everyHours: BK_EVERY / 3600e3 })
      return true
    }
    if (p === '/api/admin/backup' && method === 'POST') {
      if (!founder) throw forbidden()
      send(res, 200, { backup: backupNow('manuelle'), backups: listBackups() })
      return true
    }
    if (p === '/api/admin/restart' && method === 'POST') {
      if (!founder) throw forbidden()
      send(res, 200, { ok: true })
      setTimeout(() => { X.saveNow(); process.exit(75) }, 400) // code 75 : le .bat relance le serveur
      return true
    }
    if (p === '/api/admin/status' && method === 'GET') {
      if (!founder) throw forbidden()
      send(res, 200, statusInfo())
      return true
    }

    // ----- Boutique du jour, saisons, cadeaux, échanges -----
    if (p === '/api/shop/daily' && method === 'GET') {
      const d = dailyShop()
      send(res, 200, { day: d.day, endsAt: d.endsAt, items: Object.values(d.map), seasons: seasonsView() })
      return true
    }
    if (p === '/api/shop/gift' && method === 'POST') {
      const b = await readBody(req)
      const item = X.SHOP_BY[b.itemId]
      const to = db.users[b.to]
      if (!item || !tradable(item)) throw new HttpError(404, 'Objet introuvable ou non offrable.')
      if (!to || to.disabled || to.id === user.id) throw bad('Destinataire invalide.')
      const price = checkBuy(user, item)
      X.eco(user)
      X.eco(to)
      if (to.inventory.includes(item.id)) throw bad(`${to.username} possède déjà cet objet.`)
      const t = now()
      const list = (giftTimes.get(user.id) || []).filter((x) => t - x < 3600e3)
      if (list.length >= 10 && !founder) throw new HttpError(429, 'Maximum 10 cadeaux par heure.')
      if (!founder && user.coins < price) throw bad(`Il te manque ${price - user.coins} pièces.`)
      if (!founder) user.coins -= price
      list.push(t)
      giftTimes.set(user.id, list)
      to.inventory.push(item.id)
      X.checkBadges(to)
      X.notify(to, `🎁 ${user.username} t'a offert « ${item.name} » !`)
      X.save()
      send(res, 200, { economy: X.ecoView(user) })
      return true
    }
    if (p === '/api/trades' && method === 'GET') {
      const mine = db.trades.filter((t) => t.from === user.id || t.to === user.id).slice(-60).reverse().map(tradeView)
      send(res, 200, { trades: mine })
      return true
    }
    if (p === '/api/trades' && method === 'POST') {
      const b = await readBody(req)
      const to = db.users[b.to]
      const give = X.SHOP_BY[b.give]
      const want = X.SHOP_BY[b.want]
      if (!to || to.disabled || to.id === user.id || to.id === X.FOUNDER_ID || founder) throw bad('Destinataire invalide.')
      if (!tradable(give) || !tradable(want)) throw bad('Objet non échangeable.')
      X.eco(user)
      X.eco(to)
      if (!user.inventory.includes(give.id)) throw bad("Tu ne possèdes pas l'objet que tu proposes.")
      if (!to.inventory.includes(want.id)) throw bad(`${to.username} ne possède pas cet objet.`)
      if (user.inventory.includes(want.id) || to.inventory.includes(give.id)) throw bad('Un des deux possède déjà l\'objet reçu.')
      if (db.trades.filter((t) => t.status === 'pending' && t.from === user.id).length >= 10) throw bad('10 propositions en attente maximum.')
      const tr = { id: uid(), from: user.id, to: to.id, give: give.id, want: want.id, status: 'pending', created: now() }
      db.trades.push(tr)
      X.notify(to, `🔁 ${user.username} te propose un échange : « ${give.name} » contre « ${want.name} ».`)
      X.save()
      send(res, 201, { trade: tradeView(tr) })
      return true
    }
    let tm
    if ((tm = /^\/api\/trades\/([\w-]+)\/(accept|decline|cancel)$/.exec(p)) && method === 'POST') {
      const tr = db.trades.find((t) => t.id === tm[1])
      if (!tr || tr.status !== 'pending') throw new HttpError(404, 'Proposition introuvable.')
      if (tm[2] === 'cancel') {
        if (tr.from !== user.id) throw forbidden()
        tr.status = 'cancelled'
      } else {
        if (tr.to !== user.id) throw forbidden()
        if (tm[2] === 'decline') tr.status = 'declined'
        else {
          const a = db.users[tr.from]
          const bU = db.users[tr.to]
          X.eco(a)
          X.eco(bU)
          if (!a.inventory.includes(tr.give) || !bU.inventory.includes(tr.want) || a.inventory.includes(tr.want) || bU.inventory.includes(tr.give)) { tr.status = 'cancelled'; X.save(); throw bad("L'échange n'est plus possible (un objet a changé de main).") }
          a.inventory = a.inventory.filter((i) => i !== tr.give).concat(tr.want)
          bU.inventory = bU.inventory.filter((i) => i !== tr.want).concat(tr.give)
          unequipIfEquipped(a, tr.give)
          unequipIfEquipped(bU, tr.want)
          tr.status = 'done'
          X.notify(a, `🔁 ${bU.username} a accepté ton échange !`)
          for (const s of Object.values(db.servers)) if (s.members[a.id] || s.members[bU.id]) X.broadcast(s, 'refresh', {})
        }
        if (tr.status === 'declined') X.notify(db.users[tr.from], `🔁 ${user.username} a refusé ton échange.`)
      }
      X.save()
      send(res, 200, { trade: tradeView(tr), economy: X.ecoView(user) })
      return true
    }

    // ----- Classements -----
    if (p === '/api/leaderboard' && method === 'GET') {
      send(res, 200, leaderboard(user, String(url.searchParams.get('kind') || 'coins'), String(url.searchParams.get('server') || '')))
      return true
    }

    // ----- Niveaux d'un serveur -----
    if ((m = /^\/api\/servers\/([\w-]+)\/levels$/.exec(p))) {
      const s = X.serverFor(user, m[1])
      if (method === 'GET') {
        const mem = s.members[user.id]
        const lvl = levelOf(mem.xp)
        send(res, 200, { enabled: !s.xpOff, me: { xp: mem.xp || 0, level: lvl, from: xpFor(lvl), next: xpFor(lvl + 1) }, levelRoles: s.levelRoles || [] })
        return true
      }
      if (method === 'PATCH') {
        X.need(s, user, 'manage_roles')
        const b = await readBody(req)
        if (b.enabled !== undefined) s.xpOff = !b.enabled
        if (b.levelRoles !== undefined) {
          if (!Array.isArray(b.levelRoles) || b.levelRoles.length > 15) throw bad('15 paliers maximum.')
          s.levelRoles = b.levelRoles.map((x) => ({ level: int(x.level, 1, 100, 'Niveau'), roleId: String(x.roleId) })).filter((x) => s.roles.some((r) => r.id === x.roleId))
          for (const id of Object.keys(s.members)) applyLevelRoles(s, id)
        }
        X.audit(s, user.id, `${user.username} a modifié les rôles de niveau`)
        X.save()
        X.broadcast(s, 'refresh', {})
        send(res, 200, { enabled: !s.xpOff, levelRoles: s.levelRoles || [] })
        return true
      }
    }

    // ----- Rappels -----
    if (p === '/api/reminders' && method === 'GET') {
      send(res, 200, { reminders: (user.reminders || []).sort((a, b) => a.at - b.at) })
      return true
    }
    if (p === '/api/reminders' && method === 'POST') {
      const b = await readBody(req)
      const at = b.in !== undefined ? now() + int(b.in, 1, 525600, 'Délai (minutes)') * 60e3 : Number(b.at)
      if (!Number.isFinite(at)) throw bad('Date invalide.')
      const r = addReminder(user, at, plainLine(b.text, 200, 'Texte') || 'Rappel', { channelId: b.channelId ? String(b.channelId) : null, serverId: b.serverId ? String(b.serverId) : null, messageId: b.messageId ? String(b.messageId) : null })
      send(res, 201, { reminder: r })
      return true
    }
    if ((m = /^\/api\/reminders\/([\w-]+)$/.exec(p)) && method === 'DELETE') {
      user.reminders = (user.reminders || []).filter((r) => r.id !== m[1])
      X.save()
      send(res, 200, { ok: true })
      return true
    }

    // ----- Messages programmés -----
    if (p === '/api/scheduled' && method === 'GET') {
      send(res, 200, { scheduled: (user.scheduled || []).sort((a, b) => a.at - b.at) })
      return true
    }
    if (p === '/api/scheduled' && method === 'POST') {
      const b = await readBody(req)
      const s = X.findChannelServer(user, String(b.channelId))
      const ch = X.channelOf(s, String(b.channelId))
      if (ch.type !== 'text' && ch.type !== 'voice') throw bad('Choisis un salon texte ou vocal.')
      const content = freeText(b.content, s.settings.maxMessageLength, 'Message')
      if (!content) throw bad('Message vide.')
      const at = Number(b.at)
      if (!Number.isFinite(at) || at < now() + 10e3 || at > now() + 30 * 864e5) throw bad('Choisis une date dans les 30 prochains jours.')
      user.scheduled = user.scheduled || []
      if (user.scheduled.length >= 10) throw bad('10 messages programmés maximum.')
      const sc = { id: uid(), channelId: ch.id, serverId: s.id, content, at }
      user.scheduled.push(sc)
      X.save()
      send(res, 201, { scheduled: sc })
      return true
    }
    if ((m = /^\/api\/scheduled\/([\w-]+)$/.exec(p)) && method === 'DELETE') {
      user.scheduled = (user.scheduled || []).filter((x) => x.id !== m[1])
      X.save()
      send(res, 200, { ok: true })
      return true
    }

    // ----- Aperçu de lien / traduction -----
    if (p === '/api/preview' && method === 'GET') {
      const v = await preview(String(url.searchParams.get('url') || ''))
      send(res, 200, { preview: { ...v, image_url: v.image ? `/api/preview-img?u=${encodeURIComponent(v.image)}` : null } })
      return true
    }
    if (p === '/api/translate' && method === 'GET') {
      const text = String(url.searchParams.get('text') || '').slice(0, 480)
      const to = String(url.searchParams.get('to') || 'fr').slice(0, 5)
      if (!text.trim()) throw bad('Rien à traduire.')
      if (!/^[a-z]{2}(-[A-Z]{2})?$/.test(to)) throw bad('Langue invalide.')
      send(res, 200, { text: await translate(text, to) })
      return true
    }

    // ----- Sondages, fils, vocaux, jeux, webhooks (salon) -----
    if ((m = /^\/api\/channels\/([\w-]+)\/polls$/.exec(p)) && method === 'POST') {
      const s = X.findChannelServer(user, m[1])
      const b = await readBody(req)
      send(res, 201, { message: createPoll(s, X.channelOf(s, m[1]), user, b.question, b.options, b.multi, b.hours ? int(b.hours, 1, 168, 'Durée (h)') : 0) })
      return true
    }
    if ((m = /^\/api\/channels\/([\w-]+)\/messages\/([\w-]+)\/vote$/.exec(p)) && method === 'POST') {
      const s = X.findChannelServer(user, m[1])
      X.requireAccepted(s, user)
      const msg = (msgs[m[1]] || []).find((x) => x.id === m[2])
      if (!msg || !msg.poll) throw new HttpError(404, 'Sondage introuvable.')
      const poll = msg.poll
      if (poll.closes && poll.closes < now()) throw bad('Ce sondage est terminé.')
      const b = await readBody(req)
      const picks = [...new Set((Array.isArray(b.options) ? b.options : []).map((x) => int(x, 0, poll.options.length - 1, 'Choix')))]
      if (!poll.multi && picks.length > 1) throw bad('Un seul choix possible.')
      for (const o of poll.options) o.v = o.v.filter((id) => id !== user.id)
      for (const i of picks) poll.options[i].v.push(user.id)
      X.saveMsgs()
      const view = X.msgView(msg, s)
      X.broadcast(s, 'message_edited', view)
      send(res, 200, { message: view })
      return true
    }
    if ((m = /^\/api\/channels\/([\w-]+)\/threads\/([\w-]+)$/.exec(p)) && method === 'GET') {
      const s = X.findChannelServer(user, m[1])
      X.requireAccepted(s, user)
      const list = msgs[m[1]] || []
      const root = list.find((x) => x.id === m[2])
      if (!root) throw new HttpError(404, 'Message introuvable.')
      send(res, 200, { root: X.msgView(root, s), messages: list.filter((x) => x.thread === m[2]).slice(-200).map((x) => X.msgView(x, s)) })
      return true
    }
    if ((m = /^\/api\/channels\/([\w-]+)\/voice-notes$/.exec(p)) && method === 'POST') {
      const s = X.findChannelServer(user, m[1])
      const channel = X.channelOf(s, m[1])
      if (channel.type !== 'text' && channel.type !== 'voice') throw bad('Choisis un salon texte ou vocal.')
      X.checkCanPost(s, user, channel, 'attach_files', '')
      const type = String(req.headers['content-type'] || '').split(';')[0].trim()
      const ext = VN_TYPE[type]
      if (!ext) throw bad('Format audio invalide.')
      checkQuota(4 * 1024 * 1024)
      const buf = await readRaw(req, 4 * 1024 * 1024)
      if (buf.length < 500) throw bad('Message vocal vide.')
      if (!require('./securite.js').matchesMime(buf, type)) throw bad('Message vocal invalide (format non reconnu).')
      const wave = String(url.searchParams.get('wave') || '')
      const dur = Math.max(1, Math.min(180, Number(url.searchParams.get('dur')) || 0))
      if (wave && !/^[0-9]{8,64}$/.test(wave)) throw bad('Forme d\'onde invalide.')
      const file = `${uid()}.${ext}`
      fs.writeFileSync(path.join(X.CLIP_DIR, file), buf)
      diskCache = null
      const thread = checkThread(m[1], url.searchParams.get('thread') || null)
      send(res, 201, { message: X.pushMessage(s, m[1], user, '', { extra: { audio: file, wave, dur }, thread }) })
      return true
    }
    if ((m = /^\/api\/channels\/([\w-]+)\/messages\/([\w-]+)\/game$/.exec(p)) && method === 'POST') {
      const s = X.findChannelServer(user, m[1])
      X.requireAccepted(s, user)
      const msg = (msgs[m[1]] || []).find((x) => x.id === m[2])
      if (!msg || !msg.game) throw new HttpError(404, 'Partie introuvable.')
      const b = await readBody(req)
      send(res, 200, { message: playGame(s, m[1], msg, user, b) })
      return true
    }
    if ((m = /^\/api\/servers\/([\w-]+)\/webhooks$/.exec(p))) {
      const s = X.serverFor(user, m[1])
      X.need(s, user, 'manage_channels')
      s.webhooks ??= []
      if (method === 'GET') { send(res, 200, { webhooks: s.webhooks.map((h) => ({ id: h.id, name: h.name, channelId: h.channelId, url: `/api/webhooks/${h.token}` })) }); return true }
      if (method === 'POST') {
        const b = await readBody(req)
        const ch = X.channelOf(s, String(b.channelId))
        if (!ch || ch.type !== 'text') throw bad('Choisis un salon texte.')
        if (s.webhooks.length >= 10) throw bad('10 webhooks maximum.')
        const h = { id: uid(), token: crypto.randomBytes(24).toString('hex'), name: plainLine(b.name || 'Webhook', 32, 'Nom') || 'Webhook', channelId: ch.id, by: user.id }
        s.webhooks.push(h)
        X.audit(s, user.id, `${user.username} a créé un webhook dans #${ch.name}`)
        X.save()
        send(res, 201, { webhook: { id: h.id, name: h.name, channelId: h.channelId, url: `/api/webhooks/${h.token}` } })
        return true
      }
    }
    if ((m = /^\/api\/servers\/([\w-]+)\/webhooks\/([\w-]+)$/.exec(p)) && method === 'DELETE') {
      const s = X.serverFor(user, m[1])
      X.need(s, user, 'manage_channels')
      s.webhooks = (s.webhooks || []).filter((h) => h.id !== m[2])
      X.save()
      send(res, 200, { ok: true })
      return true
    }
    if ((m = /^\/api\/channels\/([\w-]+)\/ttl$/.exec(p)) && method === 'PUT') {
      const s = X.findChannelServer(user, m[1])
      X.need(s, user, 'manage_channels')
      const ch = X.channelOf(s, m[1])
      const b = await readBody(req)
      ch.ttlHours = int(b.hours, 0, 8760, 'Durée de vie (h)')
      X.audit(s, user.id, `${user.username} a réglé les messages éphémères de #${ch.name} (${ch.ttlHours ? ch.ttlHours + ' h' : 'désactivés'})`)
      X.save()
      X.broadcast(s, 'refresh', {})
      send(res, 200, { server: X.serverView(s, user) })
      return true
    }
    return false
  }

  return { pub, handle, extraView, fixAuthor, afterPush, onDelete, checkThread, command, checkQuota, checkBuy, priceOf, dailyShop, levelOf, backupNow, statusInfo, seasonsView, BOUT: BOUT.SEASONS, VN_MIME }
}
