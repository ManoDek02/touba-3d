import * as THREE from 'three'
import type { Lighting } from './lighting'
import { NOISE_GLSL, OVER_BLENDING } from './shaderPatches'

/** Ciel plein écran, calculé par direction de regard et dessiné avant tout le reste. */
export function createSky(light: Lighting) {
  const inverse = { value: new THREE.Matrix4() }
  /** Hauteur de l'œil, puis début et fin de la brume, en mètres. */
  const haze = { value: new THREE.Vector3(1, 1, 2) }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const material = new THREE.ShaderMaterial({
    ...OVER_BLENDING,
    depthTest: false,
    uniforms: {
      uInverse: inverse,
      uHaze: haze,
      uSun: { value: light.sun },
      uZenith: { value: light.zenith },
      uHorizon: { value: light.horizon },
      uGlow: { value: light.glow },
      uStars: light.stars,
    },
    vertexShader: /* glsl */ `
      varying vec2 vNdc;
      void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vNdc;
      uniform mat4 uInverse;
      uniform vec3 uHaze, uSun, uZenith, uHorizon, uGlow;
      uniform float uStars;
      ${NOISE_GLSL}
      void main() {
        // La caméra est à l'origine de ce repère : le point projeté donne la direction.
        vec4 far = uInverse * vec4(vNdc, 0.9, 1.0);
        vec3 dir = normalize(far.xyz / far.w);
        float up = dir.y;
        // Sous l'horizon, la même brume que le sol, qui s'arrête un peu avant le ciel.
        float cover = up > 0.0 ? 1.0 : smoothstep(uHaze.y, uHaze.z, uHaze.x / max(-up, 1e-5));
        if (cover <= 0.0) discard;
        vec3 color = mix(uHorizon, uZenith, pow(clamp(up, 0.0, 1.0), 0.55));
        float toSun = max(dot(dir, uSun), 0.0);
        color += uGlow * (0.45 * pow(toSun, 10.0) + 0.55 * pow(toSun, 90.0));
        color = mix(color, uGlow * 1.25, smoothstep(0.9993, 0.9997, toSun));
        vec2 plane = dir.xz / max(up + 0.12, 0.05);
        float cloud = smoothstep(0.5, 0.85, fbm(plane * vec2(0.9, 2.2))) * smoothstep(0.01, 0.2, up);
        color = mix(color, mix(uHorizon, uGlow, 0.5), cloud * 0.5 * (1.0 - 0.75 * uStars));
        vec2 cell = plane * 70.0;
        vec2 id = floor(cell);
        float star = step(0.975, hash21(id)) * smoothstep(0.35, 0.0, length(fract(cell) - 0.5));
        color += star * hash21(id + 7.0) * uStars * smoothstep(0.03, 0.25, up);
        gl_FragColor = vec4(color, cover);
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = -10
  return { mesh, inverse, haze }
}
