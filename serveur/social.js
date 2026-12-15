// Fonctions sociales (v0.18) : résumé de fin d'année, statut Minecraft, Steam « joue à », recherche de joueurs.
const net = require('net')
const dns = require('dns').promises

module.exports = function init(X) {
  const { db, msgs, config, send, readBody, bad, HttpError, save, saveMsgs, FOUNDER_ID } = X
  const now = () => Date.now()
  const line = (v, max, label) => X.freeText(v, max, label).replace(/\n/g, ' ').trim()

  // =====================================================================
  // 1. RÉSUMÉ DE L'ANNÉE (« Wrapped »)
  // =====================================================================
  const wrapCache = new Map()
  const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
  function wrapped(user, year) {
    const key = user.id + ':' + year
    const hit = wrapCache.get(key)
    if (hit && now() - hit.at < 10 * 60e3) return hit.data
    const from = new Date(year, 0, 1).getTime()
    const to = new Date(year + 1, 0, 1).getTime()
    const names = {}
    for (const s of Object.values(db.servers)) {
      if (!s.members[user.id]) continue
      for (const c of s.channels) names[c.id] = { name: c.name, server: s.name }
    }
    const perChan = {}, hours = Array(24).fill(0), wd = Array(7).fill(0), emojis = {}
    const days = new Set()
    let total = 0, words = 0, images = 0, dm = 0, reacts = 0, best = null
    for (const [cid, list] of Object.entries(msgs)) {
      const isDm = cid.startsWith('dm')
      for (const m of list) {
        if (m.author !== user.id || m.system || m.created < from || m.created >= to) continue
        total++
        const d = new Date(m.created)
        days.add(d.toLocaleDateString('sv'))
        hours[d.getHours()]++
        wd[d.getDay()]++
        words += m.content ? m.content.split(/\s+/).filter(Boolean).length : 0
        if (m.image) images++
        if (isDm) dm++
        else if (names[cid]) perChan[cid] = (perChan[cid] || 0) + 1
        let r = 0
        for (const [e, arr] of Object.entries(m.reactions || {})) {
          const n = Array.isArray(arr) ? arr.length : 0
          r += n
          emojis[e] = (emojis[e] || 0) + n
        }
        reacts += r
        if (r > 0 && !isDm && (!best || r > best.reactions)) best = { text: String(m.content || '').slice(0, 140), reactions: r, channel: names[cid]?.name || '' }
      }
    }
    // plus longue série de jours consécutifs avec au moins un message
    const sorted = [...days].sort()
    let longest = 0, run = 0, prev = null
    for (const d of sorted) {
      const t = new Date(d + 'T12:00:00').getTime()
      run = prev !== null && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1
      longest = Math.max(longest, run)
      prev = t
    }
    const top = (obj, n) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n)
    const hourBest = hours.indexOf(Math.max(...hours))
    const dayBest = wd.indexOf(Math.max(...wd))
    const data = {
      year, messages: total, words, images, privateMessages: dm, activeDays: days.size, longestRun: longest,
      busiestHour: total ? hourBest : null, busiestDay: total ? DAYS[dayBest] : null,
      topChannels: top(perChan, 3).map(([c, n]) => ({ name: names[c].name, server: names[c].server, count: n })),
      reactionsReceived: reacts, topEmojis: top(emojis, 3).filter(([, n]) => n > 0).map(([e, n]) => ({ emoji: e, count: n })),
      bestMessage: best,
      coinsEarned: user.stats?.earned || 0, badges: (user.badges || []).length, bestDailyStreak: user.stats?.maxStreak || 0,
      note: 'Calculé à partir des messages encore conservés sur le serveur.',
    }
    wrapCache.set(key, { at: now(), data })
    return data
  }

  // =====================================================================
  // 2. STATUT MINECRAFT (Server List Ping, sans rien installer)
  // =====================================================================
  const varint = (n) => { const o = []; do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; o.push(b) } while (n); return Buffer.from(o) }
  const packet = (id, body) => { const p = Buffer.concat([varint(id), body]); return Buffer.concat([varint(p.length), p]) }
  const isPrivateIp = (ip) => {
    if (net.isIPv4(ip)) {
      const [a, b] = ip.split('.').map(Number)
      return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127)
    }
    const l = ip.toLowerCase()
    return l === '::1' || l === '::' || l.startsWith('fc') || l.startsWith('fd') || l.startsWith('fe80') || l.startsWith('::ffff:')
  }
  function readVarint(buf, pos) {
    let n = 0, shift = 0
    for (let i = 0; i < 5; i++) {
      if (pos + i >= buf.length) return null
      const b = buf[pos + i]
      n |= (b & 0x7f) << shift
      if (!(b & 0x80)) return { n, len: i + 1 }
      shift += 7
    }
    throw new Error('varint invalide')
  }
  const motdText = (d) => {
    if (!d) return ''
    if (typeof d === 'string') return d
    return String(d.text || '') + (Array.isArray(d.extra) ? d.extra.map(motdText).join('') : '')
  }
  function mcPing(host, port, ip, timeout = 4000) {
    return new Promise((resolve, reject) => {
      const sock = net.connect({ host: ip, port })
      let buf = Buffer.alloc(0)
      let done = false
      const end = (err, val) => { if (done) return; done = true; sock.destroy(); err ? reject(err) : resolve(val) }
      sock.setTimeout(timeout, () => end(new Error('pas de réponse')))
      sock.on('error', (e) => end(e))
      sock.on('connect', () => {
        const h = Buffer.from(host, 'utf8')
        const portBuf = Buffer.alloc(2); portBuf.writeUInt16BE(port)
        sock.write(Buffer.concat([packet(0, Buffer.concat([varint(767), varint(h.length), h, portBuf, varint(1)])), packet(0, Buffer.alloc(0))]))
      })
      sock.on('data', (d) => {
        buf = Buffer.concat([buf, d])
        if (buf.length > 200000) return end(new Error('réponse trop grosse'))
        try {
          const len = readVarint(buf, 0)
          if (!len || buf.length < len.n + len.len) return
          let pos = len.len
          const id = readVarint(buf, pos); pos += id.len
          if (id.n !== 0) return end(new Error('réponse inattendue'))
          const jl = readVarint(buf, pos); pos += jl.len
          if (buf.length < pos + jl.n) return
          const j = JSON.parse(buf.slice(pos, pos + jl.n).toString('utf8'))
          end(null, {
            online: Number(j.players?.online) || 0, max: Number(j.players?.max) || 0,
            version: String(j.version?.name || '').slice(0, 40), motd: motdText(j.description).replace(/§./g, '').slice(0, 120),
            players: (j.players?.sample || []).slice(0, 12).map((p) => String(p.name || '').slice(0, 20)),
          })
        } catch (e) { end(e) }
      })
    })
  }
  const mcCache = new Map()
  async function mcStatus(s) {
    const c = s.minecraft
    if (!c) return { configured: false }
    const hit = mcCache.get(s.id)
    if (hit && hit.key === c.host + ':' + c.port && now() - hit.at < 30e3) return hit.data
    let data
    try {
      const addr = net.isIP(c.host) ? c.host : (await dns.lookup(c.host)).address
      if (isPrivateIp(addr) && !c.local) throw new Error('adresse locale non autorisée')
      data = { configured: true, host: c.host, port: c.port, up: true, ...(await mcPing(c.host, c.port, addr)) }
    } catch (e) {
      data = { configured: true, host: c.host, port: c.port, up: false, error: String(e.message || e).slice(0, 80) }
    }
    mcCache.set(s.id, { key: c.host + ':' + c.port, at: now(), data })
    return data
  }

  // =====================================================================
  // 3. STEAM : « joue à … » automatique (compte lié volontairement)
  // =====================================================================
  const steamBase = () => config.steamApi || 'https://api.steampowered.com'
  async function steamPoll() {
    if (!config.steamKey) return
    const linked = Object.values(db.users).filter((u) => u.steamId)
    for (let i = 0; i < linked.length; i += 100) {
      const chunk = linked.slice(i, i + 100)
      try {
        const r = await fetch(`${steamBase()}/ISteamUser/GetPlayerSummaries/v2/?key=${encodeURIComponent(config.steamKey)}&steamids=${chunk.map((u) => u.steamId).join(',')}`, { signal: AbortSignal.timeout(8000) })
        if (!r.ok) continue
        const players = (await r.json())?.response?.players || []
        const by = Object.fromEntries(players.map((p) => [p.steamid, p]))
        let changed = false
        for (const u of chunk) {
          const g = by[u.steamId]?.gameextrainfo
          if (g) {
            const nm = String(g).slice(0, 64)
            if (u.activity && u.activity.manual) continue
            if (!u.activity || u.activity.name !== nm) { u.activity = { name: nm, since: now(), steam: true }; changed = true }
          } else if (u.activity && u.activity.steam) { delete u.activity; changed = true }
        }
        if (changed) save()
      } catch { /* Steam injoignable : on réessaie à la prochaine minute */ }
    }
  }
  const steamTimer = setInterval(() => { void steamPoll() }, Number(config.steamIntervalMs) || 60e3)
  steamTimer.unref()

  // =====================================================================
  // 4. RECHERCHE DE JOUEURS (LFG)
  // =====================================================================
  const lfgView = (m) => {
    const l = m.lfg
    return {
      game: l.game, slots: l.slots, note: l.note, closes: l.closes || null, closed: Boolean(l.closed || (l.closes && l.closes < now())),
      players: l.players.map((id) => ({ id, username: db.users[id]?.username || 'Ancien membre' })), host: l.host,
    }
  }
  function extraView(m) { return m.lfg ? { lfg: lfgView(m) } : {} }

  // =====================================================================
  // 5. REGARDER UNE VIDÉO ENSEMBLE (YouTube synchronisé dans un salon vocal)
  // =====================================================================
  const watch = new Map() // idSalon -> { videoId, playing, t, at, by }
  const watchPos = (w) => (w.playing ? w.t + (now() - w.at) / 1000 : w.t)
  const watchView = (w) => ({ videoId: w.videoId, playing: w.playing, t: Math.round(watchPos(w) * 10) / 10, by: db.users[w.by]?.username || '', at: now() })
  function myVoiceChannel(user) {
    const cid = X.voiceChannelOf(user.id)
    if (!cid) throw bad("Rejoins d'abord le salon vocal.")
    if (!watch.has(cid)) return { cid, w: null }
    return { cid, w: watch.get(cid) }
  }
  const purgeWatch = () => { for (const cid of [...watch.keys()]) if (!X.voice[cid]) watch.delete(cid) }

  async function handle(req, res, p, method, url, user) {
    let m
    if (p === '/api/voice/watch' && method === 'GET') {
      purgeWatch()
      const cid = X.voiceChannelOf(user.id)
      send(res, 200, { state: cid && watch.has(cid) ? watchView(watch.get(cid)) : null }); return true
    }
    if (p === '/api/voice/watch' && method === 'POST') {
      purgeWatch()
      const { cid, w } = myVoiceChannel(user)
      const b = await readBody(req)
      const s = X.serverOfChannel(cid)
      let next = w
      if (b.action === 'load') {
        const id = String(b.videoId || '')
        if (!/^[\w-]{11}$/.test(id)) throw bad('Lien YouTube invalide.')
        next = { videoId: id, playing: true, t: 0, at: now(), by: user.id }
      } else if (!w) throw bad("Aucune vidéo n'est lancée.")
      else if (b.action === 'play') next = { ...w, playing: true, t: Math.max(0, Number(b.t) || 0), at: now(), by: user.id }
      else if (b.action === 'pause') next = { ...w, playing: false, t: Math.max(0, Number(b.t) || 0), at: now(), by: user.id }
      else if (b.action === 'seek') next = { ...w, t: Math.max(0, Number(b.t) || 0), at: now(), by: user.id }
      else if (b.action === 'stop') next = null
      else throw bad('Action inconnue.')
      if (next) watch.set(cid, next); else watch.delete(cid)
      X.broadcast(s, 'watch', { channelId: cid, state: next ? watchView(next) : null })
      send(res, 200, { state: next ? watchView(next) : null }); return true
    }
    if (p === '/api/me/wrapped' && method === 'GET') {
      const y = Number(url.searchParams.get('year')) || new Date().getFullYear()
      if (!Number.isInteger(y) || y < 2020 || y > 2100) throw bad('Année invalide.')
      send(res, 200, wrapped(user, y)); return true
    }
    if (p === '/api/me/steam' && method === 'GET') { send(res, 200, { available: Boolean(config.steamKey), steamId: user.steamId || null }); return true }
    if (p === '/api/me/steam' && method === 'PUT') {
      if (!config.steamKey) throw bad("Steam n'est pas activé sur ce serveur.")
      const b = await readBody(req)
      const id = String(b.steamId || '').trim()
      if (!/^7656119\d{10}$/.test(id)) throw bad('Identifiant Steam invalide : il fait 17 chiffres et commence par 7656119.')
      user.steamId = id; save(); void steamPoll()
      send(res, 200, { steamId: id }); return true
    }
    if (p === '/api/me/steam' && method === 'DELETE') {
      delete user.steamId
      if (user.activity && user.activity.steam) delete user.activity
      save(); send(res, 200, { steamId: null }); return true
    }
    if ((m = /^\/api\/servers\/([\w-]+)\/minecraft$/.exec(p))) {
      const s = X.serverFor(user, m[1])
      if (method === 'GET') { send(res, 200, await mcStatus(s)); return true }
      if (method === 'PUT') {
        X.need(s, user, 'manage_server')
        const b = await readBody(req)
        if (!b.host) { delete s.minecraft; save(); send(res, 200, { configured: false }); return true }
        const host = String(b.host).trim().toLowerCase()
        const port = Number(b.port) || 25565
        if (!/^[a-z0-9.-]{1,100}$/.test(host) || !Number.isInteger(port) || port < 1 || port > 65535) throw bad('Adresse invalide (ex : mc.monserveur.fr).')
        s.minecraft = { host, port, local: user.id === FOUNDER_ID }
        mcCache.delete(s.id)
        save()
        send(res, 200, await mcStatus(s)); return true
      }
    }
    if ((m = /^\/api\/channels\/([\w-]+)\/lfg$/.exec(p)) && method === 'POST') {
      const s = X.findChannelServer(user, m[1])
      const ch = X.channelOf(s, m[1])
      if (ch.type !== 'text' && ch.type !== 'voice') throw bad('Choisis un salon texte ou vocal.')
      const b = await readBody(req)
      const game = line(b.game, 60, 'Jeu')
      if (!game) throw bad('Indique le jeu.')
      const note = line(b.note || '', 140, 'Précision')
      const slots = Number(b.slots)
      if (!Number.isInteger(slots) || slots < 2 || slots > 20) throw bad('Nombre de places : 2 à 20 (toi compris).')
      const mins = Number(b.minutes) || 120
      if (!Number.isInteger(mins) || mins < 10 || mins > 1440) throw bad('Durée : 10 à 1440 minutes.')
      X.checkCanPost(s, user, ch, null, game)
      const view = X.pushMessage(s, ch.id, user, `🎮 Cherche des joueurs pour ${game}`, { extra: { lfg: { game, slots, note, host: user.id, players: [user.id], closes: now() + mins * 60e3, closed: false } } })
      send(res, 201, { message: view }); return true
    }
    if ((m = /^\/api\/channels\/([\w-]+)\/messages\/([\w-]+)\/lfg$/.exec(p)) && method === 'POST') {
      const s = X.findChannelServer(user, m[1])
      X.requireAccepted(s, user)
      const msg = (msgs[m[1]] || []).find((x) => x.id === m[2])
      if (!msg || !msg.lfg) throw new HttpError(404, 'Annonce introuvable.')
      const l = msg.lfg
      const b = await readBody(req)
      const open = !l.closed && !(l.closes && l.closes < now())
      if (b.action === 'join') {
        if (!open) throw bad('Cette annonce est terminée.')
        if (l.players.includes(user.id)) throw bad('Tu es déjà dans le groupe.')
        if (l.players.length >= l.slots) throw bad('Le groupe est complet.')
        l.players.push(user.id)
        const host = db.users[l.host]
        if (host && host.id !== user.id) X.notify(host, `🎮 ${user.username} rejoint ton groupe ${l.game} (${l.players.length}/${l.slots})`)
        if (l.players.length >= l.slots) l.closed = true
      } else if (b.action === 'leave') {
        if (l.host === user.id) throw bad("L'organisateur doit fermer l'annonce.")
        l.players = l.players.filter((id) => id !== user.id)
      } else if (b.action === 'close') {
        if (l.host !== user.id && !X.has(s, user.id, 'manage_messages')) throw X.forbidden()
        l.closed = true
      } else throw bad('Action inconnue.')
      saveMsgs()
      const view = X.msgView(msg, s)
      X.broadcast(s, 'message_edited', view)
      send(res, 200, { message: view }); return true
    }
    return false
  }
  return { handle, extraView, _watch: watch, wrapped, mcPing, steamPoll, isPrivateIp }
}
