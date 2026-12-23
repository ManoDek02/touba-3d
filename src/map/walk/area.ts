import { ANNEX_LOCAL, ESPLANADE_LOCAL, GALLERY_LOCAL, LINK_LOCAL, MOSQUE_ANGLE, MOSQUE_FOOTPRINT, MOSQUE_ORIGIN } from '../../data/mosque'
import { toLocal, type LocalPoint } from '../../domain/geo'
import { EDGE_PALMS, PARVIS_PALMS, STALLS, VEHICLES, VEHICLE_SIZE } from '../scene/life/layout'
import { CORNER_MINARETS, KIOSKS, PAVING_TOP, PORTALS } from '../scene/mosque/buildMosque'
import { isInside, LAMPS, PARASOLS } from '../scene/mosque/esplanade'
import { counterClockwise, offsetOutline } from '../scene/mosque/walls'

/** Distance gardée avec les murs, en mètres : plus près, on verrait à travers. */
const REACH = 0.8
const PERSON_M = 0.6
const grown = (outline: readonly LocalPoint[], by: number) => offsetOutline(counterClockwise(outline), by)

/** Le parvis et la bande de sable qui l'entoure, sans aller jusqu'aux maisons. */
const LIMITS = { west: -94, east: 100, south: -81, north: 84 }
const walls = [
  // La mosquée repose sur un socle, plus large qu'elle de 2,6 m.
  grown(MOSQUE_FOOTPRINT.map((p) => toLocal(p, MOSQUE_ORIGIN, MOSQUE_ANGLE)), 2.6 + REACH),
  grown(GALLERY_LOCAL, REACH),
  grown(ANNEX_LOCAL, REACH),
  grown(LINK_LOCAL, REACH),
]
const posts: readonly (readonly [LocalPoint, radius: number])[] = [
  ...CORNER_MINARETS.map((p) => [p, 5.6 + REACH] as const),
  ...KIOSKS.map((p) => [p, 2.7 + REACH] as const),
  ...LAMPS.map((p) => [p, 1] as const),
  ...PARASOLS.map((p) => [p, 0.6] as const),
  ...PARVIS_PALMS.map((p) => [p, 1.9] as const),
  ...EDGE_PALMS.map((p) => [p, 0.8] as const),
  ...STALLS.map((p) => [p, 2.2] as const),
  // Bâtiment à huit côtés au nord-est du parvis, présent dans OpenStreetMap.
  [[95, 58], 12],
]

/** Portails et leurs marches : 11,4 m de large, 3,3 m en avant du seuil. */
const isInPortal = ([x, y]: LocalPoint) =>
  PORTALS.some(([[px, py], angle]) => {
    const [dx, dy] = [x - px, y - py]
    const out = dx * Math.sin(angle) - dy * Math.cos(angle)
    const side = dx * Math.cos(angle) + dy * Math.sin(angle)
    return Math.abs(side) < 5.7 + REACH && Math.abs(out) < 3.3 + REACH
  })

const isInVehicle = ([x, y]: LocalPoint) =>
  VEHICLES.some(({ at, along, kind }) => {
    const [length, width] = VEHICLE_SIZE[kind]
    const [dx, dy] = [Math.abs(x - at[0]), Math.abs(y - at[1])]
    return (along ? dx : dy) < length / 2 + REACH && (along ? dy : dx) < width / 2 + REACH
  })

/** Vrai si l'on peut se tenir à cet endroit (repère de la mosquée, en mètres). */
export function canStand(point: LocalPoint): boolean {
  const [x, y] = point
  return (
    x > LIMITS.west && x < LIMITS.east && y > LIMITS.south && y < LIMITS.north &&
    !posts.some(([[px, py], radius]) => Math.hypot(x - px, y - py) < radius) &&
    !walls.some((wall) => isInside(point, wall)) &&
    !isInPortal(point) &&
    !isInVehicle(point)
  )
}

/** Hauteur du sol : le dallage forme une marche au-dessus du sable. */
export const groundAt = (point: LocalPoint) => (isInside(point, ESPLANADE_LOCAL) ? PAVING_TOP : 0)

/** Avance d'un pas. Contre un mur ou une personne, on glisse le long au lieu de rester bloqué. */
export function walk([x, y]: LocalPoint, [dx, dy]: LocalPoint, people: readonly LocalPoint[] = []): LocalPoint {
  // On peut toujours s'éloigner de quelqu'un qui s'est trop approché.
  const isClear = ([px, py]: LocalPoint) =>
    !people.some(([qx, qy]) => {
      const gap = Math.hypot(px - qx, py - qy)
      return gap < PERSON_M && gap < Math.hypot(x - qx, y - qy)
    })
  const choices: LocalPoint[] = [[x + dx, y + dy], [x + dx, y], [x, y + dy]]
  return choices.find((point) => canStand(point) && isClear(point)) ?? [x, y]
}

/** À l'angle sud-est du parvis : la façade, les coupoles et Lamp Fall tiennent dans la vue. */
export const START: LocalPoint = [70, -50]
export const START_TARGET: LocalPoint = [5, 0]
