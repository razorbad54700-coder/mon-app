// Notifications sur le téléphone (Firebase Cloud Messaging, API « HTTP v1 »), sans aucune dépendance.
// Il faut un compte Firebase gratuit : voir LISEZMOI.txt, section « NOTIFICATIONS SUR LE TÉLÉPHONE ».
// La clé de service est lue dans data/firebase-key.json (ou config.fcmKeyFile).
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

module.exports = function createPush({ config, db, save, dataDir, log = console.log }) {
  const keyFile = () => path.resolve(dataDir, config.fcmKeyFile || 'firebase-key.json')
  let key = null
  let keyTried = 0
  function loadKey() {
    if (key) return key
    if (Date.now() - keyTried < 30000) return null
    keyTried = Date.now()
    try {
      const j = JSON.parse(fs.readFileSync(keyFile(), 'utf8'))
      if (j.client_email && j.private_key && j.project_id) key = j
      else log('Notifications téléphone : firebase-key.json incomplet (client_email, private_key, project_id attendus).')
    } catch { /* pas de clé : fonction désactivée */ }
    return key
  }
  const enabled = () => Boolean(loadKey())

  const b64u = (x) => Buffer.from(x).toString('base64url')
  let tok = { value: '', exp: 0 }
  async function accessToken(k) {
    if (tok.value && Date.now() < tok.exp - 60000) return tok.value
    const now = Math.floor(Date.now() / 1000)
    const aud = k.token_uri || config.googleTokenUrl || 'https://oauth2.googleapis.com/token'
    const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
    const body = b64u(JSON.stringify({ iss: k.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud, iat: now, exp: now + 3600 }))
    const sig = crypto.createSign('RSA-SHA256').update(head + '.' + body).sign(k.private_key).toString('base64url')
    const r = await fetch(aud, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + body + '.' + sig }),
      signal: AbortSignal.timeout(10000),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok || !j.access_token) throw new Error('jeton Google refusé : ' + (j.error_description || j.error || r.status))
    tok = { value: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 }
    return tok.value
  }

  // --- enregistrement des téléphones ---
  const MAX_TOKENS = 5
  function register(user, token, on = true) {
    if (typeof token !== 'string' || token.length < 20 || token.length > 400) return false
    const list = (user.pushTokens ??= [])
    const i = list.findIndex((t) => t.token === token)
    if (i >= 0) { list[i].at = Date.now(); list[i].on = on }
    else {
      list.push({ token, at: Date.now(), on })
      while (list.length > MAX_TOKENS) list.shift()
    }
    save()
    return true
  }
  function unregister(user, token) {
    const before = (user.pushTokens || []).length
    user.pushTokens = (user.pushTokens || []).filter((t) => t.token !== token)
    if (user.pushTokens.length !== before) save()
  }

  const clean = (s, max) => String(s || '').replace(/<@([\w-]{8,40})>/g, (_m, id) => '@' + (db.users[id]?.username || '…')).replace(/\s+/g, ' ').trim().slice(0, max)
  // anti-rafale : 1 notification par conversation toutes les 4 s, par personne
  const last = new Map()
  async function toUser(userId, { title, body, channelId = '', serverId = '', kind = 'message' }) {
    const k = loadKey()
    const u = db.users[userId]
    if (!k || !u || u.disabled || u.status === 'dnd') return 0
    const tokens = (u.pushTokens || []).filter((t) => t.on !== false)
    if (!tokens.length) return 0
    const gate = userId + '|' + channelId
    if (Date.now() - (last.get(gate) || 0) < 4000) return 0
    last.set(gate, Date.now())
    if (last.size > 5000) last.clear()
    let sent = 0
    let at
    try { at = await accessToken(k) } catch (e) { log('Notifications téléphone : ' + e.message); return 0 }
    const api = config.fcmApi || 'https://fcm.googleapis.com'
    for (const t of tokens) {
      try {
        const r = await fetch(`${api}/v1/projects/${encodeURIComponent(k.project_id)}/messages:send`, {
          method: 'POST', headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: {
            token: t.token,
            notification: { title: clean(title, 80), body: clean(body, 160) },
            data: { kind, channelId: String(channelId), serverId: String(serverId) },
            android: { priority: 'HIGH', notification: { channel_id: 'messages', tag: String(channelId || kind) } },
          } }),
          signal: AbortSignal.timeout(10000),
        })
        if (r.ok) sent++
        else {
          const j = await r.json().catch(() => ({}))
          const st = j.error?.status || ''
          if (r.status === 404 || st === 'NOT_FOUND' || st === 'UNREGISTERED' || (r.status === 400 && st === 'INVALID_ARGUMENT')) unregister(u, t.token)
          else log('Notifications téléphone : FCM ' + r.status + ' ' + st)
        }
      } catch (e) { log('Notifications téléphone : ' + e.message) }
    }
    return sent
  }
  const fire = (userId, n) => { if (enabled()) toUser(userId, n).catch(() => {}) }
  return { enabled, register, unregister, toUser, fire, _loadKey: loadKey }
}
