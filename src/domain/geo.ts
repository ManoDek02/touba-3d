/** Position géographique au format GeoJSON : [longitude, latitude]. */
export type LngLat = readonly [lng: number, lat: number]

/** Point d'un repère local, en mètres. */
export type LocalPoint = readonly [x: number, y: number]

const EARTH_RADIUS_M = 6_371_008.8
const toRad = (deg: number) => (deg * Math.PI) / 180
const toDeg = (rad: number) => (rad * 180) / Math.PI

/** Distance à vol d'oiseau en mètres (formule de haversine). */
export function distanceMeters([lng1, lat1]: LngLat, [lng2, lat2]: LngLat): number {
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h))
}

/**
 * Convertit une position en mètres dans un repère local tourné de `angle`
 * radians (sens anti-horaire depuis l'est). Valable sur quelques kilomètres.
 */
export function toLocal([lng, lat]: LngLat, [lng0, lat0]: LngLat, angle = 0): LocalPoint {
  const east = toRad(lng - lng0) * EARTH_RADIUS_M * Math.cos(toRad(lat0))
  const north = toRad(lat - lat0) * EARTH_RADIUS_M
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return [east * cos + north * sin, -east * sin + north * cos]
}

/** Opération inverse de `toLocal`. */
export function fromLocal([x, y]: LocalPoint, [lng0, lat0]: LngLat, angle = 0): LngLat {
  const east = x * Math.cos(angle) - y * Math.sin(angle)
  const north = x * Math.sin(angle) + y * Math.cos(angle)
  return [
    lng0 + toDeg(east / (EARTH_RADIUS_M * Math.cos(toRad(lat0)))),
    lat0 + toDeg(north / EARTH_RADIUS_M),
  ]
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`
  return `${(meters / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km`
}

/** Marche tranquille : 4,5 km/h. */
const WALK_M_PER_MIN = 75

export function formatWalk(meters: number): string {
  const minutes = Math.max(1, Math.round(meters / WALK_M_PER_MIN))
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
}
