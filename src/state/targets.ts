import { PLACES } from '../data/places'
import type { LngLat } from '../domain/geo'
import { isPointKind, type PersonalPoints } from '../domain/personalPoint'

/** Tout ce vers quoi, ou depuis quoi, on peut marcher. */
export interface Target {
  id: string
  name: string
  position: LngLat
}

export function findTarget(id: string | null, points: PersonalPoints): Target | undefined {
  if (!isPointKind(id)) return PLACES.find((place) => place.id === id)
  const point = points[id]
  return point ? { id, name: point.name, position: point.position } : undefined
}

export function allTargets(points: PersonalPoints): Target[] {
  return [findTarget('retour', points), findTarget('rdv', points), ...PLACES].filter((t) => t !== undefined)
}
