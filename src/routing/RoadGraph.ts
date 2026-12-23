import { distanceMeters, toLocal, type LngLat, type LocalPoint } from '../domain/geo'
import { MinHeap } from './MinHeap'

/** Format de public/data/roads.json, produit par scripts/build-roads.mjs. */
export interface RoadData {
  /** Paires lng, lat en 1e-6 degré, relatives au point précédent. */
  coords: readonly number[]
  /** Chaque rue est une suite d'indices de points. */
  ways: readonly (readonly number[])[]
}

export interface Route {
  path: LngLat[]
  /** Longueur totale, trajets hors rue compris. */
  meters: number
}

/** Point du réseau le plus proche d'une position, situé sur le segment a-b. */
interface Snap {
  a: number
  b: number
  point: LngLat
}

/** Au-delà, la position est considérée hors du réseau. */
const MAX_SNAP_M = 600

export class RoadGraph {
  private readonly points: LngLat[] = []
  private readonly neighbors: { node: number; meters: number }[][] = []
  /** Les mêmes points en mètres, dans un plan centré sur le réseau. */
  private readonly planar: LocalPoint[]
  private readonly origin: LngLat
  private readonly segments: (readonly [number, number])[] = []

  constructor({ coords, ways }: RoadData) {
    let lng = 0
    let lat = 0
    for (let i = 0; i < coords.length; i += 2) {
      lng += coords[i]
      lat += coords[i + 1]
      this.points.push([lng / 1e6, lat / 1e6])
      this.neighbors.push([])
    }
    this.origin = this.points[0]
    this.planar = this.points.map((point) => toLocal(point, this.origin))
    for (const way of ways) {
      for (let i = 1; i < way.length; i++) {
        const [a, b] = [way[i - 1], way[i]]
        const meters = distanceMeters(this.points[a], this.points[b])
        this.neighbors[a].push({ node: b, meters })
        this.neighbors[b].push({ node: a, meters })
        this.segments.push([a, b])
      }
    }
  }

  /** Plus court chemin à pied (A*), ou `null` si une position est hors réseau. */
  findRoute(from: LngLat, to: LngLat): Route | null {
    const start = this.snap(from)
    const end = this.snap(to)
    if (!start || !end) return null

    // Deux points d'un même espace ouvert (l'esplanade, par exemple) : rejoindre
    // la rue serait plus long que d'aller tout droit.
    const direct = distanceMeters(from, to)
    if (direct <= distanceMeters(from, start.point) + distanceMeters(end.point, to)) {
      return { path: [from, to], meters: direct }
    }

    const inner = this.shortestPath(start, end)
    if (!inner) return null
    const path = [from, ...inner, to].filter(
      (p, i, all) => i === 0 || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1],
    )
    return { path, meters: pathLength(path) }
  }

  private shortestPath(start: Snap, end: Snap): LngLat[] | null {
    const sameSegment =
      (start.a === end.a && start.b === end.b) || (start.a === end.b && start.b === end.a)
    if (sameSegment) return [start.point, end.point]

    const cost = new Map<number, number>()
    const previous = new Map<number, number>()
    const done = new Set<number>()
    const heap = new MinHeap<number>()
    const estimate = (node: number) => distanceMeters(this.points[node], end.point)
    const reach = (node: number, value: number, from?: number) => {
      if (value >= (cost.get(node) ?? Infinity)) return
      cost.set(node, value)
      if (from !== undefined) previous.set(node, from)
      heap.push(node, value + estimate(node))
    }
    for (const node of [start.a, start.b]) {
      reach(node, distanceMeters(start.point, this.points[node]))
    }

    // L'estimation vaut exactement le trajet restant depuis les deux extrémités
    // du segment d'arrivée : la première qui sort de la file est donc la bonne.
    for (let node = heap.pop(); node !== undefined; node = heap.pop()) {
      if (done.has(node)) continue
      done.add(node)
      if (node === end.a || node === end.b) {
        const nodes: LngLat[] = []
        for (let n: number | undefined = node; n !== undefined; n = previous.get(n)) {
          nodes.push(this.points[n])
        }
        return [start.point, ...nodes.reverse(), end.point]
      }
      for (const next of this.neighbors[node]) {
        reach(next.node, cost.get(node)! + next.meters, node)
      }
    }
    return null
  }

  private snap(position: LngLat): Snap | null {
    const [px, py] = toLocal(position, this.origin)
    let best: { a: number; b: number; t: number } | null = null
    let best2 = MAX_SNAP_M ** 2
    for (const [a, b] of this.segments) {
      const [ax, ay] = this.planar[a]
      const [bx, by] = this.planar[b]
      const dx = bx - ax
      const dy = by - ay
      const length2 = dx * dx + dy * dy
      const along = length2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / length2
      const t = Math.min(1, Math.max(0, along))
      const meters2 = (ax + t * dx - px) ** 2 + (ay + t * dy - py) ** 2
      if (meters2 < best2) {
        best2 = meters2
        best = { a, b, t }
      }
    }
    if (!best) return null
    const { a, b, t } = best
    const [p, q] = [this.points[a], this.points[b]]
    return { a, b, point: [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] }
  }
}

function pathLength(path: readonly LngLat[]): number {
  let total = 0
  for (let i = 1; i < path.length; i++) total += distanceMeters(path[i - 1], path[i])
  return total
}
