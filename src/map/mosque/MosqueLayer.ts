import {
  MercatorCoordinate,
  type CustomLayerInterface,
  type CustomRenderMethodInput,
  type Map as MapLibreMap,
} from 'maplibre-gl'
import * as THREE from 'three'
import { MOSQUE_ORIGIN } from '../../data/mosque'
import type { Theme } from '../../state/store'
import { buildMosque } from './buildMosque'

/** Dessine la mosquée Three.js dans la scène WebGL de MapLibre. */
export class MosqueLayer implements CustomLayerInterface {
  readonly id = 'mosque-3d'
  readonly type = 'custom'
  readonly renderingMode = '3d'

  private readonly theme: Theme
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.Camera()
  private readonly modelMatrix: THREE.Matrix4
  private renderer: THREE.WebGLRenderer | null = null

  constructor(theme: Theme) {
    this.theme = theme
    const origin = MercatorCoordinate.fromLngLat([MOSQUE_ORIGIN[0], MOSQUE_ORIGIN[1]], 0)
    const scale = origin.meterInMercatorCoordinateUnits()
    this.modelMatrix = new THREE.Matrix4()
      .makeTranslation(origin.x, origin.y, origin.z)
      .scale(new THREE.Vector3(scale, -scale, scale))
      .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
  }

  onAdd(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.renderer = new THREE.WebGLRenderer({
      canvas: map.getCanvas(),
      context: gl as WebGL2RenderingContext,
      antialias: true,
    })
    this.renderer.autoClear = false

    const night = this.theme === 'night'
    const sun = new THREE.DirectionalLight(night ? '#9db2ff' : '#fff1d6', night ? 0.9 : 2.6)
    sun.position.set(120, 160, 90)
    const ambient = new THREE.HemisphereLight(
      night ? '#5a6aa8' : '#dcebff',
      night ? '#2a2018' : '#c9a877',
      night ? 0.8 : 1.5,
    )
    this.scene.add(buildMosque(this.theme), sun, ambient)
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, { defaultProjectionData }: CustomRenderMethodInput) {
    if (!this.renderer) return
    this.camera.projectionMatrix
      .fromArray(Array.from(defaultProjectionData.mainMatrix))
      .multiply(this.modelMatrix)
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert()
    this.renderer.resetState()
    this.renderer.render(this.scene, this.camera)
    this.renderer.resetState()
  }

  onRemove() {
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      object.geometry.dispose()
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      materials.forEach((material: THREE.Material) => material.dispose())
    })
    this.scene.clear()
    this.renderer = null
  }
}
