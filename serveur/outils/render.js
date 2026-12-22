'use strict'
// Lanceur pour hébergeurs gratuits SANS disque durable (Render…) :
//   1) télécharge l'appli web depuis la dernière « release » GitHub (WEB_REPO)
//   2) restaure les données depuis la sauvegarde privée GitHub (SYNC_REPO + SYNC_TOKEN)
//   3) prépare config.json (adresse publique, relais, code d'inscription)
//   4) démarre le serveur, puis sauvegarde toutes les 5 minutes et à l'arrêt
//   5) se « réveille » lui-même toutes les 10 minutes pour que l'hébergeur ne l'endorme pas
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { extractZip } = require('./zip.js')

const ROOT = path.join(__dirname, '..')
process.env.DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data')
const DATA_DIR = process.env.DATA_DIR
const log = (m) => console.log('[nuage] ' + m)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function fetchWeb() {
  const repo = process.env.WEB_REPO
  if (!repo) return log('WEB_REPO absent : pas d\'appli web (seulement l\'API).')
  const web = path.join(ROOT, 'web')
  if (fs.existsSync(path.join(web, 'index.html'))) return log('Appli web déjà présente.')
  const headers = { 'User-Agent': 'monapp-nuage', Accept: 'application/vnd.github+json' }
  if (process.env.SYNC_TOKEN) headers.Authorization = 'Bearer ' + process.env.SYNC_TOKEN
  const api = (process.env.WEB_API || 'https://api.github.com').replace(/\/+$/, '')
  for (let i = 0; i < 3; i++) {
    try {
      // on cherche la release la plus récente qui contient MonApp-Web.zip
      const r = await fetch(`${api}/repos/${repo}/releases?per_page=20`, { headers, signal: AbortSignal.timeout(30000) })
      if (!r.ok) throw new Error('GitHub répond ' + r.status)
      const rel = (await r.json()).find((x) => (x.assets || []).some((a) => a.name === 'MonApp-Web.zip'))
      if (!rel) throw new Error('aucune release ne contient MonApp-Web.zip (lance « Build Web » sur GitHub)')
      const asset = rel.assets.find((a) => a.name === 'MonApp-Web.zip')
      const z = await fetch(asset.browser_download_url, { headers: { 'User-Agent': 'monapp-nuage' }, redirect: 'follow', signal: AbortSignal.timeout(120000) })
      if (!z.ok) throw new Error('téléchargement : ' + z.status)
      const n = extractZip(Buffer.from(await z.arrayBuffer()), web)
      return log(`Appli web installée (${rel.tag_name}, ${n} fichiers).`)
    } catch (e) {
      log(`Appli web : ${e.message} (essai ${i + 1}/3)`)
      await sleep(3000 * (i + 1))
    }
  }
  log('Appli web NON installée : le serveur démarre quand même (API seule).')
}

function prepareConfig() {
  const file = path.join(DATA_DIR, 'config.json')
  let cfg = {}
  try { cfg = JSON.parse(fs.readFileSync(file, 'utf8')) } catch { /* première fois */ }
  cfg.trustProxy = true // Render place un relais devant le serveur
  const pub = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/+$/, '')
  if (pub) cfg.adressePublique = pub
  if (process.env.WEB_REPO && !cfg.githubRepo) cfg.githubRepo = process.env.WEB_REPO
  if (process.env.CODE_INSCRIPTION) cfg.codeInscription = process.env.CODE_INSCRIPTION
  if (!cfg.codeInscription) {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    cfg.codeInscription = Array.from(crypto.randomBytes(6), (b) => alphabet[b % alphabet.length]).join('')
  }
  fs.writeFileSync(file, JSON.stringify(cfg, null, 2))
  return cfg
}

async function main() {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  await fetchWeb()

  let backup = null
  const repo = process.env.SYNC_REPO
  const token = process.env.SYNC_TOKEN
  if (repo && token) {
    // le fichier de base peut être ailleurs si config.dbDir existe (jamais sur Render)
    backup = require('./sauvegarde-github.js').create({
      dataDir: DATA_DIR, dbFile: path.join(DATA_DIR, 'monapp.db'), repo, token,
      everySec: Number(process.env.SYNC_EVERY_SEC) || 300, maxMb: Number(process.env.SYNC_MAX_MB) || 40, log,
    })
    let res
    try { res = await backup.restore() } catch (e) {
      // Surtout ne PAS démarrer à vide : on risquerait d'écraser la vraie sauvegarde plus tard.
      log('ERREUR : impossible de relire la sauvegarde : ' + (e.message || e))
      log('Le serveur ne démarre pas pour protéger tes données. Corrige SYNC_REPO / SYNC_TOKEN puis redéploie.')
      process.exit(1)
    }
    log(res === 'restored' ? 'Sauvegarde restaurée.' : 'Aucune sauvegarde existante : démarrage à neuf (la première sera envoyée dans quelques minutes).')
  } else {
    log('ATTENTION : SYNC_REPO / SYNC_TOKEN absents. Sur cet hébergeur le disque est EFFACÉ à chaque redémarrage : tes comptes et messages seraient perdus. Configure la sauvegarde GitHub.')
  }

  const cfg = prepareConfig()
  globalThis.__monappSync = backup
  globalThis.__monappOnExit = backup ? () => backup.flush() : null
  require('../server.js')
  if (backup) backup.start()

  const self = (process.env.KEEPALIVE_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/+$/, '')
  if (self) {
    const every = (Number(process.env.KEEPALIVE_MIN) || 10) * 60000
    setInterval(() => { fetch(self + '/api/health', { signal: AbortSignal.timeout(30000) }).catch(() => {}) }, every).unref()
    log(`Réveil automatique toutes les ${Math.round(every / 60000)} min sur ${self}`)
  }
  log('Code d\'inscription : ' + cfg.codeInscription)
}

main().catch((e) => { console.error('[nuage] arrêt : ' + (e && e.stack || e)); process.exit(1) })
