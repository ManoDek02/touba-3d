import * as THREE from 'three'

/** Remplace un fragment de shader, et échoue bruyamment si three.js l'a renommé. */
export function patch(source: string, search: string, replacement: string): string {
  if (!source.includes(search)) throw new Error(`Shader three.js inattendu : « ${search} » introuvable`)
  return source.replaceAll(search, replacement)
}

/**
 * Adapte three.js à la caméra de MapLibre. À importer avant de créer le moindre matériau.
 * - La brume dépend de la distance réelle : notre caméra n'a pas d'axe de visée propre.
 * - Les ombres s'estompent au bord de la zone calculée au lieu de s'arrêter net.
 */
const chunks = THREE.ShaderChunk as Record<string, string>
if (!chunks.fog_vertex.includes('length( mvPosition.xyz )')) {
  chunks.fog_vertex = patch(chunks.fog_vertex, '- mvPosition.z', 'length( mvPosition.xyz )')
  chunks.shadowmap_pars_fragment = patch(
    chunks.shadowmap_pars_fragment,
    'return mix( 1.0, shadow, shadowIntensity );',
    `vec2 shadowEdge = abs( shadowCoord.xy - 0.5 );
     return mix( 1.0, shadow, shadowIntensity * ( 1.0 - smoothstep( 0.4, 0.5, max( shadowEdge.x, shadowEdge.y ) ) ) );`,
  )
}

export const NOISE_GLSL = /* glsl */ `
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
`

/** Mélange classique, mais pour un objet dessiné avant le reste (voir `renderOrder`). */
export const OVER_BLENDING = {
  transparent: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  depthWrite: false,
} as const
