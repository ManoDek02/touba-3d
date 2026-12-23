import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ESPLANADE_LOCAL } from '../../../data/mosque'
import type { LocalPoint } from '../../../domain/geo'
import type { Glow } from '../glow'
import type { MosqueMaterials } from './materials'

export function isInside([x, y]: LocalPoint, polygon: readonly LocalPoint[]): boolean {
  let inside = false
  polygon.forEach(([x1, y1], i) => {
    const [x2, y2] = polygon[(i + 1) % polygon.length]
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside
  })
  return inside
}

function instances(points: readonly LocalPoint[], geometry: THREE.BufferGeometry, material: THREE.Material, altitude: number) {
  const mesh = new THREE.InstancedMesh(geometry, material, points.length)
  points.forEach(([x, y], i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, altitude, -y)))
  mesh.computeBoundingSphere()
  return mesh
}

export const LAMPS: readonly LocalPoint[] = [
  ...[-90, -64, -38, -12, 14].flatMap((x): LocalPoint[] => [[x, 66.5], [x, -58]]),
  ...[50, 74].flatMap((x): LocalPoint[] => [[x, 52], [x, -50]]),
  ...[-36, -18, 0, 46].map((y): LocalPoint => [76, y]),
  [30, 52], [26, -44], [50, 3], [50, -48],
].filter((p): p is LocalPoint => isInside(p as LocalPoint, ESPLANADE_LOCAL))
export const PARASOLS: readonly LocalPoint[] = [24, 30, 36, 42, 48].flatMap((x): LocalPoint[] => [[x, 57], [x, 63]])

/** Lampadaires à trois branches, parasols, et les halos des lampadaires. */
export function furniture(altitude: number, m: MosqueMaterials) {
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
  const parasol = mergeGeometries([
    new THREE.ConeGeometry(2.7, 0.9, 4).rotateY(Math.PI / 4).translate(0, 3.5, 0),
    new THREE.CylinderGeometry(0.06, 0.06, 3.2, 5).translate(0, 1.6, 0),
  ])
  const glows = LAMPS.map(([x, y]): Glow => [x, altitude + 6.7, -y, 3.2, 0.9])
  const pools = LAMPS.map(([x, y]): Glow => [x, altitude + 0.08, -y, 13, 0.4])
  return {
    objects: [instances(LAMPS, post, m.cream, altitude), instances(PARASOLS, parasol, m.canvas, altitude)],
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

