'use strict'
// Sauvegarde automatique des données dans une « release » d'un dépôt GitHub PRIVÉ.
// Sert aux hébergeurs gratuits dont le disque est effacé à chaque redémarrage (Render…).
//   SYNC_REPO  = pseudo/nom-du-depot-prive      SYNC_TOKEN = jeton GitHub (droit « Contents : lecture et écriture » sur CE dépôt seulement)
const fs = require('fs')
const os = require('os')
const path = require('path')
const zlib = require('zlib')
const crypto = require('crypto')
const { promisify } = require('util')
const gzip = promisify(zlib.gzip)
const gunzip = promisify(zlib.gunzip)

const TAG = 'data'
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function create({ dataDir, dbFile, repo, token, everySec = 300, maxMb = 40, log = console.log }) {
  const API = (process.env.SYNC_API || 'https://api.github.com').replace(/\/+$/, '')
  const st = { enabled: true, restored: false, lastOkAt: 0, lastTryAt: 0, err: null, fails: 0, lastHash: '', bytes: 0, tokenExp: 0 }
  let busy = false

  async function gh(method, urlOrPath, { body, headers } = {}) {
    const url = /^https?:/i.test(urlOrPath) ? urlOrPath : API + urlOrPath
    const r = await fetch(url, {
      method, body, redirect: 'follow', signal: AbortSignal.timeout(90000),
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'monapp-sauvegarde', ...headers },
    })
    // GitHub indique quand le jeton expire (en-tête github-authentication-token-expiration) : on le garde pour prévenir à temps
    const exp = r.headers && r.headers.get && r.headers.get('github-authentication-token-expiration')
    if (exp) { const t = Date.parse(String(exp).replace(' UTC', 'Z').replace(' ', 'T')); if (t > 0) st.tokenExp = t }
    return r
  }
  // appel avec quelques essais (réseau / erreurs 5xx) ; 401/403/404 ne sont pas retentés
  async function call(label, fn) {
    let last
    for (let i = 0; i < 4; i++) {
      try {
        const r = await fn()
        if (r.status >= 500 || r.status === 429) { last = new Error(`${label} : GitHub répond ${r.status}`); await sleep(1500 * (i + 1)); continue }
        return r
      } catch (e) { last = new Error(`${label} : ${e.message || e}`); await sleep(1500 * (i + 1)) }
    }
    throw last
  }
  const authFail = (r, what) => new Error(`${what} : GitHub refuse (${r.status}). Vérifie SYNC_REPO et SYNC_TOKEN (jeton expiré, ou droit « Contents » manquant ?).`)

  async function getRelease(create) {
    let r = await call('lecture de la release', () => gh('GET', `/repos/${repo}/releases/tags/${TAG}`))
    if (r.status === 200) return r.json()
    if (r.status !== 404) throw authFail(r, 'lecture de la release')
    if (!create) return null
    r = await call('création de la release', () => gh('POST', `/repos/${repo}/releases`, { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tag_name: TAG, name: 'Sauvegarde MonApp (ne pas supprimer)', body: 'Créé automatiquement par ton serveur MonApp.', prerelease: true, make_latest: 'false' }) }))
    if (r.status === 201) return r.json()
    // 404 sur le dépôt lui-même ou dépôt vide
    throw new Error(`création de la release : GitHub répond ${r.status}. Le dépôt existe-t-il, est-il bien écrit « pseudo/nom » et contient-il au moins un fichier (coche « Add a README ») ?`)
  }
  const snaps = (rel) => (rel.assets || [])
    .map((a) => ({ a, t: Number((/^snapshot-(\d+)\.bin$/.exec(a.name) || [])[1]) }))
    .filter((x) => x.t && x.a.state !== 'starter')
    .sort((x, y) => y.t - x.t)

  // ---------- fabrication d'un instantané ----------
  function walk(dir, rel, out) {
    let list
    try { list = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const e of list) {
      const full = path.join(dir, e.name)
      if (e.isDirectory()) walk(full, rel + e.name + '/', out)
      else if (e.isFile()) { try { out.push({ p: rel + e.name, full, mtime: fs.statSync(full).mtimeMs, size: fs.statSync(full).size }) } catch { /* rien */ } }
    }
  }
  async function build() {
    const entries = []
    const tmp = path.join(os.tmpdir(), `monapp-snap-${process.pid}.db`)
    if (fs.existsSync(dbFile)) {
      const { DatabaseSync } = require('node:sqlite')
      const c = new DatabaseSync(dbFile)
      try { c.exec('PRAGMA busy_timeout = 8000'); try { fs.rmSync(tmp, { force: true }) } catch { /* rien */ } c.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`) } finally { c.close() }
      entries.push({ p: 'monapp.db', buf: fs.readFileSync(tmp) })
      try { fs.rmSync(tmp, { force: true }) } catch { /* rien */ }
    } else return null // rien à sauvegarder encore
    for (const f of ['config.json', 'cle-serveur.key', 'firebase-key.json', 'cgu.txt', 'fondateur.json']) {
      const full = path.join(dataDir, f)
      try { entries.push({ p: f, buf: fs.readFileSync(full) }) } catch { /* absent */ }
    }
    const up = []
    for (const d of ['images', 'clips', 'sons']) walk(path.join(dataDir, d), d + '/', up)
    up.sort((x, y) => y.mtime - x.mtime)
    let budget = maxMb * 1024 * 1024
    let skipped = 0
    for (const f of up) {
      if (f.size > budget) { skipped++; continue }
      try { entries.push({ p: f.p, buf: fs.readFileSync(f.full) }); budget -= f.size } catch { /* rien */ }
    }
    if (skipped && !st.warnedSkip) { st.warnedSkip = true; log(`Sauvegarde : ${skipped} fichier(s) d'images/clips ignoré(s) (limite de ${maxMb} Mo atteinte, les plus anciens).`) }
    const manifest = { v: 1, at: Date.now(), files: entries.map((e) => ({ p: e.p, size: e.buf.length, sha: sha(e.buf) })) }
    const hash = sha(Buffer.from(manifest.files.map((f) => f.p + f.sha).join('|')))
    const mb = Buffer.from(JSON.stringify(manifest))
    const head = Buffer.alloc(4); head.writeUInt32BE(mb.length)
    const gz = await gzip(Buffer.concat([head, mb, ...entries.map((e) => e.buf)]))
    return { gz, hash, count: entries.length }
  }

  // ---------- lecture d'un instantané ----------
  async function parse(gz) {
    const raw = await gunzip(gz)
    const ml = raw.readUInt32BE(0)
    const manifest = JSON.parse(raw.subarray(4, 4 + ml).toString('utf8'))
    if (manifest.v !== 1 || !Array.isArray(manifest.files)) throw new Error('format inconnu')
    let off = 4 + ml
    const files = []
    for (const f of manifest.files) {
      const buf = raw.subarray(off, off + f.size)
      off += f.size
      if (buf.length !== f.size || sha(buf) !== f.sha) throw new Error('fichier corrompu : ' + f.p)
      const target = path.resolve(dataDir, f.p)
      if (!target.startsWith(path.resolve(dataDir) + path.sep)) throw new Error('chemin refusé : ' + f.p)
      files.push({ target, buf, p: f.p })
    }
    return files
  }

  async function restore() {
    const rel = await getRelease(false)
    const list = rel ? snaps(rel) : []
    if (!list.length) { st.restored = true; return 'none' }
    let lastErr
    for (const { a } of list) {
      try {
        const r = await call('téléchargement', () => gh('GET', `/repos/${repo}/releases/assets/${a.id}`, { headers: { Accept: 'application/octet-stream' } }))
        if (!r.ok) throw authFail(r, 'téléchargement')
        const files = await parse(Buffer.from(await r.arrayBuffer()))
        for (const f of files) {
          fs.mkdirSync(path.dirname(f.target), { recursive: true })
          if (f.p === 'monapp.db') for (const x of ['-wal', '-shm']) { try { fs.rmSync(dbFile + x, { force: true }) } catch { /* rien */ } }
          fs.writeFileSync(f.target === path.resolve(dataDir, 'monapp.db') ? dbFile : f.target, f.buf)
        }
        st.restored = true
        log(`Données restaurées depuis la sauvegarde du ${new Date(snaps(rel).find((x) => x.a.id === a.id).t).toLocaleString('fr-FR')} (${files.length} fichiers).`)
        return 'restored'
      } catch (e) { lastErr = e; log('Sauvegarde illisible, essai de la précédente : ' + (e.message || e)) }
    }
    throw new Error('aucune sauvegarde lisible (' + (lastErr && lastErr.message) + ')')
  }

  async function uploadOnce() {
    if (!st.restored) return // sécurité : on n'écrase jamais une sauvegarde qu'on n'a pas pu relire
    const snap = await build()
    if (!snap) return
    st.lastTryAt = Date.now()
    if (snap.hash === st.lastHash) { st.lastOkAt = Date.now(); return }
    const rel = await getRelease(true)
    const name = `snapshot-${Date.now()}.bin`
    const url = String(rel.upload_url).replace(/\{[^}]*\}/, '') + '?name=' + name
    const r = await call('envoi', () => gh('POST', url, { headers: { 'Content-Type': 'application/octet-stream' }, body: snap.gz }))
    if (r.status !== 201) throw authFail(r, 'envoi')
    st.lastHash = snap.hash; st.lastOkAt = Date.now(); st.bytes = snap.gz.length
    // on garde les 3 plus récentes
    try {
      const rel2 = await getRelease(false)
      for (const { a } of snaps(rel2).slice(3)) await call('nettoyage', () => gh('DELETE', `/repos/${repo}/releases/assets/${a.id}`))
    } catch (e) { log('Nettoyage des anciennes sauvegardes : ' + (e.message || e)) }
  }
  async function run() {
    if (busy) return
    busy = true
    try {
      await uploadOnce()
      if (st.err) log('Sauvegarde GitHub : de nouveau OK.')
      st.err = null; st.fails = 0
    } catch (e) {
      st.err = String((e && e.message) || e).slice(0, 200); st.fails++
      log(`Sauvegarde GitHub ÉCHEC (${st.fails}) : ${st.err}`)
    } finally { busy = false }
  }
  async function flush() {
    const t = Date.now()
    while (busy && Date.now() - t < 15000) await sleep(200)
    await Promise.race([run(), sleep(20000)])
  }
  // envoi initial depuis un autre disque (ex. ton PC) : sert à reprendre tes comptes et messages sur l'hébergeur
  async function existing() { const rel = await getRelease(false); const l = rel ? snaps(rel) : []; return l.length ? l[0].t : null }
  async function seed() { st.restored = true; st.lastHash = ''; await uploadOnce(); return st.bytes }
  function start() { const t = setInterval(run, everySec * 1000); t.unref(); setTimeout(run, 15000).unref() }
  function status() {
    return {
      ok: !st.err && (st.lastOkAt > 0 || !st.lastTryAt),
      dernierEnvoiSec: st.lastOkAt ? Math.round((Date.now() - st.lastOkAt) / 1000) : null,
      echecs: st.fails,
      derniereErreur: st.err || null,
      jetonExpireLe: st.tokenExp || null,
    }
  }
  return { restore, start, flush, status, run, existing, seed }
}

module.exports = { create }
