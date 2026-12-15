// Restaure une sauvegarde automatique.
//   1) ARRÊTE le serveur.
//   2) node outils/restaurer.js auto-monapp-2026-12-01_10h30.db      (depuis la version 0.18)
//      (les anciennes sauvegardes auto-data-….json.gz / auto-messages-….json.gz sont encore acceptées)
//   3) Relance le serveur.
// L'ancienne base est gardée à côté, avec « .avant-restauration » à la fin.
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data')
let DB_DIR = DATA_DIR
try { const c = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'config.json'), 'utf8')); if (c.dbDir) DB_DIR = path.resolve(c.dbDir) } catch { /* pas de config */ }
const file = process.argv[2]
if (!file) { console.log('Usage : node outils/restaurer.js auto-monapp-AAAA-MM-JJ_HHhMM.db'); process.exit(1) }
const base = path.basename(file)
const src = path.join(DATA_DIR, 'sauvegardes', base)
if (!fs.existsSync(src)) { console.log('Sauvegarde introuvable dans', path.join(DATA_DIR, 'sauvegardes')); process.exit(1) }

if (/^auto-monapp-.*\.db$/.test(base)) {
  const { DatabaseSync } = require('node:sqlite')
  const chk = new DatabaseSync(src, { readOnly: true })
  const r = chk.prepare('PRAGMA quick_check').get().quick_check
  chk.close()
  if (r !== 'ok') { console.log('Cette sauvegarde est abîmée (' + r + '). Essaie une plus ancienne.'); process.exit(1) }
  const dest = path.join(DB_DIR, 'monapp.db')
  if (fs.existsSync(dest)) fs.copyFileSync(dest, dest + '.avant-restauration')
  for (const ext of ['-wal', '-shm']) fs.rmSync(dest + ext, { force: true })
  fs.copyFileSync(src, dest)
  console.log('Restauré :', dest, '(ancienne base gardée en .avant-restauration)')
  process.exit(0)
}

const kind = /^auto-(data|messages)-/.exec(base)
if (!kind) { console.log('Nom de sauvegarde non reconnu.'); process.exit(1) }
const json = zlib.gunzipSync(fs.readFileSync(src)).toString('utf8')
JSON.parse(json) // vérifie que le fichier est lisible avant de toucher à quoi que ce soit
const dest = path.join(DATA_DIR, kind[1] + '.json')
if (fs.existsSync(dest)) fs.copyFileSync(dest, dest + '.avant-restauration')
fs.writeFileSync(dest, json)
console.log('Restauré :', dest, '(ancien fichier gardé en .avant-restauration)')
console.log('Attention : le serveur utilise maintenant monapp.db ; ces anciens fichiers ne servent que pour une réimportation.')
