import { useAppStore } from '../state/store'

/** Événement propre à Chrome, Edge et Samsung Internet, absent des types standard. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>
}

let pending: InstallPromptEvent | null = null

/** À appeler dès le démarrage : l'événement n'est émis qu'une fois, parfois très tôt. */
export function watchInstall() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    pending = event as InstallPromptEvent
    useAppStore.setState({ canInstall: true })
  })
  window.addEventListener('appinstalled', () => useAppStore.setState({ canInstall: false }))
}

export async function install() {
  const event = pending
  pending = null
  useAppStore.setState({ canInstall: false })
  await event?.prompt()
}

/** iPhone et iPad n'ont pas de bouton d'installation : il faut expliquer le geste. */
export function needsManualInstall(): boolean {
  const { userAgent, maxTouchPoints } = navigator
  const apple = /iPhone|iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
  return apple && !window.matchMedia('(display-mode: standalone)').matches
}
