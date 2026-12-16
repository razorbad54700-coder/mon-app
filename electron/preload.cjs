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
  // mise à jour automatique (version portable)
  canUpdate: () => ipcRenderer.invoke('update:can'),
  downloadUpdate: (url, sha256) => ipcRenderer.invoke('update:download', url, sha256),
  applyUpdate: () => ipcRenderer.invoke('update:apply'),
  onUpdateProgress: (cb) => {
    const h = (_e, n) => cb(Number(n) || 0)
    ipcRenderer.on('update:progress', h)
    return () => ipcRenderer.removeListener('update:progress', h)
  },
  overlay: (payload) => ipcRenderer.send('overlay:update', payload),
  // l'appli prévient quand un appel vocal commence / se termine (pour éviter la mise en veille)
  setInCall: (on) => ipcRenderer.send('call:state', Boolean(on)),
})
