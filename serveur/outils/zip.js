'use strict'
// Extraction minimale d'un .zip (méthodes « stocké » et « deflate ») sans aucune dépendance.
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')

function extractZip(buf, destDir) {
  // fin de l'annuaire central
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('zip invalide (fin introuvable)')
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  const root = path.resolve(destDir)
  let written = 0
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('zip invalide (annuaire)')
    const method = buf.readUInt16LE(p + 10)
    const csize = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const local = buf.readUInt32LE(p + 42)
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen)
    p += 46 + nameLen + extraLen + commentLen
    const target = path.resolve(root, name)
    if (target !== root && !target.startsWith(root + path.sep)) throw new Error('zip refusé (chemin dangereux : ' + name + ')')
    if (name.endsWith('/')) { fs.mkdirSync(target, { recursive: true }); continue }
    if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error('zip invalide (entrée)')
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
    const raw = buf.subarray(start, start + csize)
    let data
    if (method === 0) data = raw
    else if (method === 8) data = zlib.inflateRawSync(raw)
    else throw new Error('zip : méthode de compression non gérée (' + method + ')')
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, data)
    written++
  }
  return written
}

module.exports = { extractZip }
