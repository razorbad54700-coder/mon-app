// Usage : node serveur/outils/hash-fondateur.js "NouveauMotDePasse"
// Colle ensuite le salt et le hash dans la constante FOUNDER de server.js
const crypto = require('crypto')
const pw = process.argv[2]
if (!pw || pw.length < 6) { console.log('Donne un mot de passe de 6 caractères minimum : node outils/hash-fondateur.js "MonMotDePasse"'); process.exit(1) }
const salt = 'mp4mc-fondateur-0001-' + crypto.randomBytes(8).toString('hex')
console.log(`  salt: '${salt}',\n  hash: '${crypto.scryptSync(pw, salt, 64).toString('hex')}',`)
