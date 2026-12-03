const { app, BrowserWindow, shell, session, desktopCapturer, ipcMain, globalShortcut, screen } = require('electron')
const path = require('path')

let mainWin = null
let overlayWin = null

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

  // Les liens externes s'ouvrent dans le navigateur
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWin = win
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
