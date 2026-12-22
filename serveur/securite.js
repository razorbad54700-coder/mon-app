'use strict'
// MonApp — protections du serveur (v0.21.0).
// Tout ce qui sert à se défendre est ici, séparé de server.js pour pouvoir être testé seul :
//  - adresse réelle du visiteur (sans se laisser tromper par un en-tête falsifié)
//  - blocage des essais de mot de passe répétés (par adresse ET par compte)
//  - calcul des mots de passe sans figer le serveur
//  - règles de mot de passe
//  - vérification du vrai contenu des fichiers envoyés
//  - limites de requêtes
//  - en-têtes de sécurité (dont la politique de contenu de l'appli web)
//  - jetons à usage unique pour la connexion temps réel
const crypto = require('crypto')

const isLoopback = (a) => a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1'

// ---------- Adresse du visiteur ----------
// - connexion directe : on prend l'adresse de la prise réseau ;
// - derrière un tunnel local (Tailscale, cloudflared) : le relais AJOUTE l'adresse du visiteur à la fin
//   de X-Forwarded-For, donc on lit le DERNIER élément (le premier peut être inventé par le visiteur) ;
// - cf-connecting-ip n'est cru que si on sait que Cloudflare est devant (tunnel Cloudflare) ;
// - hébergeur avec relais (config.trustProxy = true) : config.proxyHops (nombre de relais) si indiqué,
//   sinon l'ancien comportement (cf-connecting-ip, sinon premier élément de X-Forwarded-For).
function makeClientIp(getConfig, isCloudflareTunnel) {
  return function clientIp(req) {
    const remote = req.socket.remoteAddress
    const cfg = getConfig()
    const xff = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean)
    if (isLoopback(remote)) {
      const cf = String(req.headers['cf-connecting-ip'] || '').trim()
      if (cf && isCloudflareTunnel()) return cf
      if (xff.length) return xff[xff.length - 1]
      return remote
    }
    if (cfg.trustProxy === true) {
      const hops = Number(cfg.proxyHops)
      if (hops >= 1 && xff.length) return xff[Math.max(0, xff.length - hops)]
      const cf = String(req.headers['cf-connecting-ip'] || '').trim()
      if (cf) return cf
      if (xff.length) return xff[0]
    }
    return remote
  }
}

// ---------- Essais de mot de passe ----------
// Une adresse qui échoue 5 fois sur un compte est bloquée 15 min sur ce compte.
// Un compte visé par 15 échecs (de n'importe où) en 15 min se met en pause 5 min.
// Les pseudos qui n'existent pas comptent pareil : impossible de deviner qui est inscrit.
function makeLoginGuard(now = () => Date.now()) {
  const byIp = new Map()   // "ip|compte" -> { n, first, until }
  const byAcct = new Map() // compte -> { n, first, until }
  const WIN = 15 * 60e3
  const bucket = (map, key) => {
    let b = map.get(key)
    if (!b || (now() - b.first > WIN && now() > (b.until || 0))) { b = { n: 0, first: now(), until: 0 }; map.set(key, b) }
    return b
  }
  const wait = (ms) => Math.max(1, Math.ceil(ms / 60e3))
  return {
    // lève { status, message } si on doit refuser sans même tester le mot de passe
    check(ip, acct) {
      const a = byIp.get(`${ip}|${acct}`), g = byAcct.get(acct), t = now()
      if (a && a.until > t) return { retry: wait(a.until - t), msg: `Trop d'essais depuis cette connexion. Réessaie dans ${wait(a.until - t)} min.` }
      if (g && g.until > t) return { retry: wait(g.until - t), msg: `Ce compte reçoit trop d'essais. Réessaie dans ${wait(g.until - t)} min.` }
      return null
    },
    fail(ip, acct) {
      const a = bucket(byIp, `${ip}|${acct}`), g = bucket(byAcct, acct)
      if (++a.n >= 5) a.until = now() + 15 * 60e3
      if (++g.n >= 15) g.until = now() + 5 * 60e3
    },
    ok(ip, acct) { byIp.delete(`${ip}|${acct}`) },
    sweep() {
      const t = now()
      for (const [k, v] of byIp) if (t - v.first > WIN && t > v.until) byIp.delete(k)
      for (const [k, v] of byAcct) if (t - v.first > WIN && t > v.until) byAcct.delete(k)
    },
    size: () => byIp.size + byAcct.size,
  }
}

// ---------- Calcul des mots de passe sans figer le serveur ----------
// scrypt « synchrone » bloque tout le serveur pendant ~60 ms. Ici : en arrière-plan, 2 à la fois,
// avec une file d'attente limitée (au-delà, on répond « réessaie » plutôt que de s'écrouler).
function makeHasher({ parallel = 2, queueMax = 30 } = {}) {
  let running = 0
  const queue = []
  const pump = () => {
    while (running < parallel && queue.length) {
      const job = queue.shift()
      running++
      crypto.scrypt(job.pw, job.salt, 64, (err, key) => {
        running--
        err ? job.reject(err) : job.resolve(key.toString('hex'))
        pump()
      })
    }
  }
  return function hashAsync(password, salt) {
    return new Promise((resolve, reject) => {
      if (queue.length >= queueMax) { const e = new Error('busy'); e.code = 'BUSY'; return reject(e) }
      queue.push({ pw: password, salt, resolve, reject })
      pump()
    })
  }
}

// ---------- Règles de mot de passe ----------
const COMMON = new Set(('password,password1,password123,motdepasse,motdepasse1,mot2passe,azerty,azerty123,azertyui,azertyuiop,qwerty,qwerty123,qwertyui,qwertyuiop,12345678,123456789,1234567890,' +
  '11111111,00000000,87654321,iloveyou,jetaime,bonjour1,bonjour123,soleil123,monapp,monapp123,discord1,discord123,minecraft,fortnite1,football,doudou123,chocolat1,superman,princesse,admin123,letmein1,welcome1').split(','))
function checkPassword(pw, username = '') {
  if (typeof pw !== 'string') return 'Mot de passe invalide.'
  if (pw.length < 8) return 'Le mot de passe doit faire au moins 8 caractères.'
  if (pw.length > 200) return 'Mot de passe trop long (200 caractères max).'
  const low = pw.toLowerCase()
  if (COMMON.has(low) || /^(.)\1+$/.test(pw) || '0123456789012345'.includes(low) || 'abcdefghijklmnopqrstuvwxyz'.includes(low))
    return 'Ce mot de passe est trop courant. Choisis-en un moins facile à deviner.'
  if (username && low === String(username).toLowerCase()) return 'Le mot de passe ne doit pas être ton pseudo.'
  return null
}

// ---------- Vrai type d'un fichier (on ne croit pas l'étiquette envoyée) ----------
function sniff(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null
  if (buf[0] === 0x89 && buf.toString('latin1', 1, 4) === 'PNG') return 'png'
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg'
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp'
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WAVE') return 'wav'
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'webm'
  if (buf.toString('latin1', 0, 4) === 'OggS') return 'ogg'
  if (buf.toString('latin1', 4, 8) === 'ftyp') return 'mp4' // m4a / mp4 (iPhone)
  if (buf.toString('latin1', 0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return 'mp3'
  return null
}
const MIME_KIND = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'video/webm': 'webm', 'audio/webm': 'webm', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/ogg': 'ogg', 'audio/mp4': 'mp4', 'video/mp4': 'mp4' }
// true si le contenu correspond bien à ce que le fichier prétend être
function matchesMime(buf, mime) {
  const want = MIME_KIND[String(mime).toLowerCase()]
  return Boolean(want) && sniff(buf) === want
}

// ---------- Limites de requêtes ----------
// Fenêtre d'une minute par clé. Renvoie false quand la limite est dépassée.
function makeRateLimiter(max, windowMs = 60e3, now = () => Date.now()) {
  const m = new Map()
  return {
    hit(key) {
      const t = now()
      let b = m.get(key)
      if (!b || t > b.reset) { b = { n: 0, reset: t + windowMs }; m.set(key, b) }
      return ++b.n <= max
    },
    sweep() { const t = now(); for (const [k, v] of m) if (t > v.reset) m.delete(k) },
    size: () => m.size,
  }
}

// ---------- Jetons à usage unique pour la connexion temps réel ----------
// Mettre le jeton de session dans l'adresse (?token=…) le laisse dans les journaux des relais.
// À la place : l'appli demande un « ticket » (valable 30 s, une seule fois) et l'utilise dans l'adresse.
function makeTickets(now = () => Date.now()) {
  const m = new Map()
  return {
    issue(userId) {
      for (const [k, v] of m) if (v.exp < now()) m.delete(k)
      if (m.size > 5000) m.delete(m.keys().next().value)
      const t = crypto.randomBytes(24).toString('hex')
      m.set(t, { userId, exp: now() + 30e3 })
      return t
    },
    use(t) {
      const v = m.get(String(t || ''))
      if (!v) return null
      m.delete(t)
      return v.exp >= now() ? v.userId : null
    },
    size: () => m.size,
  }
}

// ---------- En-têtes de sécurité ----------
const PERMISSIONS = 'camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=(), usb=(), serial=()'
function baseHeaders(isHttps) {
  const h = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': PERMISSIONS,
    'Cross-Origin-Resource-Policy': 'cross-origin', // l'appli (autre origine) charge images et sons du serveur
  }
  if (isHttps) h['Strict-Transport-Security'] = 'max-age=15552000'
  return h
}
// Politique de contenu de l'appli web servie par le serveur. Les petits scripts « en ligne » de la page
// (écran de lancement) sont autorisés un par un grâce à leur empreinte, pas en bloc.
function cspFor(html) {
  const hashes = []
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi
  let m
  while ((m = re.exec(html))) hashes.push(`'sha256-${crypto.createHash('sha256').update(m[1], 'utf8').digest('base64')}'`)
  return [
    "default-src 'self'",
    `script-src 'self' ${hashes.join(' ')} https://www.youtube.com https://s.ytimg.com https://accounts.google.com`.replace(/\s+/g, ' ').trim(),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self'",
    'frame-src https://www.youtube.com https://www.youtube-nocookie.com https://accounts.google.com',
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')
}

module.exports = { isLoopback, makeClientIp, makeLoginGuard, makeHasher, checkPassword, sniff, matchesMime, makeRateLimiter, makeTickets, baseHeaders, cspFor }
