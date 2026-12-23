import { phoneLook, turn, type Look } from './look'

let pending: Look = { bearing: 0, elevation: 0 }

/** Commandes du promeneur. L'interface y écrit, `Walker` les lit à chaque image. */
export const walkInput = {
  /** Manette tactile, de -1 à 1. */
  stick: { right: 0, forward: 0 },
  look(bearing: number, elevation: number) {
    pending = { bearing: pending.bearing + bearing, elevation: pending.elevation + elevation }
  },
  takeLook(): Look {
    const look = pending
    pending = { bearing: 0, elevation: 0 }
    return look
  },
  reset() {
    this.stick = { right: 0, forward: 0 }
    pending = { bearing: 0, elevation: 0 }
  },
}

/** Vrai si l'appareil peut suivre les mouvements : un écran tactile, avec des capteurs. */
export const canFollowPhone = () =>
  'DeviceOrientationEvent' in window && window.matchMedia('(pointer: coarse)').matches

const ANSWER_MS = 1500

/**
 * Fait suivre au regard les mouvements du téléphone. Seuls les changements
 * comptent : on garde la vue de départ, et le doigt reste utilisable.
 * Renvoie de quoi arrêter, ou null si l'appareil refuse ou ne répond pas.
 */
export async function followPhone(): Promise<(() => void) | null> {
  const sensor = DeviceOrientationEvent as typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> }
  try {
    // Sur iPhone, l'accord doit être demandé pendant un geste du visiteur.
    if (sensor.requestPermission && (await sensor.requestPermission()) !== 'granted') return null
  } catch {
    return null
  }
  let previous: Look | null = null
  return new Promise((resolve) => {
    const onMove = ({ alpha, beta, gamma }: DeviceOrientationEvent) => {
      if (alpha === null || beta === null || gamma === null) return
      const now = phoneLook(alpha, beta, gamma)
      if (previous) walkInput.look(turn(previous.bearing, now.bearing), now.elevation - previous.elevation)
      else {
        clearTimeout(silence)
        resolve(stop)
      }
      previous = now
    }
    const stop = () => window.removeEventListener('deviceorientation', onMove)
    const silence = setTimeout(() => {
      stop()
      resolve(null)
    }, ANSWER_MS)
    window.addEventListener('deviceorientation', onMove)
  })
}
