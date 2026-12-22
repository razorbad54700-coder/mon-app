'use strict'
// À lancer SUR TON PC (serveur arrêté de préférence) pour envoyer tes comptes et messages actuels
// dans le dépôt de sauvegarde privé. Le serveur gratuit (Render…) les reprendra à son prochain démarrage.
//   node outils\envoyer-sauvegarde.js
const fs = require('fs')
const path = require('path')
const readline = require('readline')

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data')
const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
const ask = (q) => new Promise((r) => rl.question(q, (a) => r(a.trim())))

;(async () => {
  console.log('\nEnvoi de tes données vers la sauvegarde GitHub privée\n')
  if (!fs.existsSync(DATA_DIR)) { console.log('Dossier de données introuvable : ' + DATA_DIR + '\nLance ce programme depuis le dossier « serveur » de ton PC.'); process.exit(1) }
  let cfg = {}
  try { cfg = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'config.json'), 'utf8')) } catch { /* rien */ }
  const dbFile = path.join(cfg.dbDir ? path.resolve(cfg.dbDir) : DATA_DIR, 'monapp.db')
  if (!fs.existsSync(dbFile)) { console.log('Aucune base trouvée (' + dbFile + '). Le serveur a-t-il déjà tourné sur ce PC ?'); process.exit(1) }
  const repo = process.env.SYNC_REPO || (await ask('Dépôt de sauvegarde (pseudo/nom, ex. toto/monapp-donnees) : '))
  const token = process.env.SYNC_TOKEN || (await ask('Jeton GitHub (commence par github_pat_) : '))
  const { create } = require('./sauvegarde-github.js')
  const b = create({ dataDir: DATA_DIR, dbFile, repo, token, log: (m) => console.log('  ' + m) })
  const t = await b.existing()
  if (t) {
    const rep = await ask(`Il y a DÉJÀ une sauvegarde du ${new Date(t).toLocaleString('fr-FR')}. La remplacer par les données de ce PC ? (oui/non) : `)
    if (!/^o/i.test(rep)) { console.log('Annulé : rien n\'a été modifié.'); process.exit(0) }
  }
  const bytes = await b.seed()
  console.log(bytes ? `\nTerminé : ${bytes > 1048576 ? (bytes / 1048576).toFixed(1) + ' Mo' : Math.max(1, Math.round(bytes / 1024)) + ' Ko'} envoyés. Le serveur gratuit les reprendra à son prochain démarrage.` : '\nRien à envoyer (données identiques).')
  rl.close()
})().catch((e) => { console.log('\nÉchec : ' + (e && e.message || e)); process.exit(1) })
