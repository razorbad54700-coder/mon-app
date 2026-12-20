import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { applyPrefs } from './lib/prefs'
import { HashRouter } from 'react-router-dom'
import DialogHost from './components/DialogHost'
import Toasts from './components/Toasts'
import App from './App'
import { AuthProvider } from './lib/auth'
import './index.css'
import './ui.css'
import './anim.css'
import './oled.css'
import './polish.css'
import './arcade.css'
import './light.css'
import './v18.css'
import './v19.css'
import './identity.css'

// Appli web installable (PWA) : uniquement quand elle est servie en https par un serveur, pas dans l'.exe ni l'.apk
if ('serviceWorker' in navigator && location.protocol === 'https:' && !(window as unknown as { Capacitor?: unknown }).Capacitor && !(window as unknown as { electron?: unknown }).electron) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}) })
}

// HashRouter : nécessaire pour que les pages marchent en .exe (file://) et dans l'APK
applyPrefs()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <AuthProvider>
        <App />
        <DialogHost />
        <Toasts />
      </AuthProvider>
    </HashRouter>
  </StrictMode>
)
