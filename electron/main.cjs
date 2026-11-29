const { app, BrowserWindow, shell, session, desktopCapturer, ipcMain } = require('electron')
const path = require('path')

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 760,
    minWidth: 800,
    minHeight: 560,
    backgroundColor: '#0b0b14',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, preload: path.join(__dirname, 'preload.cjs') },
  })

  // Les liens externes s'ouvrent dans le navigateur
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
}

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
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
