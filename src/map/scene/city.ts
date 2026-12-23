import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildingArrays, seedOf, type BuildingArrays } from './buildingGeometry'
import type { Point } from './cityData'
import type { ChunkContent } from './cityWorker'
import type { Lighting } from './lighting'
import { NOISE_GLSL, patch } from './shaderPatches'

const PALMS_WITHIN_M = 150
const WALL_COLORS = ['#e9d8b8', '#f1e8d8', '#d9b98c', '#cfc6ba', '#e3c3a3', '#dfe0d2']

/** Façades dessinées par le shader : enduit, fenêtres, portes et lumières du soir. */
export function createBuildingMaterial(light: Lighting) {
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLamps = light.lamps
    shader.uniforms.uWalls = { value: WALL_COLORS.map((color) => new THREE.Color(color)) }
    shader.vertexShader = patch(
      shader.vertexShader,
      '#include <common>',
      `#include <common>
       attribute vec2 aWall; attribute vec2 aKind;
       varying vec2 vWall; varying vec2 vKind; varying vec3 vSpot;`,
    )
    shader.vertexShader = patch(
      shader.vertexShader,
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvWall = aWall; vKind = aKind; vSpot = position;',
    )
    shader.fragmentShader = patch(
      shader.fragmentShader,
      '#include <common>',
      `#include <common>
       varying vec2 vWall; varying vec2 vKind; varying vec3 vSpot;
       uniform float uLamps; uniform vec3 uWalls[6];
       ${NOISE_GLSL}`,
    )
    shader.fragmentShader = patch(
      shader.fragmentShader,
      '#include <color_fragment>',
      `float seed = vKind.x;
       vec3 plaster = uWalls[int(floor(fract(seed * 17.31) * 5.99))];
       vec3 lit = vec3(0.0);
       if (vKind.y > 0.5) {
         plaster = mix(plaster, vec3(0.55, 0.47, 0.38), 0.45) * (0.82 + 0.3 * vnoise(vSpot.xz * 0.5 + seed * 40.0));
       } else {
         float cells = max(1.0, floor(vWall.y / 3.3));
         float width = vWall.y / cells;
         float cell = floor(vWall.x / width);
         float floorIndex = floor(vSpot.y / 3.1);
         vec2 p = vec2((fract(vWall.x / width) - 0.5) * width, vSpot.y - floorIndex * 3.1);
         float random = hash21(vec2(cell + seed * 91.0, floorIndex + floor(vWall.y * 7.0)));
         bool door = floorIndex < 0.5 && random > 0.72;
         vec2 half_ = door ? vec2(0.6, 1.1) : vec2(0.55, 0.6);
         vec2 center = vec2(0.0, door ? 1.1 : 1.75);
         vec2 d = abs(p - center) - half_;
         float aa = max(fwidth(vWall.x) + fwidth(vSpot.y), 0.01);
         // De loin, les ouvertures deviennent plus petites qu'un pixel : on les fond.
         float detail = (1.0 - smoothstep(0.5, 1.6, aa)) * step(2.2, vWall.y);
         float opening = (1.0 - smoothstep(-aa * 0.5, aa * 0.5, max(d.x, d.y))) * step(0.22, random);
         float frame = 1.0 - smoothstep(0.0, aa, max(d.x, d.y) - 0.16);
         plaster *= mix(0.74, 1.0, smoothstep(0.0, 2.2, vSpot.y));
         plaster *= 0.94 + 0.12 * vnoise(vec2(vWall.x, vSpot.y) * 0.8 + seed * 50.0);
         plaster = mix(plaster, vec3(0.86, 0.8, 0.7), frame * detail * 0.35);
         vec3 pane = door ? mix(vec3(0.09, 0.22, 0.2), vec3(0.25, 0.13, 0.07), step(0.86, random)) : vec3(0.08, 0.1, 0.13);
         plaster = mix(plaster, pane, opening * detail);
         float on = step(0.45, fract(random * 7.7));
         lit = vec3(1.0, 0.62, 0.27) * uLamps * (door ? 0.25 : 1.0) * mix(0.05, opening * on * 1.5, detail);
         // Lueur de la rue au pied des murs.
         lit += plaster * vec3(1.0, 0.6, 0.3) * uLamps * 0.16 * (1.0 - smoothstep(0.0, 5.0, vSpot.y));
       }
       diffuseColor.rgb = plaster;`,
    )
    shader.fragmentShader = patch(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lit;',
    )
  }
  return material
}

function tint(geometry: THREE.BufferGeometry, color: string) {
  const c = new THREE.Color(color)
  const plain = geometry.index ? geometry.toNonIndexed() : geometry
  const count = plain.getAttribute('position').count
  plain.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => c.toArray()).flat(), 3))
  return plain
}

/** Arbre de rue : tronc et houppier irrégulier, en facettes. */
export function treeGeometry() {
  const blob = (radius: number, x: number, y: number, z: number, color: string) => {
    const g = new THREE.IcosahedronGeometry(radius, 1)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const k = 0.86 + 0.28 * seedOf([Math.round(p.getX(i) * 50), Math.round(p.getY(i) * 50 + p.getZ(i) * 90)])
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.78, p.getZ(i) * k)
    }
    g.computeVertexNormals()
    return tint(g.translate(x, y, z), color)
  }
  return mergeGeometries([
    tint(new THREE.CylinderGeometry(0.14, 0.24, 2.6, 5).translate(0, 1.3, 0), '#6b4f38'),
    blob(1.9, 0, 3.7, 0, '#5f7d3a'),
    blob(1.35, 1.1, 3.2, 0.5, '#54722f'),
    blob(1.25, -0.9, 3.3, -0.7, '#6d8a43'),
  ])
}

/** Palmier dattier, comme sur le parvis de la mosquée. */
export function palmGeometry() {
  const parts = [tint(new THREE.CylinderGeometry(0.22, 0.34, 6, 7).translate(0, 3, 0), '#7a6045')]
  for (let i = 0; i < 18; i++) {
    const frond = new THREE.PlaneGeometry(0.75, 3.6, 2, 5)
    const p = frond.getAttribute('position')
    const droop = i % 2 ? 0.22 : 0.1
    for (let k = 0; k < p.count; k++) {
      const t = (p.getY(k) + 1.8) / 3.6
      const side = p.getX(k) * (1 - t * 0.85) * (t < 0.1 ? 0.3 : 1)
      p.setXYZ(k, side, (i % 2 ? 0.5 : 1.7) * t - droop * 14 * t * t * 0.9 - Math.abs(side) * 0.45, t * 3.2)
    }
    frond.computeVertexNormals()
    parts.push(tint(frond.rotateY((i * Math.PI * 2) / 18 + (i % 3) * 0.12).translate(0, 6, 0), i % 2 ? '#5d7a3c' : '#6f8f45'))
  }
  return mergeGeometries(parts)
}

export const createPlantMaterial = () =>
  new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })

export function scatter(points: readonly Point[], geometry: THREE.BufferGeometry, material: THREE.Material) {
  const mesh = new THREE.InstancedMesh(geometry, material, points.length)
  const dummy = new THREE.Object3D()
  points.forEach((point, i) => {
    const seed = seedOf(point)
    dummy.position.set(point[0], 0, -point[1])
    dummy.rotation.y = seed * 40
    dummy.scale.setScalar(0.75 + seed * 0.6)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
  })
  mesh.computeBoundingSphere()
  mesh.castShadow = true
  return mesh
}

export function toGeometry({ position, normal, wall, kind, index, sphere }: BuildingArrays) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3, true))
  geometry.setAttribute('aWall', new THREE.BufferAttribute(wall, 2))
  geometry.setAttribute('aKind', new THREE.BufferAttribute(kind, 2))
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  const [x, y, z, radius] = sphere
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), radius)
  return geometry
}

/** Matériaux et géométries communs à tous les blocs de la ville. */
export function createCityKit(light: Lighting) {
  const building = createBuildingMaterial(light)
  const plant = createPlantMaterial()
  const tree = treeGeometry()
  const palm = palmGeometry()
  const build = ({ buildings, trees }: ChunkContent): THREE.Group => {
    const group = new THREE.Group()
    if (buildings) {
      const mesh = new THREE.Mesh(toGeometry(buildings), building)
      mesh.castShadow = true
      mesh.receiveShadow = true
      group.add(mesh)
    }
    // Les photos montrent des palmiers autour de la mosquée. Ailleurs, l'essence est inconnue.
    const near = trees.filter((point) => Math.hypot(...point) < PALMS_WITHIN_M)
    const others = trees.filter((point) => Math.hypot(...point) >= PALMS_WITHIN_M)
    if (near.length > 0) group.add(scatter(near, palm, plant))
    if (others.length > 0) group.add(scatter(others, tree, plant))
    return group
  }
  /** Une maison et deux arbres, pour préparer leurs effets avant l'arrivée des vrais. */
  const sample = build({
    buildings: buildingArrays([[[0, 0], [1, 0], [1, 1], [0, 1]]]),
    trees: [[0, 0], [PALMS_WITHIN_M, 0]],
  })
  return { build, sample }
}
