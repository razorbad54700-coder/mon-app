// Change le mot de passe du compte fondateur (MP4_MC).
//   Dans le dossier serveur :   node outils/hash-fondateur.js
// Le mot de passe est tapé ici (masqué), il n'est écrit nulle part en clair : seule son empreinte est enregistrée
// dans data/fondateur.json. Relance ensuite le serveur pour que le changement soit pris en compte.
// Sur un hébergeur sans disque (Render), l'outil affiche aussi les deux valeurs à mettre dans les variables
// FOUNDER_SALT et FOUNDER_HASH.
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const SEC = require('../securite.js')

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data')

let pending = '' // texte déjà reçu mais pas encore lu (saisie redirigée)
function ask(question) {
  return new Promise((resolve) => {
    process.stdout.write(question)
    const stdin = process.stdin
    if (!stdin.isTTY) { // saisie redirigée (tests, scripts) : lecture normale, ligne par ligne
      const take = () => { const i = pending.indexOf('\n'); if (i < 0) return false; const line = pending.slice(0, i).replace(/\r$/, ''); pending = pending.slice(i + 1); resolve(line); return true }
      if (take()) return
      stdin.setEncoding('utf8')
      const onChunk = (d) => { pending += d; if (take()) stdin.removeListener('data', onChunk) }
      stdin.on('data', onChunk)
      stdin.resume()
      return
    }
    stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8')
    let pw = ''
    const onData = (ch) => {
      for (const c of ch) {
        if (c === '\r' || c === '\n') { stdin.setRawMode(false); stdin.pause(); stdin.removeListener('data', onData); process.stdout.write('\n'); return resolve(pw) }
        if (c === '\u0003') { process.stdout.write('\n'); process.exit(1) }
        if (c === '\u007f' || c === '\b') pw = pw.slice(0, -1)
        else pw += c
      }
    }
    stdin.on('data', onData)
  })
}

;(async () => {
  console.log('Nouveau mot de passe du fondateur (8 caractères minimum, il ne s\'affiche pas pendant la frappe).')
  const a = await ask('Mot de passe : ')
  const problem = SEC.checkPassword(a, 'MP4_MC')
  if (problem) { console.log('✗ ' + problem); process.exit(1) }
  const b = await ask('Encore une fois : ')
  if (a !== b) { console.log('✗ Les deux saisies sont différentes. Rien n\'a été changé.'); process.exit(1) }
  const salt = 'mp4mc-fondateur-0001-' + crypto.randomBytes(8).toString('hex')
  const hash = crypto.scryptSync(a, salt, 64).toString('hex')
  fs.mkdirSync(DATA_DIR, { recursive: true })
  const file = path.join(DATA_DIR, 'fondateur.json')
  if (fs.existsSync(file)) fs.copyFileSync(file, file + '.ancien')
  fs.writeFileSync(file, JSON.stringify({ salt, hash }, null, 2), { mode: 0o600 })
  console.log('')
  console.log('✓ Enregistré dans ' + file)
  console.log('  Relance le serveur : le nouveau mot de passe est actif au démarrage.')
  console.log('  Garde ce mot de passe quelque part de sûr : il ne peut pas être retrouvé, seulement remplacé.')
  console.log('')
  console.log('  (Hébergeur sans disque : crée ces deux variables d\'environnement à la place du fichier)')
  console.log('  FOUNDER_SALT=' + salt)
  console.log('  FOUNDER_HASH=' + hash)
})()
