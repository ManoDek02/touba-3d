import { guessQuality, type Quality } from '../domain/quality'

const KEY = 'touba3d.quality'

/** Le stockage peut être interdit (navigation privée, réglages) : on s'en passe alors. */
export function savedQuality(): Quality | null {
  try {
    const value = localStorage.getItem(KEY)
    return value === 'high' || value === 'low' ? value : null
  } catch {
    return null
  }
}

export function saveQuality(quality: Quality) {
  try {
    localStorage.setItem(KEY, quality)
  } catch {
    // Le choix vaudra pour cette visite seulement.
  }
}

export function initialQuality(): Quality {
  if (typeof navigator === 'undefined') return 'high'
  const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  return savedQuality() ?? guessQuality({
    memory: device.deviceMemory,
    cores: device.hardwareConcurrency,
    saveData: device.connection?.saveData,
  })
}
