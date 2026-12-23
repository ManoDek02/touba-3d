import * as THREE from 'three'
import type { Lighting } from '../lighting'
import { patch } from '../shaderPatches'
import { domeTiles, frieze, lattice, marble, minaretFace, paving } from './textures'

const GLASS = ['#7da2f0', '#f2d469', '#a9dc9a', '#8fb4f5']

export function createMosqueMaterials(light: Lighting) {
  /** Texture neutre des matières unies : elles partagent ainsi l'effet des autres. */
  const plain = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  plain.colorSpace = THREE.SRGBColorSpace
  plain.needsUpdate = true

  /**
   * Éclairage nocturne : `flood` imite les projecteurs qui lèchent les façades,
   * `glow` fait luire la matière elle-même (vitraux, intérieurs).
   */
  const make = (options: THREE.MeshStandardMaterialParameters, flood = 0.55, glow = 0) => {
    const material = new THREE.MeshStandardMaterial({ roughness: 0.8, map: plain, ...options })
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uLamps = light.lamps
      shader.uniforms.uFlood = { value: flood }
      shader.uniforms.uGlow = { value: glow }
      shader.vertexShader = patch(shader.vertexShader, '#include <common>', '#include <common>\nvarying float vHeight;')
      shader.vertexShader = patch(
        shader.vertexShader,
        '#include <project_vertex>',
        `#include <project_vertex>
         vec4 spot = vec4( transformed, 1.0 );
         #ifdef USE_INSTANCING
           spot = instanceMatrix * spot;
         #endif
         vHeight = ( modelMatrix * spot ).y;`,
      )
      shader.fragmentShader = patch(
        shader.fragmentShader,
        '#include <common>',
        '#include <common>\nvarying float vHeight;\nuniform float uLamps, uFlood, uGlow;',
      )
      shader.fragmentShader = patch(
        shader.fragmentShader,
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         float wash = mix( 1.0, 0.5, smoothstep( 2.0, 45.0, vHeight ) ) + 0.35 * smoothstep( 48.0, 80.0, vHeight );
         totalEmissiveRadiance += diffuseColor.rgb * uLamps * ( vec3( 1.0, 0.72, 0.42 ) * wash * uFlood + uGlow );`,
      )
    }
    // Un seul programme pour toutes les matières : en préparer un prend environ 0,3 s à la carte graphique.
    material.customProgramCacheKey = () => 'mosque'
    return material
  }
  const repeat = (texture: THREE.Texture, x: number, y: number) => {
    texture.repeat.set(x, y)
    return texture
  }

  return {
    pink: make({ map: repeat(marble(['#e6bfa8', '#dfb199', '#edccb8', '#d9a88f', '#e9c6ae'], '#c99c86', 3), 1 / 8, 1 / 8) }),
    white: make({ map: repeat(marble(['#f3efe7', '#ece7de', '#f7f4ee', '#e6e1d8'], '#d8d1c5', 8), 1 / 8, 1 / 8), roughness: 0.6 }),
    ochre: make({ map: repeat(marble(['#e3b867', '#ddb05c', '#e9c277'], '#c99a49', 4), 1 / 8, 1 / 8) }),
    trim: make({ color: '#f6f1e6', roughness: 0.65 }),
    cream: make({ color: '#ecd9b2' }),
    panel: make({ map: minaretFace('#ead6ac', '#5a4326') }, 0.65),
    band: make({ map: frieze('#2c4fa8', '#f4f1e8', '#9cc4ea'), roughness: 0.45 }, 0.6),
    redBand: make({ map: frieze('#8d4a3a', '#f4ead8', '#d9a441'), roughness: 0.5 }, 0.6),
    blueDome: make({ map: domeTiles('#2b45b4', '#6f8df0', '#152a80'), roughness: 0.28 }, 0.6, 0.1),
    greenDome: make({ map: domeTiles('#2e8a55', '#7fcf9a', '#14552f'), roughness: 0.28 }, 0.6, 0.06),
    copper: make({ color: '#a4603a', roughness: 0.35, metalness: 0.25 }, 0.6),
    gold: make({ color: '#e0ac3c', roughness: 0.28, metalness: 0.35 }, 0.7, 0.25),
    lattice: make({ map: repeat(lattice('#f1ece1', ['#4b423b', '#3f3833']), 1 / 1.6, 1 / 1.6), side: THREE.DoubleSide }, 0.45),
    glass: make({ map: repeat(lattice('#8a6b45', GLASS), 1 / 1.6, 1 / 1.6), roughness: 0.25, side: THREE.DoubleSide }, 0, 1.15),
    interior: make({ color: '#8d6a4c' }, 0, 0.85),
    wood: make({ color: '#7a4422', roughness: 0.6 }, 0.35),
    paving: make({ map: repeat(paving(), 1 / 24, 1 / 24), roughness: 0.42 }, 0.16),
    roof: make({ color: '#dccdb6' }, 0.3),
    canvas: make({ color: '#fbf8f1', side: THREE.DoubleSide }, 0.3),
    robe: make({ color: '#ffffff' }, 0.22),
  }
}

export type MosqueMaterials = ReturnType<typeof createMosqueMaterials>
