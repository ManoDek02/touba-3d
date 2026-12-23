import { ANNEX_LOCAL, ESPLANADE_LOCAL, GALLERY_LOCAL, MOSQUE_ANGLE, MOSQUE_FOOTPRINT, MOSQUE_ORIGIN } from '../../data/mosque'
import { toLocal, type LocalPoint } from '../../domain/geo'
import { CORNER_MINARETS, KIOSKS, PORTALS } from '../scene/mosque/buildMosque'
import { isInside, LAMPS, PARASOLS, WALK_START } from '../scene/mosque/esplanade'
import { counterClockwise, offsetOutline } from '../scene/mosque/walls'

/** Distance gardée avec les murs, en mètres : plus près, on verrait à travers. */
const REACH = 0.8
const grown = (outline: readonly LocalPoint[], by: number) => offsetOutline(counterClockwise(outline), by)

const parvis = grown(ESPLANADE_LOCAL, -REACH)
const walls = [
  // La mosquée repose sur un socle, plus large qu'elle de 2,6 m.
  grown(MOSQUE_FOOTPRINT.map((p) => toLocal(p, MOSQUE_ORIGIN, MOSQUE_ANGLE)), 2.6 + REACH),
  grown(GALLERY_LOCAL, REACH),
  grown(ANNEX_LOCAL, REACH),
]
const posts: readonly (readonly [LocalPoint, radius: number])[] = [
  ...CORNER_MINARETS.map((p) => [p, 5.6 + REACH] as const),
  ...PORTALS.map(([p]) => [p, 6 + REACH] as const),
  ...KIOSKS.map((p) => [p, 2.7 + REACH] as const),
  ...LAMPS.map((p) => [p, 1] as const),
  ...PARASOLS.map((p) => [p, 0.6] as const),
]

/** Vrai si l'on peut se tenir à cet endroit du parvis (repère de la mosquée, en mètres). */
export function canStand(point: LocalPoint): boolean {
  return (
    isInside(point, parvis) &&
    !walls.some((wall) => isInside(point, wall)) &&
    !posts.some(([[x, y], radius]) => Math.hypot(point[0] - x, point[1] - y) < radius)
  )
}

const PERSON_M = 0.6

/** Avance d'un pas. Contre un mur ou une personne, on glisse le long au lieu de rester bloqué. */
export function walk([x, y]: LocalPoint, [dx, dy]: LocalPoint, people: readonly LocalPoint[] = []): LocalPoint {
  const isClear = ([px, py]: LocalPoint) => !people.some(([qx, qy]) => Math.hypot(px - qx, py - qy) < PERSON_M)
  const choices: LocalPoint[] = [[x + dx, y + dy], [x + dx, y], [x, y + dy]]
  return choices.find((point) => canStand(point) && isClear(point)) ?? [x, y]
}

/** À l'angle sud-est du parvis : la façade, les coupoles et Lamp Fall tiennent dans la vue. */
export const START = WALK_START
export const START_TARGET: LocalPoint = [5, 0]
