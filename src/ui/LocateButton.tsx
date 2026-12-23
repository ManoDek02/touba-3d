import { isInArea } from '../data/area'
import { startLocating, stopLocating } from '../geolocation/geolocation'
import { useAppStore } from '../state/store'
import { Icon } from './icons'

export function LocateButton() {
  const { geoStatus, position } = useAppStore()
  const on = geoStatus === 'active' || geoStatus === 'locating'
  return (
    <button type="button" className="locate" aria-pressed={on} onClick={on ? stopLocating : startLocating}>
      <Icon name="locate" />
      {geoStatus === 'locating' && !position ? 'Recherche de votre position…' : on ? 'Arrêter la localisation' : 'Me localiser'}
    </button>
  )
}

/** Explique pourquoi la position ne peut pas servir, et quoi faire. */
export function LocationNotice() {
  const { geoStatus, position } = useAppStore()
  let message: string | null = null
  if (geoStatus === 'denied') {
    message = 'La localisation est refusée. Autorisez-la dans les réglages du navigateur, ou choisissez un lieu de départ.'
  } else if (geoStatus === 'unavailable') {
    message = 'Position introuvable. Vérifiez que le GPS est activé, ou choisissez un lieu de départ.'
  } else if (position && !isInArea(position.lngLat)) {
    message = 'Vous n’êtes pas à Touba pour le moment. Choisissez un lieu de départ pour préparer votre trajet.'
  } else if (position && position.accuracy > 100) {
    message = `Position peu précise (à ${Math.round(position.accuracy)} m près). Elle s’améliore en général à ciel ouvert.`
  }
  return message && <p className="notice" role="status">{message}</p>
}
