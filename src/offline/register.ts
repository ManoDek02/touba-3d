import { useAppStore } from '../state/store'
import type { FromWorker, ToWorker } from './messages'

export type OfflineStatus =
  /** Navigateur trop ancien, page sans HTTPS, ou version de développement. */
  | { state: 'unsupported' }
  | { state: 'preparing'; percent: number }
  | { state: 'ready' }
  /** Coupure pendant le téléchargement : il reprendra au retour du réseau. */
  | { state: 'incomplete' }

const send = (worker: ServiceWorker | null | undefined, message: ToWorker) => worker?.postMessage(message)

let registration: ServiceWorkerRegistration | null = null
const setOffline = (offline: OfflineStatus) => useAppStore.setState({ offline })

function watchUpdates(current: ServiceWorkerRegistration) {
  const announce = () => {
    // Sans version active, c'est la première installation, pas une mise à jour.
    if (current.waiting && current.active) useAppStore.setState({ updateReady: true })
  }
  announce()
  current.addEventListener('updatefound', () => {
    current.installing?.addEventListener('statechange', announce)
  })
}

async function start() {
  try {
    registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
    watchUpdates(registration)
    send(registration.active, { type: 'check' })
  } catch {
    // Une version déjà installée reste utilisable même si la vérification échoue.
    const existing = await navigator.serviceWorker.getRegistration()
    if (existing?.active) send(existing.active, { type: 'check' })
    else setOffline({ state: 'incomplete' })
  }
}

/** Prépare l'usage hors ligne. À appeler une fois la carte affichée, pour ne pas la ralentir. */
export function prepareOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  setOffline({ state: 'preparing', percent: 0 })
  navigator.serviceWorker.addEventListener('message', ({ data }: MessageEvent<FromWorker>) => {
    if (data.type === 'ready') setOffline({ state: 'ready' })
    else if (data.type === 'incomplete') {
      setOffline({ state: 'incomplete' })
    } else if (!registration?.active) {
      setOffline({ state: 'preparing', percent: Math.floor((data.done / data.total) * 100) })
    }
  })
  window.addEventListener('online', retryOffline)
  void start()
}

export function retryOffline() {
  if (useAppStore.getState().offline.state !== 'incomplete') return
  setOffline({ state: 'preparing', percent: 0 })
  void start()
}

/** Passe à la nouvelle version, puis recharge la page une seule fois. */
export function applyUpdate() {
  if (!registration?.waiting) {
    window.location.reload()
    return
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
  send(registration.waiting, { type: 'activate' })
}
