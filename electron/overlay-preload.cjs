const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('ov', { onData: (cb) => ipcRenderer.on('overlay:data', (_e, d) => cb(d)) })
