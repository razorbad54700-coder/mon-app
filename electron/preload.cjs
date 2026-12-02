const { contextBridge, ipcRenderer } = require('electron')
// Petit pont sécurisé : l'appli peut lister les écrans/fenêtres et choisir celui à partager
contextBridge.exposeInMainWorld('monappDesktop', {
  getSources: () => ipcRenderer.invoke('screen:sources'),
  setSource: (id) => ipcRenderer.invoke('screen:set', id),
  lastSource: () => ipcRenderer.invoke('screen:last'),
  detectGame: () => ipcRenderer.invoke('game:detect'),
  // raccourcis globaux (mute / sourdine / clip) envoyés par la fenêtre principale
  onShortcut: (cb) => {
    const h = (_e, name) => cb(String(name))
    ipcRenderer.on('shortcut', h)
    return () => ipcRenderer.removeListener('shortcut', h)
  },
  // overlay en jeu : liste des personnes en vocal ({ name, avatar, speaking })
  overlay: (payload) => ipcRenderer.send('overlay:update', payload),
})
