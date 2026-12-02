// Restaure une sauvegarde automatique.
//   1) ARRÊTE le serveur.
//   2) node outils/restaurer.js auto-data-2026-12-01_10h30.json.gz
//      (ou le fichier auto-messages-….json.gz ; fais-le pour les deux si tu veux tout revenir en arrière)
//   3) Relance le serveur.
// L'ancien fichier est gardé à côté, avec « .avant-restauration » à la fin.
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data')
const file = process.argv[2]
if (!file) { console.log('Usage : node outils/restaurer.js auto-data-AAAA-MM-JJ_HHhMM.json.gz'); process.exit(1) }
const src = path.join(DATA_DIR, 'sauvegardes', path.basename(file))
const kind = /^auto-(data|messages)-/.exec(path.basename(file))
if (!kind || !fs.existsSync(src)) { console.log('Sauvegarde introuvable dans', path.join(DATA_DIR, 'sauvegardes')); process.exit(1) }
const json = zlib.gunzipSync(fs.readFileSync(src)).toString('utf8')
JSON.parse(json) // vérifie que le fichier est lisible avant de toucher à quoi que ce soit
const dest = path.join(DATA_DIR, kind[1] + '.json')
if (fs.existsSync(dest)) fs.copyFileSync(dest, dest + '.avant-restauration')
fs.writeFileSync(dest, json)
console.log('✅ Restauré :', dest, '(ancien fichier gardé en .avant-restauration)')
