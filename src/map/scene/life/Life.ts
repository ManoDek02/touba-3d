import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { LocalPoint } from '../../../domain/geo'
import { groundAt } from '../../walk/area'
import { createPlantMaterial, palmGeometry, scatter } from '../city'
import type { MosqueMaterials } from '../mosque/materials'
import { createRandom } from '../mosque/textures'
import { altitudeOf, gather, spotOf, stroll, type Person } from './crowd'
import { EDGE_PALMS, PARVIS_PALMS, STALLS, VEHICLES } from './layout'
import { matGeometry, personParts, planterGeometry, stallGeometry, vehicleGeometry, wingGeometry } from './shapes'

const ROBES = ['#ffffff', '#f4efe2', '#2a5ea8', '#1f7a5a', '#7a2f4a', '#e0a13a', '#f0f4f8', '#5b3d8a', '#c8553d', '#26303f']
const SKINS = ['#4a3024', '#3c261c', '#5a3b2a']
const CAPS = ['#f3efe6', '#f3efe6', '#1f2430', '#7a2f2a', '#2f5d4a']
const SHARE = { high: 1, low: 0.75 } as const
const STEPS_PER_M = 1.35

interface Bird {
  center: readonly [x: number, height: number, y: number]
  radius: number
  speed: number
  phase: number
}

/** Un ensemble de personnes dessinées avec les mêmes formes. */
interface Cast {
  people: Person[]
  meshes: THREE.InstancedMesh[]
}

/**
 * Vie autour de la mosquée. Pèlerins et palmiers se voient toujours ; étals,
 * véhicules et oiseaux, imaginés, seulement à hauteur d'homme : sur la carte,
 * on pourrait les prendre pour de vrais repères.
 */
export class Life {
  readonly group = new THREE.Group()
  private readonly street = new THREE.Group()
  private readonly people: Person[]
  private readonly casts: Cast[]
  private readonly shades: THREE.InstancedMesh
  private readonly birds: Bird[]
  private readonly wings: readonly [THREE.InstancedMesh, THREE.InstancedMesh]
  private readonly dummy = new THREE.Object3D()
  private time = 0

  constructor(m: MosqueMaterials, quality: 'high' | 'low') {
    const plant = createPlantMaterial()
    const random = createRandom(8)
    const { people, mats } = gather(SHARE[quality])
    this.people = people

    const pick = (colors: readonly string[]) => new THREE.Color(colors[Math.floor(random() * colors.length)])
    this.casts = [
      { people: people.filter(({ pose }) => pose !== 'seated'), parts: personParts.upright() },
      { people: people.filter(({ pose }) => pose === 'seated'), parts: personParts.seated() },
    ].map(({ people, parts }) => ({
      people,
      meshes: parts.map((geometry, part) => {
        const mesh = new THREE.InstancedMesh(geometry, m.robe, people.length)
        people.forEach((_, i) => mesh.setColorAt(i, pick([ROBES, SKINS, CAPS][part])))
        return mesh
      }),
    }))
    this.group.add(...this.casts.flatMap(({ meshes }) => meshes))

    // Les ombres portées ne suivent pas ce qui bouge : une tache douce ancre chacun au sol.
    this.shades = new THREE.InstancedMesh(new THREE.CircleGeometry(0.42, 12).rotateX(-Math.PI / 2), shadeMaterial(), people.length)
    this.shades.renderOrder = 6
    this.group.add(this.shades)

    this.group.add(scatter([...PARVIS_PALMS, ...EDGE_PALMS], palmGeometry(), plant))
    // Une seule instance : ces objets partagent ainsi l'effet déjà préparé pour les arbres.
    const still = (geometries: THREE.BufferGeometry[]) => {
      const mesh = new THREE.InstancedMesh(mergeGeometries(geometries), plant, 1)
      mesh.setMatrixAt(0, new THREE.Matrix4())
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.computeBoundingSphere()
      return mesh
    }
    const put = (geometry: THREE.BufferGeometry, at: LocalPoint, angle = 0) =>
      geometry.rotateY(angle).translate(at[0], groundAt(at), -at[1])
    this.group.add(still([
      ...PARVIS_PALMS.map((at) => put(planterGeometry(), at)),
      ...mats.map(({ at, color }) => put(matGeometry(color), at, color * 6)),
    ]))
    this.street.add(still([
      ...STALLS.map((at, i) => put(stallGeometry(i), at, at[1] < 0 ? Math.PI : 0)),
      ...VEHICLES.map(({ at, along, kind }, i) => put(vehicleGeometry(kind, i), at, (along ? 0 : Math.PI / 2) + (i % 2) * Math.PI)),
    ]))

    this.birds = Array.from({ length: 34 }, (_, i) => {
      const flock = i % 3
      return {
        center: [[-24, 74, 0], [30, 46, -8], [66, 30, 30]][flock] as [number, number, number],
        radius: 14 + flock * 6 + random() * 12,
        speed: (flock === 1 ? -1 : 1) * (0.32 + random() * 0.1),
        phase: random() * 1.6 + flock,
      }
    })
    const wing = (side: 1 | -1) => new THREE.InstancedMesh(wingGeometry(side), plant, this.birds.length)
    this.wings = [wing(1), wing(-1)]
    this.street.add(...this.wings)
    // Leur sphère englobante serait à recalculer à chaque image.
    for (const mesh of [...this.casts.flatMap(({ meshes }) => meshes), this.shades, ...this.wings]) mesh.frustumCulled = false

    this.street.visible = false
    this.group.add(this.street)
    this.pose()
  }

  /** Personnes assises, que l'on contourne ; les autres s'écartent. */
  get seated(): LocalPoint[] {
    return this.people.filter(({ pose }) => pose === 'seated').map(({ at }) => at)
  }

  /** Vrai à hauteur d'homme, quand le décor de rue est visible. */
  set closeUp(closeUp: boolean) {
    this.street.visible = closeUp
  }

  update(seconds: number, visitor: LocalPoint) {
    this.time += seconds
    stroll(this.people, seconds, visitor)
    this.pose()
  }

  private pose() {
    const { dummy } = this
    let shade = 0
    for (const { people, meshes } of this.casts) {
      people.forEach((person, i) => {
        const { heading, size, route } = person
        const at = spotOf(person)
        const altitude = altitudeOf(person)
        const stride = route ? route.travelled * STEPS_PER_M * Math.PI : this.time * 0.5 + i
        dummy.position.set(at[0], altitude + (route ? Math.abs(Math.sin(stride)) * 0.035 : 0), -at[1])
        // Balancement de la marche, ou léger mouvement de quelqu'un qui attend.
        dummy.rotation.set(0, heading + Math.PI / 2 + Math.sin(stride) * (route ? 0.09 : 0.06), Math.sin(stride) * (route ? 0.035 : 0.012))
        dummy.scale.setScalar(size)
        dummy.updateMatrix()
        for (const mesh of meshes) mesh.setMatrixAt(i, dummy.matrix)
        dummy.position.y = altitude + 0.045
        dummy.rotation.set(0, 0, 0)
        dummy.updateMatrix()
        this.shades.setMatrixAt(shade++, dummy.matrix)
      })
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true
    }
    this.shades.instanceMatrix.needsUpdate = true

    this.birds.forEach(({ center, radius, speed, phase }, i) => {
      const angle = this.time * speed + phase
      const flap = Math.sin(this.time * 11 + phase * 9) * (Math.sin(this.time * 0.7 + phase * 5) > 0 ? 0.7 : 0.12)
      dummy.position.set(center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle * 2 + phase) * 3, center[2] + Math.sin(angle) * radius)
      dummy.scale.setScalar(1)
      this.wings.forEach((mesh, k) => {
        dummy.rotation.set(0, -angle + (speed > 0 ? 0 : Math.PI), (k === 0 ? 1 : -1) * flap)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      })
    })
    for (const mesh of this.wings) mesh.instanceMatrix.needsUpdate = true
  }
}

const shadeMaterial = () =>
  new THREE.MeshBasicMaterial({ color: '#2a1c10', transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
