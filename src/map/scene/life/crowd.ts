import type { LocalPoint } from '../../../domain/geo'
import { canStand, groundAt, START } from '../../walk/area'
import { createRandom } from '../mosque/textures'
import { STALLS } from './layout'

export type Pose = 'walking' | 'standing' | 'seated'

export interface Person {
  at: LocalPoint
  /** Direction du regard, en radians depuis l'est du plan. */
  heading: number
  pose: Pose
  size: number
  /** Écart fait pour laisser passer le visiteur, en mètres. */
  aside: LocalPoint
  /** Trajet d'un marcheur, qu'il parcourt dans un sens puis dans l'autre. */
  route: { from: LocalPoint; length: number; angle: number; speed: number; travelled: number } | null
}

/** Nattes où l'on est assis en cercle. */
export interface Mat {
  at: LocalPoint
  color: number
}

/** Espace que chacun laisse au visiteur : plus près, une tête boucherait la vue. */
const ROOM_M = 2
const CLEAR_START_M = 5
/** Du centre d'une natte à son coin, plus la largeur d'une personne. */
const OFF_MAT_M = 2.8

const isRoomy = ([x, y]: LocalPoint, margin: number) =>
  Math.hypot(x - START[0], y - START[1]) > CLEAR_START_M &&
  [[0, 0], [margin, 0], [-margin, 0], [0, margin], [0, -margin]].every(([dx, dy]) => canStand([x + dx, y + dy]))

/** Répartit les pèlerins, toujours de la même façon. `share` : part de la foule complète. */
export function gather(share: number): { people: Person[]; mats: Mat[] } {
  const random = createRandom(21)
  const people: Person[] = []
  const mats: Mat[] = []
  // Du monde partout, et davantage là où commence la promenade et devant l'entrée est.
  const anywhere = (): LocalPoint => {
    const zone = random()
    if (zone < 0.3) return [38 + random() * 42, -60 + random() * 45]
    if (zone < 0.6) return [48 + random() * 50, -78 + random() * 160]
    return [-92 + random() * 145, -78 + random() * 160]
  }
  const isOffMats = ([x, y]: LocalPoint, gap: number) => mats.every(({ at }) => Math.hypot(x - at[0], y - at[1]) > gap)
  const spot = (margin: number, gap: number) => {
    for (let tries = 0; tries < 200; tries++) {
      const point = anywhere()
      if (isRoomy(point, margin) && isOffMats(point, gap)) return point
    }
    return null
  }
  const size = () => (random() < 0.12 ? 0.62 + random() * 0.15 : 0.93 + random() * 0.13)

  // À chaque étal, un vendeur derrière la table et quelques clients devant.
  for (const [x, y] of STALLS) {
    const front = y < 0 ? 1 : -1
    const facing = (front * Math.PI) / 2
    people.push({ at: [x + 0.4, y - front * 0.5], heading: facing, pose: 'standing', size: size(), aside: [0, 0], route: null })
    for (let k = 0; k < 3; k++) {
      const at: LocalPoint = [x - 1 + k + (random() - 0.5) * 0.4, y + front * (2.3 + random() * 0.6)]
      if (random() > 0.6 * share) continue
      people.push({ at, heading: facing + Math.PI + (random() - 0.5) * 0.7, pose: 'standing', size: size(), aside: [0, 0], route: null })
    }
  }

  const circle = (count: number, seated: boolean) => {
    for (let i = 0; i < count; i++) {
      const center = seated ? spot(1.8, 2 * OFF_MAT_M) : spot(1.4, OFF_MAT_M + 1)
      if (!center || (seated && STALLS.some(([x, y]) => Math.hypot(x - center[0], y - center[1]) < 6))) continue
      const members = seated ? 3 + Math.floor(random() * 3) : 2 + Math.floor(random() * 4)
      const radius = seated ? 1.05 : 0.5 + members * 0.09
      const turn = random() * Math.PI
      if (seated) mats.push({ at: center, color: random() })
      for (let k = 0; k < members; k++) {
        const angle = turn + (k * Math.PI * 2) / members
        people.push({
          at: [center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius],
          heading: angle + Math.PI + (random() - 0.5) * 0.5,
          pose: seated ? 'seated' : 'standing',
          size: size(),
          aside: [0, 0],
          route: null,
        })
      }
    }
  }
  // Les nattes d'abord : personne ne marche dessus ensuite.
  circle(18 * share, true)
  circle(60 * share, false)

  for (let i = 0; i < 170 * share; i++) {
    const from = spot(0.6, OFF_MAT_M)
    if (!from) continue
    const angle = random() * Math.PI * 2
    const side = angle + Math.PI / 2
    // Un second marcheur va souvent à côté du premier : le passage doit être libre pour tous.
    const starts = Array.from({ length: random() < 0.45 ? 2 : 1 }, (_, k): LocalPoint => [
      from[0] + Math.cos(side) * k * 0.75, from[1] + Math.sin(side) * k * 0.75,
    ])
    const isOpen = (meters: number) =>
      starts.every(([x, y]) => {
        const point: LocalPoint = [x + Math.cos(angle) * meters, y + Math.sin(angle) * meters]
        return canStand(point) && isOffMats(point, OFF_MAT_M)
      })
    let length = 0
    while (length < 48 && [0, 0.2, 0.4, 0.6, 0.8, 1].every((part) => isOpen(length + part))) length++
    if (length < 8) continue
    const speed = 0.8 + random() * 0.6
    const travelled = random() * length * 2
    for (const start of starts) {
      people.push({ at: start, heading: angle, pose: 'walking', size: size(), aside: [0, 0], route: { from: start, length, angle, speed, travelled } })
    }
  }
  for (const person of people) place(person, 0)
  return { people, mats }
}

function place(person: Person, seconds: number) {
  const { route } = person
  if (!route) return
  route.travelled += route.speed * seconds
  const lap = route.travelled % (route.length * 2)
  const back = lap > route.length
  const along = back ? route.length * 2 - lap : lap
  person.at = [route.from[0] + Math.cos(route.angle) * along, route.from[1] + Math.sin(route.angle) * along]
  // Demi-tour en douceur, un mètre avant et après chaque bout du trajet.
  const toEnd = Math.min(lap % route.length, route.length - (lap % route.length))
  const nearStart = lap % route.length < route.length / 2
  const half = (Math.PI / 2) * Math.max(0, 1 - toEnd)
  person.heading = route.angle + (back ? Math.PI : 0) + (nearStart ? -half : half)
}

/** Fait avancer les marcheurs. Ceux qui sont debout s'écartent devant le visiteur. */
export function stroll(people: readonly Person[], seconds: number, visitor: LocalPoint) {
  const ease = 1 - Math.exp(-seconds * 5)
  for (const person of people) {
    place(person, seconds)
    if (person.pose === 'seated') continue
    const [dx, dy] = [person.at[0] - visitor[0], person.at[1] - visitor[1]]
    const gap = Math.hypot(dx, dy)
    const push = gap < ROOM_M ? (ROOM_M - gap) / (gap || 1) : 0
    const wanted: LocalPoint = [dx * push, dy * push]
    const isFree = push === 0 || canStand([person.at[0] + wanted[0], person.at[1] + wanted[1]])
    person.aside = [0, 1].map((k) => person.aside[k] + ((isFree ? wanted[k] : 0) - person.aside[k]) * ease) as [number, number]
  }
}

/** Où quelqu'un se tient vraiment, écart compris. */
export const spotOf = ({ at, aside }: Person): LocalPoint => [at[0] + aside[0], at[1] + aside[1]]
export const altitudeOf = (person: Person) => groundAt(spotOf(person))
