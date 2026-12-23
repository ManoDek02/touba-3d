import './shaderPatches' // En premier : les matériaux dépendent de ces correctifs.
import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MapLibreMap } from 'maplibre-gl'
import * as THREE from 'three'
import { MOSQUE_ANGLE, MOSQUE_ORIGIN } from '../../data/mosque'
import type { LocalPoint } from '../../domain/geo'
import type { Mood } from '../../domain/mood'
import type { Quality } from '../../domain/quality'
import { createCityKit } from './city'
import { CityStream } from './CityStream'
import { loadCity, type City } from './cityLoader'
import { createGlows, type Glow } from './glow'
import { createGround } from './ground'
import { Life, STALL_LAMPS, STALL_POOLS } from './life/Life'
import { Lighting } from './lighting'
import { buildMosque } from './mosque/buildMosque'
import { createMosqueMaterials } from './mosque/materials'
import { createSky } from './sky'

const SHADOW_MAP_PX = 2048
const MOOD_FADE_MS = 1400
/** Rayon de ville construit autour du visiteur : multiple du recul de la caméra, minimum et maximum en mètres. */
const CITY_RADIUS = { high: [2.2, 3200, 5000], low: [1.2, 900, 1800] } as const
/** Zooms entre lesquels les bâtiments sortent de terre. */
const CITY_RISE = [13.6, 14.6] as const

/** Distances dessinées à hauteur d'homme : du mur que l'on frôle jusqu'à la brume. */
const CLOSE_UP_M = [0.3, 9000] as const

/** Change les distances proche et lointaine d'une matrice de projection, en mètres. */
function setDepthRange({ elements: e }: THREE.Matrix4, near: number, far: number) {
  const unitsPerMeter = Math.hypot(e[3], e[7], e[11])
  const slope = (far + near) / (far - near)
  for (const i of [3, 7, 11, 15]) e[i - 1] = e[i] * slope
  e[14] -= ((2 * far * near) / (far - near)) * unitsPerMeter
}

let created = 0

interface Options {
  mood: Mood
  quality: Quality
  /** La scène va se dessiner : celle qu'elle remplace peut disparaître. */
  onReady: () => void
  /** La ville détaillée est prête : la carte peut masquer ses blocs simples. */
  onCityReady: () => void
}

/**
 * Scène Three.js dessinée dans le contexte WebGL de MapLibre : ciel, sol, ville
 * et mosquée partagent ainsi la même lumière, les mêmes ombres et la même brume.
 * Repère : mètres depuis la mosquée, x vers l'est, y vers le haut, z vers le sud.
 */
export class SceneLayer implements CustomLayerInterface {
  readonly id = `scene-3d-${++created}`
  readonly type = 'custom'
  readonly renderingMode = '3d'

  private readonly options: Options
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera()
  private readonly origin = MercatorCoordinate.fromLngLat([MOSQUE_ORIGIN[0], MOSQUE_ORIGIN[1]], 0)
  private readonly unitsPerMeter = this.origin.meterInMercatorCoordinateUnits()
  private readonly modelMatrix = new THREE.Matrix4()
    .makeTranslation(this.origin.x, this.origin.y, this.origin.z)
    .scale(new THREE.Vector3(this.unitsPerMeter, -this.unitsPerMeter, this.unitsPerMeter))
    .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))

  private readonly light: Lighting
  private readonly sun = new THREE.DirectionalLight()
  private readonly ambient = new THREE.HemisphereLight()
  private readonly fog = new THREE.Fog('#ffffff', 1, 2)
  private readonly sky: ReturnType<typeof createSky>
  private readonly city = new THREE.Group()
  private stream: CityStream | null = null
  private life: Life | null = null
  private readonly glowRanges: { value: number }[] = []
  private readonly shadowArea = { x: NaN, z: NaN, half: 0 }

  /** Vrai à hauteur d'homme : MapLibre arrêterait alors le décor à 150 m. */
  private near = false
  get closeUp() {
    return this.near
  }
  set closeUp(near: boolean) {
    this.near = near
    if (this.life) this.life.closeUp = near
  }

  private map: MapLibreMap | null = null
  private renderer: THREE.WebGLRenderer | null = null
  private mood: Mood
  private moodStart = -Infinity
  private lastFrame = 0
  private removed = false
  private compiled = false
  private cityBuilt = false
  /** Tenue dès que la mosquée peut s'afficher sans figer l'écran. */
  readonly ready: Promise<void>
  private markReady = () => {}
  /** Tenue quand toute la ville est construite : on peut alors juger la fluidité. */
  readonly complete: Promise<void>
  private markComplete = () => {}

  constructor(options: Options) {
    this.options = options
    this.mood = options.mood
    this.light = new Lighting(options.mood)
    this.sky = createSky(this.light)
    this.scene.fog = this.fog
    this.ready = new Promise((resolve) => (this.markReady = resolve))
    this.complete = new Promise((resolve) => (this.markComplete = resolve))
  }

  /** Position de l'œil en mètres : plan de la mosquée, tourné de `angle`, puis altitude. */
  eye(angle: number): [x: number, y: number, altitude: number] {
    const { x, y, z } = this.camera.position
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    return [x * cos - z * sin, -x * sin - z * cos, y]
  }

  /** Places des pèlerins assis, dans le plan de la mosquée. */
  get seated() {
    return this.life?.seated ?? []
  }

  /** Ce qui fait du bruit autour du visiteur, de 0 à 1. */
  around(visitor: LocalPoint) {
    return this.life?.around(visitor) ?? { crowd: 0, traffic: 0 }
  }

  /** Fait vivre les abords pendant la promenade. */
  animate(seconds: number, visitor: LocalPoint) {
    this.life?.update(seconds, visitor)
    this.map?.triggerRepaint()
  }

  private get detailed() {
    return this.options.quality === 'high'
  }

  onAdd(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map
    this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl as WebGL2RenderingContext })
    this.renderer.autoClear = false
    this.renderer.shadowMap.enabled = this.detailed
    this.renderer.shadowMap.autoUpdate = false

    this.sun.castShadow = this.detailed
    this.sun.shadow.mapSize.set(SHADOW_MAP_PX, SHADOW_MAP_PX)
    this.sun.shadow.radius = 1.6

    const materials = createMosqueMaterials(this.light)
    const { mosque, glows, pools } = buildMosque(materials)
    this.life = new Life(materials, this.options.quality)
    this.life.street.add(this.glow(STALL_LAMPS, '#ffd08a', false), this.glow(STALL_POOLS, '#ffb163', true))
    mosque.add(this.life.group, this.glow(glows, '#ffc27a', false), this.glow(pools, '#ffb163', true))
    mosque.rotation.y = MOSQUE_ANGLE
    this.scene.add(this.sky.mesh, createGround(this.light), mosque, this.city, this.sun, this.sun.target, this.ambient)
    this.city.visible = false
    void this.prepare()
  }

  /**
   * La carte graphique met plusieurs secondes à préparer nos effets. On le fait
   * en arrière-plan et on ne dessine rien avant : la page reste ainsi fluide.
   */
  private async prepare() {
    const kit = createCityKit(this.light)
    this.city.add(kit.sample)
    const loading = this.startCity(kit.build)
    await this.renderer!.compileAsync(this.scene, this.camera)
    this.city.remove(kit.sample)
    if (this.removed) return
    this.compiled = true
    performance.mark('mosquee-prete')
    this.options.onReady()
    this.markReady()
    this.revealCity()
    this.map?.triggerRepaint()
    await loading
  }

  setMood(mood: Mood, animate: boolean) {
    this.mood = mood
    this.moodStart = animate ? performance.now() : -Infinity
    if (!animate) this.light.approach(mood, 1)
    this.shadowArea.half = 0
    this.map?.triggerRepaint()
  }

  private glow(points: readonly Glow[], color: string, flat: boolean) {
    const { mesh, far } = createGlows(points, this.light, color, flat)
    this.glowRanges.push(far)
    return mesh
  }

  private async startCity(toGroup: ReturnType<typeof createCityKit>['build']) {
    let city: City
    try {
      city = await loadCity()
    } catch (error) {
      console.warn('Ville détaillée indisponible, la version simple reste affichée.', error)
      return
    }
    if (this.removed) return
    let shaded = false
    this.stream = new CityStream(city.chunks, async (chunk) => toGroup(await city.build(chunk)), (state) => {
      if (state === 'settled') {
        performance.mark('ville-complete')
        this.markComplete()
      }
      this.cityBuilt ||= state !== 'partial'
      this.revealCity()
      // Les ombres coûtent cher : on ne les refait qu'une fois tout en place.
      if (state !== 'partial' && (state === 'settled' || !shaded)) this.shadowArea.half = 0
      shaded ||= state !== 'partial'
      this.map?.triggerRepaint()
    })
    this.city.add(this.stream.group)
    if (this.detailed) {
      const lamps = city.chunks.flatMap((chunk) => chunk.lamps)
      this.scene.add(
        this.glow(lamps.map(([x, y]): Glow => [x, 0.25, -y, 17, 0.42]), '#ff9d45', true),
        this.glow(lamps.map(([x, y]): Glow => [x, 7, -y, 3, 0.85]), '#ffc889', false),
      )
    }
    this.map?.triggerRepaint()
  }

  /** Remplace les blocs simples de la carte, une fois maisons et effets prêts tous les deux. */
  private revealCity() {
    if (this.city.visible || !this.cityBuilt || !this.compiled || this.removed) return
    performance.mark('ville-visible')
    this.city.visible = true
    this.shadowArea.half = 0
    this.options.onCityReady()
  }

  private updateLight() {
    const now = performance.now()
    const elapsed = now - this.moodStart
    if (this.moodStart > 0) {
      // Rapprochement exponentiel, indépendant de la cadence d'affichage.
      const step = Math.min(100, now - this.lastFrame)
      const done = elapsed > MOOD_FADE_MS * 1.6
      this.light.approach(this.mood, done ? 1 : 1 - Math.exp((-step * 4) / MOOD_FADE_MS))
      if (done) this.moodStart = -Infinity
      this.shadowArea.half = 0
      this.map?.triggerRepaint()
    }
    this.lastFrame = now
    this.sun.color.copy(this.light.sunColor)
    this.sun.intensity = this.light.sunIntensity
    this.ambient.color.copy(this.light.skyLight)
    this.ambient.groundColor.copy(this.light.groundLight)
    this.ambient.intensity = this.light.ambient
    this.fog.color.copy(this.light.horizon)
  }

  /** Recalcule les ombres seulement si la vue ou le soleil a vraiment bougé. */
  private updateShadows(x: number, z: number, distance: number): boolean {
    const half = THREE.MathUtils.clamp(distance * 1.15, 130, 1600)
    const area = this.shadowArea
    const moved = Math.hypot(x - area.x, z - area.z)
    if (moved < area.half * 0.18 && Math.abs(half / area.half - 1) < 0.22) return false
    Object.assign(area, { x, z, half })

    const reach = half * 2 + 150
    this.sun.target.position.set(x, 0, z)
    this.sun.position.copy(this.light.sun).multiplyScalar(reach).add(this.sun.target.position)
    const { camera } = this.sun.shadow
    Object.assign(camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: reach * 2 })
    camera.updateProjectionMatrix()
    const texel = (half * 2) / SHADOW_MAP_PX
    this.sun.shadow.bias = (-0.6 * texel) / (reach * 2)
    this.sun.shadow.normalBias = texel * 1.3
    return true
  }

  render(gl: WebGLRenderingContext | WebGL2RenderingContext, { defaultProjectionData }: CustomRenderMethodInput) {
    const { map, renderer, camera } = this
    if (!map || !renderer) return
    this.updateLight()

    // MapLibre fournit une seule matrice. On en déduit la position de l'œil, dont
    // three.js a besoin pour les reflets, la brume et le tri des objets.
    const projection = new THREE.Matrix4().fromArray(Array.from(defaultProjectionData.mainMatrix)).multiply(this.modelMatrix)
    if (this.closeUp) setDepthRange(projection, ...CLOSE_UP_M)
    const eye = new THREE.Vector4(0, 0, 1, 0).applyMatrix4(projection.clone().invert())
    camera.position.set(eye.x / eye.w, eye.y / eye.w, eye.z / eye.w)
    camera.projectionMatrix.copy(projection).multiply(new THREE.Matrix4().makeTranslation(camera.position))
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    this.sky.inverse.value.copy(camera.projectionMatrixInverse)

    const center = MercatorCoordinate.fromLngLat(map.getCenter())
    const x = (center.x - this.origin.x) / this.unitsPerMeter
    const z = (center.y - this.origin.y) / this.unitsPerMeter
    const distance = camera.position.distanceTo(new THREE.Vector3(x, 0, z))
    this.fog.near = distance * 1.3 + 500
    this.fog.far = distance * 3.5 + 4500
    this.sky.haze.value.set(camera.position.y, this.fog.near, this.fog.far)
    for (const range of this.glowRanges) range.value = distance * 3 + 3500

    const [reach, min, max] = CITY_RADIUS[this.options.quality]
    // De très haut, les bâtiments sont à plat : inutile d'en construire davantage.
    if (map.getZoom() > CITY_RISE[0] - 0.4) this.stream?.moveTo([x, -z], THREE.MathUtils.clamp(distance * reach, min, max))
    if (!this.compiled) return

    const rise = THREE.MathUtils.smoothstep(map.getZoom(), ...CITY_RISE)
    this.city.scale.y = Math.max(rise, 0.001)

    renderer.resetState()
    renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    this.sky.mesh.onBeforeRender = () => {}
    if (this.detailed && this.updateShadows(x, z, distance)) {
      // MapLibre restreint la profondeur utilisable. Les ombres, calculées avant le
      // premier objet, ont besoin de toute la plage : on la rétablit juste après.
      const [near, far] = gl.getParameter(gl.DEPTH_RANGE) as Float32Array
      gl.depthRange(0, 1)
      this.sky.mesh.onBeforeRender = () => gl.depthRange(near, far)
      renderer.shadowMap.needsUpdate = true
    }
    renderer.render(this.scene, camera)
    renderer.resetState()
  }

  onRemove() {
    this.removed = true
    this.stream?.stop()
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      object.geometry.dispose()
      const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material]
      for (const material of materials) {
        if ('map' in material && material.map instanceof THREE.Texture) material.map.dispose()
        material.dispose()
      }
    })
    this.sun.dispose()
    this.scene.clear()
    this.renderer = null
    this.map = null
  }
}
