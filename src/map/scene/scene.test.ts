import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { ESPLANADE_LOCAL, GALLERY_LOCAL, MOSQUE_FOOTPRINT, MOSQUE_ORIGIN } from '../../data/mosque'
import { PLACES } from '../../data/places'
import { toLocal } from '../../domain/geo'
import { buildStyle, FIRST_LAYER_ABOVE_SCENE } from '../style'
import { buildingArrays, guessHeight } from './buildingGeometry'
import { toGeometry } from './city'
import { decodeCity, type CityChunk } from './cityData'
import { CityStream } from './CityStream'
import { sunDirection } from './lighting'
import { mergeByMaterial } from './mergeByMaterial'
import { isFree, isInside } from './mosque/esplanade'
import { offsetOutline } from './mosque/walls'

const file = readFileSync('public/data/city.bin')
const city = decodeCity(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer).map((chunk) => ({ ...chunk, ...chunk.read() }))

describe('city.bin', () => {
  it('contient la ville entière', () => {
    expect(city.reduce((sum, chunk) => sum + chunk.buildings.length, 0)).toBeGreaterThan(120_000)
    expect(city.reduce((sum, chunk) => sum + chunk.trees.length, 0)).toBeGreaterThan(5_000)
    expect(city.reduce((sum, chunk) => sum + chunk.lamps.length, 0)).toBeGreaterThan(5_000)
  })
  it('lit chaque point dans son bloc', () => {
    for (const { center, lamps, trees } of city) {
      for (const [x, y] of [...lamps, ...trees]) expect(Math.max(Math.abs(x - center[0]), Math.abs(y - center[1]))).toBeLessThan(251)
    }
  })
  it('remplit les quartiers fondateurs', () => {
    for (const id of ['darou-salam', 'ndame', 'guede-bousso', 'palais-ndiouga-kebe']) {
      const [x, y] = toLocal(PLACES.find((place) => place.id === id)!.position, MOSQUE_ORIGIN)
      const around = city.flatMap((chunk) => chunk.buildings).filter(([p]) => Math.hypot(p[0] - x, p[1] - y) < 500)
      expect(around.length, id).toBeGreaterThan(150)
    }
  })
  it('laisse la place à notre modèle de la mosquée', () => {
    const footprint = MOSQUE_FOOTPRINT.map((p) => toLocal(p, MOSQUE_ORIGIN))
    const inside = city.flatMap((chunk) => chunk.buildings).filter((ring) => ring.some((point) => isInside(point, footprint)))
    expect(inside).toHaveLength(0)
  })
  it('donne des géométries valides, même pour le bloc le plus dense', () => {
    const densest = city.reduce((a, b) => (b.buildings.length > a.buildings.length ? b : a))
    const { position, index, sphere: [x, y, z, radius] } = buildingArrays(densest.buildings)
    expect(position.every(Number.isFinite)).toBe(true)
    expect(index.reduce((a, b) => Math.max(a, b))).toBeLessThan(position.length / 3)
    // Hors de cette sphère, un mur disparaîtrait de l'écran.
    for (let i = 0; i < position.length; i += 3) {
      if (Math.hypot(position[i] - x, position[i + 1] - y, position[i + 2] - z) > radius + 0.01) expect.fail('point hors de la sphère')
    }
  })
})

describe('buildingGeometry', () => {
  const square = [[0, 0], [10, 0], [10, 10], [0, 10]] as const
  it('oriente les murs vers l’extérieur et le toit vers le haut', () => {
    const geometry = toGeometry(buildingArrays([square]))
    const [p, n, index] = [geometry.getAttribute('position'), geometry.getAttribute('normal'), geometry.index!]
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, index.getX(i + k)))
      const face = b.sub(a).cross(c.sub(a)).normalize()
      expect(face.dot(new THREE.Vector3().fromBufferAttribute(n, index.getX(i)))).toBeGreaterThan(0.9)
    }
  })
  it('garde une ville basse', () => {
    for (const seed of [0, 0.5, 0.7, 0.99]) expect(guessHeight(200, seed)).toBeLessThan(11)
  })
})

it('le soleil se couche à l’ouest', () => {
  const west = sunDirection([270, 0])
  expect(west.x).toBeCloseTo(-1)
  expect(west.z).toBeCloseTo(0)
})

it('offsetOutline agrandit un contour anti-horaire', () => {
  const [corner] = offsetOutline([[0, 0], [10, 0], [10, 10], [0, 10]], 2)
  expect(corner[0]).toBeCloseTo(-2)
  expect(corner[1]).toBeCloseTo(-2)
})

it('mergeByMaterial garde la position de chaque exemplaire', () => {
  const material = new THREE.MeshBasicMaterial()
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, 2)
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, 0))
  mesh.setMatrixAt(1, new THREE.Matrix4().makeTranslation(9, 0, 0))
  const group = new THREE.Group()
  group.position.y = 5
  group.add(mesh)
  const merged = mergeByMaterial(new THREE.Group().add(group))
  expect(merged.children).toHaveLength(1)
  const box = new THREE.Box3().setFromObject(merged)
  expect([box.min.x, box.max.x, box.min.y]).toEqual([-0.5, 9.5, 4.5])
})

it('les pèlerins restent sur le parvis, hors des bâtiments', () => {
  expect(isFree([60, -30], 2)).toBe(true)
  expect(isFree([0, 0], 2)).toBe(false)
  expect(isFree([-87, 0], 2)).toBe(false)
  expect(GALLERY_LOCAL.every((p) => isInside(p, offsetOutline([...ESPLANADE_LOCAL].reverse(), 1)))).toBe(true)
})

it('seuls le trajet et les noms de quartiers passent devant la scène 3D', () => {
  const { layers } = buildStyle('day', 'http://localhost/')
  const above = layers.slice(layers.findIndex((layer) => layer.id === FIRST_LAYER_ABOVE_SCENE))
  expect(above.filter((layer) => layer.type !== 'symbol').map((layer) => layer.id)).toEqual(['route-casing', 'route-line'])
  expect(above.filter((layer) => layer.id.startsWith('roads_'))).toEqual([])
})

describe('CityStream', () => {
  const line: CityChunk[] = Array.from({ length: 20 }, (_, i) => ({
    center: [i * 500, 0], lamps: [], read: () => ({ buildings: [], trees: [] }),
  }))
  const settle = (stream: { onSettled?: () => void }) => new Promise<void>((resolve) => (stream.onSettled = resolve))

  it('construit du plus proche au plus loin, puis libère ce qui est derrière', async () => {
    const order: number[] = []
    const states: string[] = []
    const hooks: { onSettled?: () => void } = {}
    const stream = new CityStream(line, async (chunk) => {
      order.push(chunk.center[0])
      return new THREE.Group()
    }, (state) => {
      states.push(state)
      if (state === 'settled') hooks.onSettled?.()
    })

    let done = settle(hooks)
    stream.moveTo([0, 0], 1200)
    await done
    expect(order).toEqual([0, 500, 1000])
    expect(states.at(-2)).toBe('near')

    done = settle(hooks)
    stream.moveTo([8000, 0], 1200)
    await done
    expect(order.slice(3, 4)).toEqual([8000])
    expect(stream.size).toBe(5)
    expect(stream.group.children).toHaveLength(5)
  })
})
