// Stockage SQLite (v0.18) : remplace les gros fichiers data.json / messages.json.
// - on garde en mémoire les mêmes objets (db, msgs) : le reste du serveur n'a pas changé ;
// - à chaque enregistrement, seules les lignes qui ont changé sont écrites (au lieu de tout réécrire) ;
// - mode WAL : une coupure de courant ne corrompt pas la base ; sauvegardes par VACUUM INTO (jamais une copie brute).
// Nécessite Node.js 22.13 ou plus récent (module intégré node:sqlite, aucune installation).
const fs = require('fs')
const path = require('path')

const md5 = (s) => s // empreinte = le texte JSON lui-même (comparer deux textes est plus rapide que de calculer un hash)
const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

function open({ file, dataDir, log = console.log }) {
  // node:sqlite affiche « fonction expérimentale » : inutile de faire peur dans la fenêtre du serveur
  const emit = process.emitWarning
  process.emitWarning = (w, ...a) => (String(w && w.message || w).includes('SQLite') ? undefined : emit.call(process, w, ...a))
  let DatabaseSync
  try {
    ;({ DatabaseSync } = require('node:sqlite'))
  } catch {
    throw new Error('Cette version du serveur a besoin de Node.js 22.13 ou plus récent (tu as ' + process.version + '). Installe la version « LTS » sur nodejs.org.')
  }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const sql = new DatabaseSync(file)
  sql.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = OFF; PRAGMA busy_timeout = 5000;')
  sql.exec(`
    CREATE TABLE IF NOT EXISTS ent  (coll TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (coll, id)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS blob (k TEXT PRIMARY KEY, json TEXT NOT NULL) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS chans (chan TEXT PRIMARY KEY) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS msg  (chan TEXT NOT NULL, id TEXT NOT NULL, pos REAL NOT NULL, json TEXT NOT NULL, PRIMARY KEY (chan, id)) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS msg_pos ON msg (chan, pos);
  `)

  const q = {
    entUp: sql.prepare('INSERT INTO ent (coll, id, json) VALUES (?, ?, ?) ON CONFLICT(coll, id) DO UPDATE SET json = excluded.json'),
    entDel: sql.prepare('DELETE FROM ent WHERE coll = ? AND id = ?'),
    blobUp: sql.prepare('INSERT INTO blob (k, json) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET json = excluded.json'),
    blobDel: sql.prepare('DELETE FROM blob WHERE k = ?'),
    chanUp: sql.prepare('INSERT OR IGNORE INTO chans (chan) VALUES (?)'),
    chanDel: sql.prepare('DELETE FROM chans WHERE chan = ?'),
    msgUp: sql.prepare('INSERT INTO msg (chan, id, pos, json) VALUES (?, ?, ?, ?) ON CONFLICT(chan, id) DO UPDATE SET pos = excluded.pos, json = excluded.json'),
    msgDel: sql.prepare('DELETE FROM msg WHERE chan = ? AND id = ?'),
  }
  const tx = (fn) => {
    sql.exec('BEGIN IMMEDIATE')
    try { fn(); sql.exec('COMMIT') } catch (e) { try { sql.exec('ROLLBACK') } catch { /* rien */ } throw e }
  }

  // caches : empreinte de ce qui est déjà écrit
  const entCache = new Map() // coll\0id -> empreinte
  const blobCache = new Map() // k -> empreinte
  const msgCache = new Map() // chan\0id -> empreinte
  const chanSet = new Set()
  const posMap = new Map() // chan\0id -> position stable dans le salon (ne bouge pas quand les vieux messages sont supprimés)
  let kinds = {} // coll -> 'ent' | 'blob'

  const isEmpty = () => sql.prepare('SELECT (SELECT COUNT(*) FROM ent) + (SELECT COUNT(*) FROM blob) + (SELECT COUNT(*) FROM msg) AS n').get().n === 0

  function integrity() {
    try { return sql.prepare('PRAGMA quick_check').get().quick_check } catch (e) { return 'erreur : ' + e.message }
  }

  // ---------- chargement ----------
  function loadAll() {
    const db = {}
    const msgs = {}
    for (const r of sql.prepare('SELECT k, json FROM blob').all()) {
      if (r.k === '__kinds') { kinds = JSON.parse(r.json); continue }
      db[r.k] = JSON.parse(r.json)
      blobCache.set(r.k, md5(r.json))
    }
    for (const [coll, kind] of Object.entries(kinds)) if (kind === 'ent') db[coll] = {}
    for (const r of sql.prepare('SELECT coll, id, json FROM ent').all()) {
      ;(db[r.coll] ??= {})[r.id] = JSON.parse(r.json)
      entCache.set(r.coll + '\0' + r.id, md5(r.json))
    }
    for (const r of sql.prepare('SELECT chan FROM chans').all()) { msgs[r.chan] = []; chanSet.add(r.chan) }
    for (const r of sql.prepare('SELECT chan, id, pos, json FROM msg ORDER BY chan, pos').all()) {
      ;(msgs[r.chan] ??= []).push(JSON.parse(r.json))
      const key = r.chan + '\0' + r.id
      posMap.set(key, r.pos)
      msgCache.set(key, r.json)
    }
    return { db, msgs }
  }

  // ---------- enregistrement ----------
  function saveDb(db) {
    const nk = {}
    const seenEnt = new Set()
    const seenBlob = new Set()
    const work = []
    for (const [k, v] of Object.entries(db)) {
      if (v === undefined) continue
      if (isPlain(v) && Object.values(v).every((x) => isPlain(x))) {
        nk[k] = 'ent'
        for (const [id, e] of Object.entries(v)) {
          const key = k + '\0' + id
          seenEnt.add(key)
          const j = JSON.stringify(e)
          const h = md5(j)
          if (entCache.get(key) !== h) work.push(() => { q.entUp.run(k, id, j); entCache.set(key, h) })
        }
      } else {
        nk[k] = 'blob'
        seenBlob.add(k)
        const j = JSON.stringify(v)
        const h = md5(j)
        if (blobCache.get(k) !== h) work.push(() => { q.blobUp.run(k, j); blobCache.set(k, h) })
      }
    }
    for (const key of entCache.keys()) if (!seenEnt.has(key)) { const [c, id] = key.split('\0'); work.push(() => { q.entDel.run(c, id); entCache.delete(key) }) }
    for (const k of blobCache.keys()) if (!seenBlob.has(k)) work.push(() => { q.blobDel.run(k); blobCache.delete(k) })
    const kj = JSON.stringify(nk)
    if (JSON.stringify(kinds) !== kj) work.push(() => { q.blobUp.run('__kinds', kj); kinds = nk })
    if (work.length) tx(() => { for (const w of work) w() })
  }

  function saveMsgs(msgs) {
    const seen = new Set()
    const seenChan = new Set()
    const work = []
    for (const [chan, arr] of Object.entries(msgs)) {
      if (!Array.isArray(arr)) continue
      seenChan.add(chan)
      if (!chanSet.has(chan)) work.push(() => { q.chanUp.run(chan); chanSet.add(chan) })
      // position suivante déjà connue, calculée en une seule passe (de la fin vers le début)
      const nextKnown = new Array(arr.length)
      let nk = null
      for (let i = arr.length - 1; i >= 0; i--) {
        nextKnown[i] = nk
        const m = arr[i]
        const pk = m && m.id !== undefined ? posMap.get(chan + '\0' + m.id) : undefined
        if (pk !== undefined) nk = pk
      }
      let prev = null
      for (let i = 0; i < arr.length; i++) {
        const m = arr[i]
        if (!m || m.id === undefined) continue
        const key = chan + '\0' + m.id
        seen.add(key)
        let p = posMap.get(key)
        let moved = false
        if (p === undefined) {
          const nextP = nextKnown[i]
          if (prev === null) p = nextP !== null ? nextP - 1 : 1
          else if (nextP === null || nextP <= prev) p = prev + 1
          else p = (prev + nextP) / 2
          posMap.set(key, p)
          moved = true
        }
        prev = p
        const j = JSON.stringify(m)
        if (moved || msgCache.get(key) !== j) work.push(() => { q.msgUp.run(chan, String(m.id), p, j); msgCache.set(key, j) })
      }
    }
    for (const key of msgCache.keys()) if (!seen.has(key)) { const [c, id] = key.split('\0'); work.push(() => { q.msgDel.run(c, id); msgCache.delete(key); posMap.delete(key) }) }
    for (const c of chanSet) if (!seenChan.has(c)) work.push(() => { q.chanDel.run(c); chanSet.delete(c) })
    if (work.length) tx(() => { for (const w of work) w() })
  }

  // ---------- migration depuis les anciens fichiers JSON ----------
  function importJson(dbObj, msgsObj) {
    saveDb(dbObj)
    saveMsgs(msgsObj)
  }

  // ---------- sauvegarde propre (jamais une copie brute du fichier) ----------
  function backup(dest) {
    try { fs.rmSync(dest, { force: true }) } catch { /* rien */ }
    sql.exec(`VACUUM INTO '${dest.replace(/'/g, "''")}'`)
    // on vérifie la copie
    const c = new DatabaseSync(dest)
    let r
    try { r = c.prepare('PRAGMA quick_check').get().quick_check } finally { c.close() }
    if (r !== 'ok') throw new Error('copie de sauvegarde invalide : ' + r)
  }

  function close() {
    try { sql.exec('PRAGMA wal_checkpoint(TRUNCATE)') } catch { /* rien */ }
    try { sql.close() } catch { /* rien */ }
  }
  return { loadAll, saveDb, saveMsgs, importJson, backup, integrity, isEmpty, close, file, _sql: sql }
}
module.exports = { open }
