import type { LocalPoint } from '../../../domain/geo'
import type { Vehicle } from './layout'

/**
 * Vraies rues d'OpenStreetMap autour du parvis (plan de la mosquée, en mètres) :
 * depuis le sud-ouest, le long du sud, de l'est puis du nord, vers le nord-ouest.
 */
export const STREET: readonly LocalPoint[] = [
  [-315, -290], [-257, -230], [-182.7, -151], [-160, -131], [-143.9, -117.8], [-124.6, -109.5], [-108.3, -104.4],
  [-50.5, -102.9], [47.3, -101.4], [108.5, -100.4], [154, -98.8], [165, -92], [167.1, -74], [167.4, -38.3],
  [165.6, 57.3], [164.8, 68.9], [162.3, 77.3], [151.8, 89.5], [128.3, 90.3], [50, 90], [-24.5, 89.8], [-36, 90.5],
  [-42, 97], [-47.9, 109.5], [-105.6, 235], [-119.6, 265.9], [-127.5, 285.6],
]

/** On roule à droite, à cette distance du milieu de la rue. */
const LANE_M = 1.7
const FLEET = 16

const lengths = STREET.slice(1).map(([x, y], i) => Math.hypot(x - STREET[i][0], y - STREET[i][1]))
const TOTAL_M = lengths.reduce((sum, length) => sum + length, 0)

export interface Driver {
  kind: Vehicle['kind']
  /** Sens de circulation le long de la rue. */
  direction: 1 | -1
  speed: number
  travelled: number
}

/** Tous ceux d'un même sens roulent à la même allure : personne ne se rattrape. */
export const fleet = (): Driver[] =>
  Array.from({ length: FLEET }, (_, i) => {
    const direction = i % 2 === 0 ? 1 : -1
    const uneven = ((i * 7) % 5) * 3
    return { kind: (['taxi', 'car', 'bus', 'car', 'taxi'] as const)[i % 5], direction, speed: direction === 1 ? 6.5 : 5.8, travelled: (i * TOTAL_M) / FLEET + uneven }
  })

/** Position au milieu de la rue, `meters` après son début. */
function along(meters: number): LocalPoint {
  let rest = Math.min(TOTAL_M, Math.max(0, meters))
  let i = 0
  while (i < lengths.length - 1 && rest > lengths[i]) rest -= lengths[i++]
  const [[ax, ay], [bx, by]] = [STREET[i], STREET[i + 1]]
  const t = rest / lengths[i]
  return [ax + (bx - ax) * t, ay + (by - ay) * t]
}

/** Où se trouve un véhicule, et vers où il roule (radians depuis l'est du plan). */
export function driverAt({ direction, travelled }: Driver): { at: LocalPoint; heading: number; size: number } {
  const lap = travelled % TOTAL_M
  const meters = direction === 1 ? lap : TOTAL_M - lap
  // Viser un peu devant et un peu derrière arrondit les virages.
  const [ahead, behind] = [along(meters + direction * 3), along(meters - direction * 3)]
  const heading = Math.atan2(ahead[1] - behind[1], ahead[0] - behind[0])
  const at: LocalPoint = [
    (ahead[0] + behind[0]) / 2 + Math.sin(heading) * LANE_M,
    (ahead[1] + behind[1]) / 2 - Math.cos(heading) * LANE_M,
  ]
  // Loin du parvis, aux deux bouts de la rue, on apparaît et disparaît sans saut.
  return { at, heading, size: Math.min(1, Math.min(lap, TOTAL_M - lap) / 12) }
}
