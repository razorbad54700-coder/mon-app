// Service worker minimal : rend l'appli installable (« Ajouter à l'écran d'accueil »). Il ne met rien en cache.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => {})
