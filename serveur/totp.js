// Double sécurité par code à 6 chiffres (TOTP, RFC 6238) : compatible Google Authenticator, Microsoft Authenticator,
// Aegis, 2FAS, Authy… Aucune dépendance.
const crypto = require('crypto')

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
function b32encode(buf) {
  let bits = ''
  for (const b of buf) bits += b.toString(2).padStart(8, '0')
  let out = ''
  for (let i = 0; i < bits.length; i += 5) out += ALPHA[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)]
  return out
}
function b32decode(str) {
  let bits = ''
  for (const ch of String(str).toUpperCase().replace(/[\s=-]/g, '')) {
    const v = ALPHA.indexOf(ch)
    if (v < 0) throw new Error('base32 invalide')
    bits += v.toString(2).padStart(5, '0')
  }
  const out = []
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2))
  return Buffer.from(out)
}
const newSecret = () => b32encode(crypto.randomBytes(20)) // 160 bits

function hotp(secretBuf, counter, digits = 6, algo = 'sha1') {
  const c = Buffer.alloc(8)
  c.writeBigUInt64BE(BigInt(counter))
  const h = crypto.createHmac(algo, secretBuf).update(c).digest()
  const o = h[h.length - 1] & 15
  const code = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]
  return String(code % 10 ** digits).padStart(digits, '0')
}
const stepOf = (t = Date.now(), period = 30) => Math.floor(t / 1000 / period)
// renvoie le « pas » de temps accepté (pour interdire de réutiliser le même code), ou null
function verify(secretB32, code, { t = Date.now(), window = 1, lastStep = -1, digits = 6, period = 30 } = {}) {
  const c = String(code || '').replace(/\s/g, '')
  if (!/^\d{6}$/.test(c)) return null
  const key = b32decode(secretB32)
  const now = stepOf(t, period)
  for (let d = -window; d <= window; d++) {
    const step = now + d
    if (step <= lastStep) continue
    const good = hotp(key, step, digits)
    if (crypto.timingSafeEqual(Buffer.from(good), Buffer.from(c))) return step
  }
  return null
}
const uri = (secret, account, issuer = 'MonApp') =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`

// codes de secours à usage unique (ex : « k3f9-x7m2 »)
const BK = 'abcdefghjkmnpqrstuvwxyz23456789'
function backupCodes(n = 10) {
  return Array.from({ length: n }, () => {
    const r = crypto.randomBytes(8)
    const s = Array.from(r, (b) => BK[b % BK.length]).join('')
    return s.slice(0, 4) + '-' + s.slice(4)
  })
}
const hashCode = (c) => crypto.createHash('sha256').update(String(c).toLowerCase().replace(/[\s-]/g, '')).digest('hex')

// chiffrement du secret dans la base (clé gardée dans un fichier à part)
function box(key32) {
  return {
    enc(text) {
      const iv = crypto.randomBytes(12)
      const c = crypto.createCipheriv('aes-256-gcm', key32, iv)
      const ct = Buffer.concat([c.update(text, 'utf8'), c.final()])
      return 'v1:' + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64')
    },
    dec(s) {
      const b = Buffer.from(String(s).replace(/^v1:/, ''), 'base64')
      const d = crypto.createDecipheriv('aes-256-gcm', key32, b.subarray(0, 12))
      d.setAuthTag(b.subarray(12, 28))
      return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')
    },
  }
}
module.exports = { b32encode, b32decode, newSecret, hotp, verify, stepOf, uri, backupCodes, hashCode, box }
