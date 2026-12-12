// Règle l'adresse fixe du serveur (et, si tu veux, le code d'inscription, la connexion Google et les mises à jour) dans data/config.json.
//   Utilisation : node outils/adresse-fixe.js      (serveur arrêté ou non, il faudra le relancer ensuite)
const fs = require('fs')
const path = require('path')
const readline = require('readline')
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data')
const FILE = path.join(DATA_DIR, 'config.json')
let config = {}
try { config = JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch { /* nouveau fichier */ }
const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
const ask = (q) => new Promise((r) => rl.question(q, (a) => r(a.trim())))
;(async () => {
  console.log('\n=== Adresse fixe de MonApp ===')
  console.log('Laisse une réponse vide pour garder la valeur actuelle (entre crochets). Tape - pour effacer.\n')
  const val = async (label, key, fix) => {
    const cur = config[key] ? String(config[key]) : ''
    const shown = key === 'tunnelToken' && cur ? cur.slice(0, 6) + '…' : cur
    let a = await ask(`${label} [${shown || 'aucun'}] : `)
    if (a === '-') { delete config[key]; return }
    if (a) config[key] = fix ? fix(a) : a
  }
  await val('Adresse publique fixe (ex : https://monapp.mondomaine.fr)', 'adressePublique', (a) => (/^https?:\/\//i.test(a) ? a : 'https://' + a).replace(/\/+$/, ''))
  await val('Jeton du tunnel Cloudflare (laisse vide si tu utilises Tailscale ou une box)', 'tunnelToken')
  await val('ID client Google (connexion avec Google ; laisse vide pour ne pas l\'utiliser)', 'googleClientId', (a) => a.replace(/\s+/g, ''))
  await val('Dépôt GitHub pour les mises à jour automatiques (ex : monpseudo/mon-app)', 'githubRepo', (a) => a.replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, ''))
  await val("Code d'inscription (même code pour toujours)", 'codeInscription', (a) => a.toUpperCase())
  fs.mkdirSync(DATA_DIR, { recursive: true })
  fs.writeFileSync(FILE, JSON.stringify(config, null, 2))
  console.log('\nEnregistré dans', FILE)
  console.log('Adresse :', config.adressePublique || '(aucune)')
  console.log('ID client Google :', config.googleClientId || '(aucun)')
  console.log('Dépôt GitHub :', config.githubRepo || '(aucun)')
  console.log("Code d'inscription :", config.codeInscription || '(aucun)')
  console.log('\nRelance le serveur pour appliquer. Ces deux valeurs sont celles à mettre dans src/lib/defaults.ts (appli).')
  rl.close()
})()
