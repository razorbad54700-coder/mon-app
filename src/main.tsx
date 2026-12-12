import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { applyPrefs } from './lib/prefs'
import { HashRouter } from 'react-router-dom'
import DialogHost from './components/DialogHost'
import App from './App'
import { AuthProvider } from './lib/auth'
import './index.css'
import './ui.css'
import './anim.css'
import './oled.css'
import './polish.css'
import './arcade.css'
import './light.css'

// HashRouter : nécessaire pour que les pages marchent en .exe (file://) et dans l'APK
applyPrefs()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <AuthProvider>
        <App />
        <DialogHost />
      </AuthProvider>
    </HashRouter>
  </StrictMode>
)
