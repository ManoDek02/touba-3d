import * as THREE from 'three'
import type { Lighting } from './lighting'
import { NOISE_GLSL, OVER_BLENDING, patch } from './shaderPatches'

/**
 * Voile posé sur la carte : il y ajoute les ombres, le grain du sable et la
 * brume au loin, sans cacher les rues dessinées par MapLibre.
 */
export function createGround(light: Lighting) {
  const material = new THREE.ShadowMaterial({ ...OVER_BLENDING, fog: true })
  material.color = light.shadow
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uShadowOpacity = light.shadowOpacity
    shader.vertexShader = patch(shader.vertexShader, '#include <common>', '#include <common>\nvarying vec2 vGround;\nvarying vec3 vToEye;')
    shader.vertexShader = patch(shader.vertexShader, '#include <fog_vertex>', '#include <fog_vertex>\nvGround = worldPosition.xz;\nvToEye = mvPosition.xyz;')
    // worldPosition n'est calculé que si les ombres sont actives.
    shader.vertexShader = patch(shader.vertexShader, '#include <worldpos_vertex>', 'vec4 worldPosition = modelMatrix * vec4( transformed, 1.0 );')
    shader.fragmentShader = patch(
      shader.fragmentShader,
      '#include <common>',
      `#include <common>\nvarying vec2 vGround;\nvarying vec3 vToEye;\nuniform float uShadowOpacity;\n${NOISE_GLSL}`,
    )
    shader.fragmentShader = patch(
      shader.fragmentShader,
      'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );',
      `// Mesurée en chaque point : entre les sommets du plan, distants de 10 km, vFogDepth serait faux.
       float eyeDistance = length(vToEye);
       float near = 1.0 - smoothstep(250.0, 1400.0, eyeDistance);
       float grain = fbm(vGround * 0.035) * 0.65 + (near > 0.0 ? (vnoise(vGround * 0.9) * 0.6 + vnoise(vGround * 2.3) * 0.4 - 0.4) * 0.45 * near : 0.0);
       float shade = uShadowOpacity * (1.0 - getShadowMask());
       float dirt = 0.16 * smoothstep(0.25, 0.8, grain);
       gl_FragColor = vec4(mix(vec3(0.36, 0.2, 0.09) * (0.25 + 0.75 * fogColor), color, shade / max(shade + dirt, 1e-4)), shade + dirt * (1.0 - shade));`,
    )
    shader.fragmentShader = patch(shader.fragmentShader, '#include <colorspace_fragment>', '')
    shader.fragmentShader = patch(
      shader.fragmentShader,
      '#include <fog_fragment>',
      `float haze = smoothstep(fogNear, fogFar, eyeDistance);
       float total = haze + (1.0 - haze) * gl_FragColor.a;
       gl_FragColor = vec4(mix(gl_FragColor.rgb, fogColor, haze / max(total, 1e-4)), total);
       #include <colorspace_fragment>`,
    )
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(80_000, 80_000, 8, 8).rotateX(-Math.PI / 2), material)
  mesh.receiveShadow = true
  // Après les bâtiments : le sol qu'ils cachent n'est pas calculé.
  mesh.renderOrder = 5
  mesh.frustumCulled = false
  return mesh
}
