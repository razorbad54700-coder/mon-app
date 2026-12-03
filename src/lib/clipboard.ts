// Copie fiable : l'API moderne peut être absente (adresse http://), refusée (fenêtre pas au premier plan)
// ou bloquée par la WebView Android. On retombe alors sur l'ancienne méthode (zone de texte cachée).
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext !== false) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch { /* on tente la méthode de secours */ }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;'
    document.body.appendChild(ta)
    ta.focus()
    ta.select()
    ta.setSelectionRange(0, text.length)
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  } catch { return false }
}
