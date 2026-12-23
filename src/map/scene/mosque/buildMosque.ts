import * as THREE from 'three'
import {
  ANNEX_LOCAL,
  ESPLANADE_LOCAL,
  GALLERY_LOCAL,
  LAMP_FALL_LOCAL,
  LINK_LOCAL,
  MOSQUE_ANGLE,
  MOSQUE_FOOTPRINT,
  MOSQUE_ORIGIN,
} from '../../../data/mosque'
import { toLocal, type LocalPoint } from '../../../domain/geo'
import type { Glow } from '../glow'
import { mergeByMaterial } from '../mergeByMaterial'
import { furniture, pilgrims, steps } from './esplanade'
import type { MosqueMaterials } from './materials'
import { dome, kiosk, lampFall, minaret, prism } from './towers'
import { arcadeBuilding, archedWall, archPane, archTrim, counterClockwise, crenellations, offsetOutline, slab } from './walls'

const PAVING_TOP = 0.35
const FLOOR = 1.5
const WALL = 11.5
const ROOF = FLOOR + WALL

export const CORNER_MINARETS: readonly LocalPoint[] = [[38, 27], [38, -23], [-46, 32], [-46, -23]]
export const KIOSKS: readonly LocalPoint[] = [[20, -42], [27, -42], [34, -42]]
/** Portails : position et orientation. */
export const PORTALS: readonly (readonly [LocalPoint, angle: number])[] = [
  [[46.5, 0], Math.PI / 2],
  [[2, 33.5], Math.PI],
  [[2, -29.5], 0],
]

/** Pose un objet dans le repère du plan (x : qibla, y : nord) à une altitude donnée. */
function place<T extends THREE.Object3D>(object: T, [x, y]: LocalPoint, altitude = 0, angle = 0): T {
  object.position.set(x, altitude, -y)
  object.rotation.y = angle
  return object
}

/** Grand portail en arc outrepassé, tourné vers +z. */
function portal(width: number, height: number, m: MosqueMaterials) {
  const group = new THREE.Group()
  const arch = { width: width * 0.52, height: height * 0.72 }
  const depth = 3
  const wall = new THREE.Mesh(archedWall(width, height, arch, depth), m.pink)
  const door = new THREE.Mesh(archPane(arch.width, arch.height).translate(0, 0, -depth + 0.6), m.wood)
  const band = new THREE.Mesh(new THREE.BoxGeometry(width * 0.94, 1, 0.3).translate(0, height - 1.3, 0.05), m.band)
  group.add(wall, door, band)
  group.add(new THREE.Mesh(archTrim(arch, 0.55), m.trim))
  const half = width / 2
  group.add(crenellations(counterClockwise([[-half, 0], [half, 0], [half, depth], [-half, depth]]), height, m.pink, 1.5))
  group.add(new THREE.Mesh(new THREE.BoxGeometry(width, 0.4, depth).translate(0, height - 0.2, -depth / 2), m.trim))
  return group
}

/**
 * Modèle de la Grande Mosquée et de son parvis. Les contours au sol viennent
 * d'OpenStreetMap ; élévations, décors, minarets et coupoles sont restitués
 * d'après photos. Unités : mètres. Axes : x est, y haut, z sud.
 */
export function buildMosque(m: MosqueMaterials, detailed: boolean) {
  const mosque = new THREE.Group()
  const outline = counterClockwise(MOSQUE_FOOTPRINT.map((p) => toLocal(p, MOSQUE_ORIGIN, MOSQUE_ANGLE)))

  mosque.add(slab(counterClockwise(ESPLANADE_LOCAL), 0, PAVING_TOP, [m.paving, m.trim]))
  mosque.add(slab(offsetOutline(outline, 2.6), 0, FLOOR, [m.paving, m.pink]))

  mosque.add(
    arcadeBuilding(outline, {
      floor: FLOOR, height: WALL, bay: 5, arch: { width: 3.2, height: 5.8 },
      wall: m.pink, frieze: m.redBand, infill: m.glass, openEvery: 3,
      clerestory: { bottom: 7.1, width: 1, height: 2.1 },
    }, m),
  )
  for (const gallery of [GALLERY_LOCAL, LINK_LOCAL]) {
    mosque.add(
      arcadeBuilding(gallery, {
        floor: PAVING_TOP, height: 8.4, bay: 5.2, arch: { width: 3.9, height: 6.2 },
        wall: m.white, frieze: m.redBand, infill: m.lattice, openEvery: 4,
      }, m),
    )
  }
  mosque.add(
    arcadeBuilding(ANNEX_LOCAL, {
      floor: PAVING_TOP, height: 8, bay: 4.7, arch: { width: 2.6, height: 5.2 },
      wall: m.ochre, frieze: m.band, infill: m.lattice, openEvery: 99,
    }, m),
  )
  mosque.add(place(dome(5.2, m.greenDome, m), [67, 23], PAVING_TOP + 8))

  // Terrasse centrale surélevée, qui porte la grande coupole.
  mosque.add(slab([[8, -13], [40, -13], [40, 13], [8, 13]], ROOF - 0.2, 2.6, m.pink))
  mosque.add(crenellations([[8, -13], [40, -13], [40, 13], [8, 13]], ROOF + 2.4, m.pink))
  mosque.add(place(dome(9.4, m.blueDome, m), [25, 0], ROOF + 2.2))
  mosque.add(place(dome(6.8, m.blueDome, m), [21, -20], ROOF - 0.2))
  mosque.add(place(dome(6.8, m.greenDome, m), [21, 21], ROOF - 0.2))

  for (const [spot, angle] of PORTALS) {
    mosque.add(place(portal(11, 15, m), spot, FLOOR, angle))
    const out = 0.5
    const [dx, dy] = [Math.sin(angle) * out, -Math.cos(angle) * out]
    mosque.add(place(steps(9, 4, (FLOOR - PAVING_TOP) / 4, m), [spot[0] + dx, spot[1] + dy], PAVING_TOP, angle))
  }

  for (const corner of CORNER_MINARETS) {
    mosque.add(place(minaret(66, 3.7, m), corner))
    mosque.add(place(prism(5.6, 5.4, ROOF + 2.4, m.pink), corner))
    mosque.add(place(prism(5.8, 5.8, 0.9, m.band), corner, ROOF + 2.4))
  }
  // Les deux minarets ajoutés en 2013 : hauteur et position approximatives.
  const recent: LocalPoint[] = [[-86, 53], [-86, -45]]
  for (const extra of recent) mosque.add(place(minaret(66, 3.9, m), extra))
  mosque.add(place(lampFall(86.8, m), LAMP_FALL_LOCAL))

  const glows: Glow[] = [
    [LAMP_FALL_LOCAL[0], 66, -LAMP_FALL_LOCAL[1], 30, 0.3],
    ...[...CORNER_MINARETS, ...recent].map(([x, y]): Glow => [x, 58, -y, 16, 0.3]),
    [25, 26, 0, 30, 0.16],
  ]
  const pools: Glow[] = [
    [0, PAVING_TOP + 0.05, 0, 150, 0.3],
  ]
  if (detailed) {
    for (const spot of KIOSKS) mosque.add(place(kiosk(m), spot, PAVING_TOP))
    const extras = furniture(PAVING_TOP, m)
    mosque.add(...extras.objects, ...pilgrims(PAVING_TOP, m))
    glows.push(...extras.glows)
    pools.push(...extras.pools)
  }

  const model = mergeByMaterial(mosque)
  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    object.castShadow = object.material !== m.glass
    object.receiveShadow = true
  })
  return { mosque: model, glows, pools }
}
