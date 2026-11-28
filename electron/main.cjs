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
