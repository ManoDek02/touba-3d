import * as THREE from 'three'
import type { Lighting } from './lighting'

/** Point lumineux : position (x, y haut, z), rayon en mètres et intensité. */
export type Glow = readonly [x: number, y: number, z: number, radius: number, strength: number]

/**
 * Halos additifs. `flat` : flaque de lumière au sol ; sinon, halo face à la caméra.
 * Bien moins coûteux que de vraies lumières, donc utilisable pour des milliers de lampadaires.
 */
export function createGlows(glows: readonly Glow[], light: Lighting, color: string, flat: boolean) {
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('aSpot', new THREE.InstancedBufferAttribute(new Float32Array(glows.flatMap(([x, y, z, r]) => [x, y, z, r])), 4))
  geometry.setAttribute('aStrength', new THREE.InstancedBufferAttribute(new Float32Array(glows.map((g) => g[4])), 1))
  geometry.instanceCount = glows.length
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uLamps: light.lamps,
      uFar: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSpot; attribute float aStrength;
      varying vec2 vUv; varying float vPower;
      uniform float uFar;
      void main() {
        vUv = position.xy;
        vec4 view = viewMatrix * modelMatrix * vec4(aSpot.xyz, 1.0);
        float away = length(view.xyz);
        vPower = aStrength * (1.0 - smoothstep(uFar * 0.35, uFar, away));
        ${flat
          ? 'view = viewMatrix * modelMatrix * vec4(aSpot.xyz + vec3(position.x, 0.0, position.y) * aSpot.w, 1.0);'
          : `vec3 toEye = normalize(-view.xyz);
             vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toEye));
             view.xyz += (right * position.x + cross(toEye, right) * position.y) * aSpot.w + toEye * aSpot.w * 0.5;`}
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying float vPower;
      uniform vec3 uColor; uniform float uLamps;
      void main() {
        float d = max(0.0, 1.0 - length(vUv));
        gl_FragColor = vec4(uColor, d * d * vPower * uLamps);
        ${flat ? '' : 'gl_FragColor.a += pow(d, 10.0) * vPower * uLamps;'}
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  return { mesh, far: material.uniforms.uFar as { value: number } }
}
