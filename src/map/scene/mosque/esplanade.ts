import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ANNEX_LOCAL, ESPLANADE_LOCAL, GALLERY_LOCAL, MOSQUE_ANGLE, MOSQUE_FOOTPRINT, MOSQUE_ORIGIN } from '../../../data/mosque'
import { toLocal, type LocalPoint } from '../../../domain/geo'
import type { Glow } from '../glow'
import type { MosqueMaterials } from './materials'
import { createRandom } from './textures'

const ROBES = ['#ffffff', '#f4efe2', '#2a5ea8', '#1f7a5a', '#7a2f4a', '#e0a13a', '#f0f4f8', '#5b3d8a', '#c8553d', '#26303f']

export function isInside([x, y]: LocalPoint, polygon: readonly LocalPoint[]): boolean {
  let inside = false
  polygon.forEach(([x1, y1], i) => {
    const [x2, y2] = polygon[(i + 1) % polygon.length]
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside
  })
  return inside
}

/** Vrai si un disque de rayon `margin` tient sur le parvis sans toucher un bâtiment. */
export function isFree([x, y]: LocalPoint, margin: number): boolean {
  const mosque = MOSQUE_FOOTPRINT.map((p) => toLocal(p, MOSQUE_ORIGIN, MOSQUE_ANGLE))
  return Array.from({ length: 8 }, (_, i): LocalPoint => [
    x + Math.cos((i * Math.PI) / 4) * margin,
    y + Math.sin((i * Math.PI) / 4) * margin,
  ]).every((p) => isInside(p, ESPLANADE_LOCAL) && ![mosque, GALLERY_LOCAL, ANNEX_LOCAL].some((b) => isInside(p, b)))
}

function instances(points: readonly LocalPoint[], geometry: THREE.BufferGeometry, material: THREE.Material, altitude: number) {
  const mesh = new THREE.InstancedMesh(geometry, material, points.length)
  points.forEach(([x, y], i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, altitude, -y)))
  mesh.computeBoundingSphere()
  return mesh
}

/** Silhouettes de pèlerins : elles donnent l'échelle du parvis. */
export function pilgrims(count: number, altitude: number, m: MosqueMaterials) {
  const random = createRandom(21)
  const points: LocalPoint[] = []
  for (let tries = 0; points.length < count && tries < count * 30; tries++) {
    const lead: LocalPoint = [-95 + random() * 175, -60 + random() * 128]
    if (!isFree(lead, 7)) continue
    // On marche souvent en petits groupes.
    const group = 1 + Math.floor(random() * 3)
    for (let i = 0; i < group; i++) points.push([lead[0] + (random() - 0.5) * 3, lead[1] + (random() - 0.5) * 3])
  }
  const body = instances(points, new THREE.CylinderGeometry(0.16, 0.36, 1.45, 7).translate(0, 0.72, 0), m.robe, altitude)
  const head = instances(points, new THREE.SphereGeometry(0.17, 7, 6).translate(0, 1.6, 0), m.robe, altitude)
  points.forEach((_, i) => {
    body.setColorAt(i, new THREE.Color(ROBES[Math.floor(random() * ROBES.length)]))
    head.setColorAt(i, new THREE.Color(random() > 0.55 ? '#f3efe6' : '#4a3024'))
  })
  return [body, head]
}

/** Lampadaires à trois branches, parasols, et les halos des lampadaires. */
export function furniture(altitude: number, m: MosqueMaterials) {
  const lamps = [
    ...[-90, -64, -38, -12, 14].flatMap((x): LocalPoint[] => [[x, 66.5], [x, -58]]),
    ...[50, 74].flatMap((x): LocalPoint[] => [[x, 52], [x, -50]]),
    ...[-36, -18, 0, 46].map((y): LocalPoint => [76, y]),
    [30, 52], [26, -44], [50, 3], [50, -48],
  ].filter((p): p is LocalPoint => isInside(p as LocalPoint, ESPLANADE_LOCAL))
  const arm = (angle: number) =>
    mergeGeometries([
      new THREE.CylinderGeometry(0.05, 0.05, 0.9, 5).rotateZ(Math.PI / 2).translate(0.45, 6.3, 0).rotateY(angle),
      new THREE.CylinderGeometry(0.24, 0.14, 0.55, 6).translate(0.9, 6.65, 0).rotateY(angle),
    ])
  const post = mergeGeometries([
    new THREE.CylinderGeometry(0.09, 0.18, 6.6, 7).translate(0, 3.3, 0),
    new THREE.CylinderGeometry(0.4, 0.45, 0.5, 8).translate(0, 0.25, 0),
    ...[0, 1, 2].map((i) => arm((i * Math.PI * 2) / 3)),
  ])
  const parasols: LocalPoint[] = []
  for (let x = 24; x <= 48; x += 6) for (const y of [57, 63]) parasols.push([x, y])
  const parasol = mergeGeometries([
    new THREE.ConeGeometry(2.7, 0.9, 4).rotateY(Math.PI / 4).translate(0, 3.5, 0),
    new THREE.CylinderGeometry(0.06, 0.06, 3.2, 5).translate(0, 1.6, 0),
  ])
  const glows = lamps.map(([x, y]): Glow => [x, altitude + 6.7, -y, 3.2, 0.9])
  const pools = lamps.map(([x, y]): Glow => [x, altitude + 0.08, -y, 13, 0.4])
  return {
    objects: [instances(lamps, post, m.cream, altitude), instances(parasols, parasol, m.canvas, altitude)],
    glows,
    pools,
  }
}

/** Volée de marches devant une porte. */
export function steps(width: number, count: number, rise: number, m: MosqueMaterials) {
  const group = new THREE.Group()
  for (let i = 0; i < count; i++) {
    const depth = (count - i) * 0.7
    group.add(new THREE.Mesh(new THREE.BoxGeometry(width + (count - i) * 0.6, rise, depth).translate(0, rise * (i + 0.5), depth / 2), m.trim))
  }
  return group
}

