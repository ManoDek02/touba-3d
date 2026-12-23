import { useAppStore } from '../state/store'

let watchId: number | null = null

/** Démarre le suivi. À n'appeler que sur une action du visiteur. */
export function startLocating() {
  const { setGeo } = useAppStore.getState()
  if (watchId !== null) return
  // Les navigateurs réservent la géolocalisation aux pages HTTPS et à localhost.
  if (!('geolocation' in navigator) || !window.isSecureContext) {
    setGeo('unavailable', null)
    return
  }
  setGeo('locating')
  watchId = navigator.geolocation.watchPosition(
    ({ coords }) =>
      setGeo('active', { lngLat: [coords.longitude, coords.latitude], accuracy: coords.accuracy }),
    (error) => {
      // Une perte de signal passagère ne doit pas effacer la dernière position connue.
      if (error.code !== error.PERMISSION_DENIED && useAppStore.getState().position) return
      stopLocating()
      setGeo(error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable', null)
    },
    { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 },
  )
}

export function stopLocating() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId)
  watchId = null
  useAppStore.getState().setGeo('off', null)
}
