/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PLACES } from '../data/places'
import { distanceMeters, type LngLat } from '../domain/geo'
import { MinHeap } from './MinHeap'
import { RoadGraph } from './RoadGraph'

it('MinHeap rend les éléments dans l’ordre', () => {
  const heap = new MinHeap<number>()
  const values = [5, 3, 8, 1, 9, 2, 7, 3]
  values.forEach((v) => heap.push(v, v))
  expect(values.map(() => heap.pop())).toEqual([1, 2, 3, 3, 5, 7, 8, 9])
  expect(heap.pop()).toBeUndefined()
})

describe('petit réseau', () => {
  // Carré 0-1-2-3 d'environ 111 m de côté, sans rue entre 3 et 0.
  const graph = new RoadGraph({
    coords: [0, 0, 1000, 0, 0, 1000, -1000, 0],
    ways: [[0, 1, 2, 3]],
  })
  it('suit les rues au lieu de couper tout droit', () => {
    const route = graph.findRoute([0, 0], [0, 0.001])!
    expect(route.path).toHaveLength(4)
    expect(route.meters).toBeCloseTo(3 * 111.2, 0)
  })
  it('part du milieu d’une rue sans revenir au carrefour', () => {
    expect(graph.findRoute([0.0002, 0], [0.0007, 0])!.meters).toBeCloseTo(55.6, 0)
  })
  it('va tout droit entre deux points proches, loin de toute rue', () => {
    expect(graph.findRoute([0.0005, -0.001], [0.0007, -0.001])!.path).toHaveLength(2)
  })
  it('refuse une position trop éloignée', () => {
    expect(graph.findRoute([0.1, 0.1], [0, 0])).toBeNull()
  })
})

const file = 'public/data/roads.json'
describe.runIf(existsSync(file))('réseau réel de Touba', () => {
  const graph = new RoadGraph(JSON.parse(readFileSync(file, 'utf8')))
  const pairs = PLACES.flatMap((a, i) => PLACES.slice(i + 1).map((b) => [a, b] as const))

  // Un test par lieu : ensemble, ces trajets dépasseraient la durée permise à un seul test.
  it.each(PLACES.slice(0, -1).map(({ id }) => id))('relie %s aux lieux suivants par un trajet plausible', (id) => {
    for (const [a, b] of pairs.filter(([from]) => from.id === id)) {
      const route = graph.findRoute(a.position, b.position)
      expect(route, `${a.id} vers ${b.id}`).not.toBeNull()
      const direct = distanceMeters(a.position, b.position)
      expect(route!.meters).toBeGreaterThanOrEqual(direct - 0.01)
      // La marge fixe couvre la N3 : deux chaussées qu'on ne traverse qu'aux carrefours.
      expect(route!.meters, `${a.id} vers ${b.id}`).toBeLessThan(direct * 1.8 + 500)
    }
  })
  it('donne la même longueur dans les deux sens', () => {
    for (const [a, b] of pairs.slice(0, 15)) {
      const there = graph.findRoute(a.position, b.position)!.meters
      expect(graph.findRoute(b.position, a.position)!.meters).toBeCloseTo(there, 3)
    }
  })
  it('refuse une position hors de Touba (Dakar)', () => {
    const dakar: LngLat = [-17.4467, 14.6928]
    expect(graph.findRoute(dakar, PLACES[0].position)).toBeNull()
  })
  it('calcule un long trajet rapidement', () => {
    const start = performance.now()
    graph.findRoute([-15.9053, 14.8211], [-15.8755, 14.89])
    expect(performance.now() - start).toBeLessThan(500)
  })
})
