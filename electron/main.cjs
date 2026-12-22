const { app, BrowserWindow, shell, session, desktopCapturer, ipcMain, globalShortcut, screen, net, Tray, Menu, nativeImage, powerSaveBlocker } = require('electron')
const path = require('path')
const fs = require('fs')
const os = require('os')

let mainWin = null
let overlayWin = null
let tray = null
let quitting = false
let trayTipShown = false
let inCall = false
let psbId = null

// Petits réglages enregistrés dans le dossier de données de l'appli
const settingsFile = () => path.join(app.getPath('userData'), 'reglages.json')
function getSetting(k, def) {
  try { const j = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); return k in j ? j[k] : def } catch { return def }
}
function setSetting(k, v) {
  let j = {}
  try { j = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) } catch { /* nouveau fichier */ }
  j[k] = v
  try { fs.writeFileSync(settingsFile(), JSON.stringify(j)) } catch { /* ignoré */ }
}
function showMain() {
  if (!mainWin || mainWin.isDestroyed()) { createWindow(); return }
  if (mainWin.isMinimized()) mainWin.restore()
  mainWin.show()
  mainWin.focus()
}
function trayMenu() {
  return Menu.buildFromTemplate([
    { label: 'Ouvrir MonApp', click: showMain },
    { label: inCall ? 'En appel vocal…' : 'Pas en appel', enabled: false },
    { type: 'separator' },
    { label: 'Réduire dans la zone de notification quand je ferme la fenêtre', type: 'checkbox', checked: getSetting('closeToTray', true), click: (i) => setSetting('closeToTray', i.checked) },
    { type: 'separator' },
    { label: 'Quitter (coupe aussi l\'appel)', click: () => { quitting = true; app.quit() } },
  ])
}
function makeTray() {
  if (tray && !tray.isDestroyed()) return
  let img = nativeImage.createFromPath(path.join(__dirname, '..', 'dist', 'icon-192.png'))
  if (img.isEmpty()) img = nativeImage.createFromPath(path.join(__dirname, '..', 'build', 'icon.png'))
  tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img.resize({ width: 16, height: 16 }))
  tray.setToolTip('MonApp')
  tray.setContextMenu(trayMenu())
  tray.on('click', showMain)
  tray.on('double-click', showMain)
}
// La fenêtre dit si on est en appel : on empêche alors l'ordinateur de mettre l'appli en veille
ipcMain.on('call:state', (_e, on) => {
  inCall = Boolean(on)
  try {
    if (inCall && psbId === null) psbId = powerSaveBlocker.start('prevent-app-suspension')
    else if (!inCall && psbId !== null) { powerSaveBlocker.stop(psbId); psbId = null }
  } catch { /* ignoré */ }
  if (tray && !tray.isDestroyed()) { tray.setToolTip(inCall ? 'MonApp — en appel vocal' : 'MonApp'); tray.setContextMenu(trayMenu()) }
})
app.on('before-quit', () => { quitting = true })

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 760,
    minWidth: 800,
    minHeight: 560,
    backgroundColor: '#0b0f19',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required', preload: path.join(__dirname, 'preload.cjs') },
  })

  // Les liens externes s'ouvrent dans le navigateur — uniquement http(s) : jamais un fichier, un programme ou un
  // protocole bizarre (v0.21). La fenêtre de l'appli ne peut pas non plus être redirigée vers un autre site.
  const isWebUrl = (u) => { try { const p = new URL(u).protocol; return p === 'https:' || p === 'http:' } catch { return false } }
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isWebUrl(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (url.startsWith('file://')) return
    e.preventDefault()
    if (isWebUrl(url)) shell.openExternal(url)
  })
  win.webContents.on('will-attach-webview', (e) => e.preventDefault())

  mainWin = win
  // Fermer la fenêtre = réduire dans la barre des tâches (zone de notification) : l'appel vocal et les messages continuent.
  // « Quitter » dans le menu de l'icône arrête vraiment l'appli.
  win.on('close', (e) => {
    if (quitting || !getSetting('closeToTray', true)) return
    e.preventDefault()
    win.hide()
    makeTray()
    if (!trayTipShown) {
      trayTipShown = true
      try { tray && tray.displayBalloon && tray.displayBalloon({ title: 'MonApp tourne toujours', content: "Clique sur l'icône près de l'horloge pour la rouvrir. Clic droit > Quitter pour l'arrêter." }) } catch { /* ignoré */ }
    }
  })
  win.on('closed', () => {
    mainWin = null
    if (overlayWin && !overlayWin.isDestroyed()) overlayWin.close()
  })
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
}

// ---------- Overlay en jeu : petite fenêtre transparente, toujours au-dessus, sur laquelle on ne peut pas cliquer ----------
// (marche avec les jeux en « plein écran fenêtré » ; le plein écran exclusif cache toute fenêtre par-dessus)
const OV_W = 280
const OV_H = 380
function placeOverlay(corner) {
  if (!overlayWin || overlayWin.isDestroyed()) return
  const wa = screen.getPrimaryDisplay().workArea
  const m = 12
  const x = corner === 'tl' || corner === 'bl' ? wa.x + m : wa.x + wa.width - OV_W - m
  const y = corner === 'tl' || corner === 'tr' ? wa.y + m : wa.y + wa.height - OV_H - m
  overlayWin.setBounds({ x, y, width: OV_W, height: OV_H })
}
function ensureOverlay() {
  if (overlayWin && !overlayWin.isDestroyed()) return overlayWin
  overlayWin = new BrowserWindow({
    width: OV_W, height: OV_H, transparent: true, frame: false, resizable: false, focusable: false, skipTaskbar: true,
    alwaysOnTop: true, hasShadow: false, show: false, backgroundColor: '#00000000',
    webPreferences: { contextIsolation: true, preload: path.join(__dirname, 'overlay-preload.cjs') },
  })
  overlayWin.setAlwaysOnTop(true, 'screen-saver')
  overlayWin.setIgnoreMouseEvents(true)
  overlayWin.loadFile(path.join(__dirname, 'overlay.html'))
  overlayWin.on('closed', () => { overlayWin = null })
  return overlayWin
}
ipcMain.on('overlay:update', (_e, payload) => {
  try {
    const list = payload && Array.isArray(payload.list) ? payload.list.slice(0, 12).map((x) => ({ name: String(x.name || '?').slice(0, 40), avatar: typeof x.avatar === 'string' && /^https?:/.test(x.avatar) ? x.avatar : null, speaking: Boolean(x.speaking) })) : []
    if (!list.length) {
      if (overlayWin && !overlayWin.isDestroyed()) overlayWin.hide()
      return
    }
    const w = ensureOverlay()
    placeOverlay(['tl', 'tr', 'bl', 'br'].includes(payload.corner) ? payload.corner : 'tr')
    const send = () => w.webContents.send('overlay:data', list)
    if (w.webContents.isLoading()) w.webContents.once('did-finish-load', send)
    else send()
    if (!w.isVisible()) w.showInactive()
  } catch (e) {
    console.error('overlay:', e)
  }
})


// ---------- Mise à jour automatique (version « portable » : on remplace le .exe par le nouveau) ----------
// 1) update:download télécharge le nouvel .exe en arrière-plan (barre de progression envoyée à l'appli)
// 2) update:apply (ou la fermeture normale de l'appli) lance un petit script qui remplace l'ancien .exe puis relance MonApp
let staged = null // { file, name }
const UPDATE_HOSTS = [/^github\.com$/, /\.githubusercontent\.com$/, /^objects\.githubusercontent\.com$/]
function updateUrlOk(u) {
  try {
    const x = new URL(u)
    return x.protocol === 'https:' && UPDATE_HOSTS.some((r) => r.test(x.hostname)) && /\.exe$/i.test(x.pathname)
  } catch { return false }
}
function sendUpd(ch, payload) { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send(ch, payload) }
// YouTube refuse d'afficher ses vidéos intégrées quand la page vient d'un fichier local (file://) : on lui donne une origine valide
app.whenReady().then(() => {
  try {
    session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube.com/*', 'https://www.youtube-nocookie.com/*'] }, (d, cb) => {
      d.requestHeaders['Referer'] = 'https://monapp.local/'
      cb({ requestHeaders: d.requestHeaders })
    })
  } catch { /* sans conséquence */ }
})
ipcMain.handle('update:can', () => process.platform === 'win32' && Boolean(process.env.PORTABLE_EXECUTABLE_FILE))
ipcMain.handle('update:download', async (_e, url, sha256) => {
  try {
    if (process.platform !== 'win32' || !process.env.PORTABLE_EXECUTABLE_FILE) return { ok: false, error: 'manual' }
    if (!updateUrlOk(url)) return { ok: false, error: 'url' }
    // pas d'empreinte SHA-256 publiée par GitHub : on n'installe jamais un fichier non vérifiable (téléchargement manuel)
    if (!/^[0-9a-f]{64}$/i.test(String(sha256 || ''))) return { ok: false, error: 'manual' }
    if (staged && fs.existsSync(staged.file)) return { ok: true, ready: true }
    const name = decodeURIComponent(path.basename(new URL(url).pathname)).replace(/[^\w.\- ]/g, '_')
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monapp-upd-'))
    const file = path.join(dir, name)
    const res = await net.fetch(url, { redirect: 'follow' })
    if (!res.ok || !res.body) return { ok: false, error: 'HTTP ' + res.status }
    const total = Number(res.headers.get('content-length')) || 0
    let got = 0, last = 0
    const hash = require('crypto').createHash('sha256')
    const out = fs.createWriteStream(file)
    const reader = res.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      got += value.length
      hash.update(value)
      if (!out.write(Buffer.from(value))) await new Promise((r) => out.once('drain', r))
      if (total && Date.now() - last > 300) { last = Date.now(); sendUpd('update:progress', Math.min(99, Math.round((got / total) * 100))) }
    }
    await new Promise((r) => out.end(r))
    if (total && got !== total) { fs.rmSync(dir, { recursive: true, force: true }); return { ok: false, error: 'incomplet' } }
    if (hash.digest('hex') !== String(sha256).toLowerCase()) { fs.rmSync(dir, { recursive: true, force: true }); return { ok: false, error: 'empreinte différente : fichier refusé' } }
    if (got < 20 * 1024 * 1024) { fs.rmSync(dir, { recursive: true, force: true }); return { ok: false, error: 'fichier trop petit' } }
    staged = { file, name }
    sendUpd('update:progress', 100)
    return { ok: true, ready: true }
  } catch (e) {
    console.error('update:', e)
    return { ok: false, error: String((e && e.message) || e).slice(0, 120) }
  }
})
function launchSwap(relaunch) {
  if (!staged || !fs.existsSync(staged.file)) return false
  const target = process.env.PORTABLE_EXECUTABLE_FILE
  if (!target) return false
  const dest = path.join(path.dirname(target), staged.name)
  const bat = path.join(path.dirname(staged.file), 'maj.bat')
  const q = (x) => '"' + x.replace(/"/g, '') + '"'
  const same = path.resolve(dest).toLowerCase() === path.resolve(target).toLowerCase()
  const lines = [
    '@echo off',
    'set N=0',
    ':retry',
    'set /a N+=1',
    'ping 127.0.0.1 -n 2 >nul',
    // le nouveau fichier a un autre nom : on attend que l'ancien .exe soit libéré (appli fermée), puis on le supprime
    same ? '' : `del /f /q ${q(target)} >nul 2>&1`,
    same ? '' : `if exist ${q(target)} if %N% LSS 40 goto retry`,
    `move /y ${q(staged.file)} ${q(dest)} >nul 2>&1`,
    `if errorlevel 1 if %N% LSS 40 goto retry`,
    relaunch ? `start "" ${q(dest)}` : '',
    '(goto) 2>nul & del /f /q "%~f0"',
  ]
  fs.writeFileSync(bat, lines.filter(Boolean).join('\r\n') + '\r\n')
  require('child_process').spawn('cmd.exe', ['/c', bat], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
  staged = null
  return true
}
ipcMain.handle('update:apply', () => {
  const ok = launchSwap(true)
  if (ok) setTimeout(() => app.quit(), 300)
  return ok
})
// Si la mise à jour est prête mais que la personne ferme l'appli normalement : on remplace le .exe sans relancer
app.on('will-quit', () => { try { launchSwap(false) } catch (e) { console.error('maj à la fermeture:', e) } })

// ---------- Raccourcis clavier globaux (marchent même quand MonApp est en arrière-plan, dans un jeu par exemple) ----------
function registerShortcuts() {
  const map = { 'CommandOrControl+Shift+M': 'mute', 'CommandOrControl+Shift+D': 'deafen', 'CommandOrControl+Shift+K': 'clip' }
  for (const [acc, name] of Object.entries(map)) {
    try {
      globalShortcut.register(acc, () => {
        if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('shortcut', name)
      })
    } catch (e) {
      console.error('raccourci', acc, e)
    }
  }
}
app.on('will-quit', () => globalShortcut.unregisterAll())

let chosenSource = null
ipcMain.handle('screen:sources', async () => {
  try {
    const list = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 180 }, fetchWindowIcons: false })
    return list.map((s) => ({ id: s.id, name: s.name, thumb: s.thumbnail.isEmpty() ? '' : s.thumbnail.toDataURL() }))
  } catch (e) {
    console.error('desktopCapturer:', e)
    return []
  }
})
ipcMain.handle('screen:set', (_e, id) => {
  chosenSource = String(id)
})
ipcMain.handle('screen:last', () => chosenSource)

// Détection du jeu en cours (comme « Joue à… ») : on lit la liste des programmes ouverts (Windows) et on cherche des jeux connus.
const GAMES = {
  'robloxplayerbeta.exe': 'ROBLOX', 'robloxstudiobeta.exe': 'Roblox Studio', 'minecraft.windows.exe': 'Minecraft', 'minecraftlauncher.exe': 'Minecraft',
  'fortniteclient-win64-shipping.exe': 'Fortnite', 'valorant-win64-shipping.exe': 'VALORANT', 'cs2.exe': 'Counter-Strike 2', 'csgo.exe': 'Counter-Strike',
  'leagueclientux.exe': 'League of Legends', 'league of legends.exe': 'League of Legends', 'gta5.exe': 'Grand Theft Auto V', 'rocketleague.exe': 'Rocket League',
  'overwatch.exe': 'Overwatch 2', 'eldenring.exe': 'ELDEN RING', 'r5apex.exe': 'Apex Legends', 'rainbowsix.exe': 'Rainbow Six Siege', 'dota2.exe': 'Dota 2',
  'tslgame.exe': 'PUBG', 'among us.exe': 'Among Us', 'fallguys_client_game.exe': 'Fall Guys', 'cyberpunk2077.exe': 'Cyberpunk 2077', 'terraria.exe': 'Terraria',
  'stardew valley.exe': 'Stardew Valley', 'palworld-win64-shipping.exe': 'Palworld', 'brawlhalla.exe': 'Brawlhalla', 'osu!.exe': 'osu!', 'genshinimpact.exe': 'Genshin Impact',
  'fifa23.exe': 'EA SPORTS FIFA', 'fc24.exe': 'EA SPORTS FC', 'fc25.exe': 'EA SPORTS FC', 'hogwartslegacy.exe': 'Hogwarts Legacy', 'helldivers2.exe': 'HELLDIVERS 2',
}
ipcMain.handle('game:detect', () => new Promise((resolve) => {
  if (process.platform !== 'win32') return resolve(null)
  require('child_process').execFile('tasklist', ['/fo', 'csv', '/nh'], { windowsHide: true, timeout: 5000, maxBuffer: 4 * 1024 * 1024 }, (err, out) => {
    if (err) return resolve(null)
    for (const line of String(out).split('\n')) {
      const exe = line.split('","')[0].replace(/"/g, '').trim().toLowerCase()
      if (GAMES[exe]) return resolve(GAMES[exe])
    }
    resolve(null)
  })
}))

app.whenReady().then(() => {
  // Partage d'écran : on utilise la source choisie dans l'appli (ou le 1er écran à défaut)
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    try {
      const list = await desktopCapturer.getSources({ types: ['screen', 'window'] })
      const src = list.find((s) => s.id === chosenSource) || list.find((s) => s.id.startsWith('screen:')) || list[0]
      if (!src) return callback({})
      callback(request.audioRequested ? { video: src, audio: 'loopback' } : { video: src })
    } catch (e) {
      console.error('displayMedia:', e)
      callback({})
    }
  })
  // Autorise le micro, la caméra et la capture d'écran
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'media' || permission === 'display-capture')
  })
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media' || permission === 'display-capture')
  createWindow()
  registerShortcuts()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
