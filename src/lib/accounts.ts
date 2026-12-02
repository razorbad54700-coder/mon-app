import { getServerAddress, getToken, setServerAddress, setToken } from './api'

// Comptes multiples : on garde la liste des sessions ouvertes (serveur + jeton) dans ce navigateur / cette appli.
export type Account = { server: string; token: string; username: string }
const KEY = 'monapp.accounts'

export function listAccounts(): Account[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Account[]
    return Array.isArray(v) ? v.filter((a) => a && a.token && a.username) : []
  } catch { return [] }
}
function save(l: Account[]) { try { localStorage.setItem(KEY, JSON.stringify(l)) } catch { /* ignoré */ } }

export function rememberAccount(username: string) {
  const token = getToken()
  const server = getServerAddress()
  if (!token || !username) return
  const l = listAccounts().filter((a) => !(a.server === server && a.username === username))
  l.push({ server, token, username })
  save(l)
}
export function forgetCurrentAccount() {
  const token = getToken()
  save(listAccounts().filter((a) => a.token !== token))
}
export function switchTo(a: Account) {
  setServerAddress(a.server)
  setToken(a.token)
  window.location.reload()
}
// Ouvre l'écran de connexion sans fermer la session actuelle (elle reste dans la liste)
export function addAccount() {
  setToken(null)
  window.location.reload()
}
