import { LngLat as MapLngLat, type Map as MapLibreMap } from 'maplibre-gl'
import { MOSQUE_ANGLE, MOSQUE_ORIGIN } from '../../data/mosque'
import { fromLocal, type LocalPoint } from '../../domain/geo'
import { HOME, reducedMotion, viewPadding } from '../camera'
import type { SceneLayer } from '../scene/SceneLayer'
import { groundAt, START, START_TARGET, walk } from './area'
import { walkInput } from './input'
import { clampElevation, turn } from './look'
import { isFootfall, walkSound } from './sound'

const EYE_M = 1.7
const SPEED_M_S = 3.2
/** Champ de vision proche de l'œil. Celui de la carte, plus étroit, rappelle une longue-vue. */
const FIELD_OF_VIEW = 58
const LANDING_MS = 3200
/** Point visé devant l'œil : MapLibre définit sa caméra par lui. */
const AIM_M = 15
const LOOK_DEG_PER_PX = 0.16

/** Touches d'après leur place : ZQSD sur un clavier français, WASD ailleurs. */
const KEYS: Record<string, readonly [right: number, forward: number]> = {
  ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
}

interface Eye {
  spot: LocalPoint
  altitude: number
  bearing: number
  elevation: number
  fov: number
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const toRad = (deg: number) => (deg * Math.PI) / 180

/** Le cap géographique d'un point vu d'un autre, dans le repère de la mosquée. */
const bearingTo = ([x, y]: LocalPoint, [tx, ty]: LocalPoint) =>
  90 - ((Math.atan2(ty - y, tx - x) + MOSQUE_ANGLE) * 180) / Math.PI

/** Promène la caméra à hauteur d'homme sur le parvis. */
export class Walker {
  private readonly map: MapLibreMap
  private readonly scene: () => SceneLayer | null
  private readonly mapFov: number
  private readonly landing: Eye
  private readonly start = performance.now()
  private readonly pressed = new Set<string>()
  private readonly events = new AbortController()
  private spot = START
  private bearing = bearingTo(START, START_TARGET)
  private elevation = 12
  private ground = groundAt(START)
  /** Distance parcourue, qui rythme les pas. */
  private walked = 0
  private last = performance.now()
  private frame = 0
  private drawn = ''
  /** Aplats et noms de la carte : au ras du sol, on ne les voit pas, mais ils prennent la moitié du temps d'une image. */
  private readonly hidden: string[]

  constructor(map: MapLibreMap, scene: () => SceneLayer | null) {
    this.map = map
    this.scene = scene
    this.mapFov = map.getVerticalFieldOfView()
    map.stop()
    const [x, y, altitude] = scene()?.eye(MOSQUE_ANGLE) ?? [START[0], START[1], 60]
    // De l'autre bout de la ville, le vol serait vertigineux : on part de plus près.
    const far = Math.min(1, 700 / Math.hypot(x, y))
    this.landing = {
      spot: [x * far, y * far],
      altitude: altitude * far,
      bearing: map.getBearing(),
      elevation: map.getPitch() - 90,
      fov: this.mapFov,
    }
    this.setMapControls(false)
    this.hidden = map.getStyle().layers
      .filter(({ type, layout }) => (type === 'fill' || type === 'symbol') && layout?.visibility !== 'none')
      .map(({ id }) => id)
    for (const id of this.hidden) map.setLayoutProperty(id, 'visibility', 'none')
    map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 })
    map.setCenterClampedToGround(false)
    map.setMaxPitch(180)
    map.setMaxZoom(24)
    walkInput.reset()
    this.listen()
    this.frame = requestAnimationFrame(this.tick)
  }

  private setMapControls(enabled: boolean) {
    const { map } = this
    for (const control of [
      map.scrollZoom, map.boxZoom, map.dragRotate, map.dragPan, map.keyboard, map.doubleClickZoom, map.touchZoomRotate, map.touchPitch,
    ]) {
      if (enabled) control.enable()
      else control.disable()
    }
  }

  private listen() {
    const { signal } = this.events
    const canvas = this.map.getCanvasContainer()
    let finger: number | null = null
    canvas.addEventListener('pointerdown', (event) => {
      if (finger !== null) return
      finger = event.pointerId
      canvas.setPointerCapture(finger)
    }, { signal })
    canvas.addEventListener('pointermove', (event) => {
      if (event.pointerId !== finger) return
      walkInput.look(-event.movementX * LOOK_DEG_PER_PX, event.movementY * LOOK_DEG_PER_PX)
    }, { signal })
    for (const type of ['pointerup', 'pointercancel'] as const) {
      canvas.addEventListener(type, (event) => {
        if (event.pointerId === finger) finger = null
      }, { signal })
    }
    window.addEventListener('keydown', (event) => {
      if (!(event.code in KEYS) || event.ctrlKey || event.metaKey || event.altKey) return
      event.preventDefault()
      this.pressed.add(event.code)
    }, { signal })
    window.addEventListener('keyup', (event) => this.pressed.delete(event.code), { signal })
    // Une touche relâchée dans un autre onglet ne nous est jamais signalée.
    window.addEventListener('blur', () => this.pressed.clear(), { signal })
  }

  private readonly tick = (now: number) => {
    const seconds = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    const look = walkInput.takeLook()
    this.bearing += look.bearing
    this.elevation = clampElevation(this.elevation + look.elevation)

    let { right, forward } = walkInput.stick
    for (const code of this.pressed) {
      right += KEYS[code][0]
      forward += KEYS[code][1]
    }
    const effort = Math.hypot(right, forward)
    const [before, walked] = [this.spot, this.walked]
    if (effort > 0) {
      const step = (SPEED_M_S * seconds) / Math.max(1, effort)
      // Du cap géographique vers le repère de la mosquée.
      const angle = toRad(90 - this.bearing) - MOSQUE_ANGLE
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
      this.spot = walk(this.spot, [(forward * cos + right * sin) * step, (forward * sin - right * cos) * step], this.scene()?.seated)
    }
    this.walked += Math.hypot(this.spot[0] - before[0], this.spot[1] - before[1])
    const scene = this.scene()
    if (walkSound.isOn && scene) {
      walkSound.hear({ step: isFootfall(walked, this.walked), onPaving: groundAt(this.spot) > 0, ...scene.around(this.spot) })
    }
    // On monte ou descend la marche du dallage en douceur.
    this.ground = mix(groundAt(this.spot), this.ground, Math.exp(-seconds * 9))
    if (!reducedMotion()) scene?.animate(seconds, this.spot)
    this.show(this.eyeAt(now))
    this.frame = requestAnimationFrame(this.tick)
  }

  /** L'œil du promeneur, ou un point du vol qui y mène. */
  private eyeAt(now: number): Eye {
    const eye: Eye = { spot: this.spot, altitude: this.ground + EYE_M, bearing: this.bearing, elevation: this.elevation, fov: FIELD_OF_VIEW }
    const t = reducedMotion() ? 1 : Math.min(1, (now - this.start) / LANDING_MS)
    if (t === 1) return eye
    const ease = t * t * (3 - 2 * t)
    const from = this.landing
    return {
      spot: [mix(from.spot[0], eye.spot[0], ease), mix(from.spot[1], eye.spot[1], ease)],
      altitude: mix(from.altitude, eye.altitude, ease),
      bearing: from.bearing + turn(from.bearing, eye.bearing) * ease,
      elevation: mix(from.elevation, eye.elevation, ease),
      fov: mix(from.fov, eye.fov, ease),
    }
  }

  private show(eye: Eye) {
    const { map } = this
    const scene = this.scene()
    if (scene) scene.closeUp = true
    // Immobile, inutile de recalculer la caméra.
    const wanted = JSON.stringify(eye)
    if (wanted === this.drawn && !map.isMoving()) return
    this.drawn = wanted

    const flat = Math.cos(toRad(eye.elevation)) * AIM_M
    const angle = toRad(90 - eye.bearing) - MOSQUE_ANGLE
    const aim: LocalPoint = [eye.spot[0] + Math.cos(angle) * flat, eye.spot[1] + Math.sin(angle) * flat]
    const at = (point: LocalPoint) => {
      const [lng, lat] = fromLocal(point, MOSQUE_ORIGIN, MOSQUE_ANGLE)
      return new MapLngLat(lng, lat)
    }
    if (map.getVerticalFieldOfView() !== eye.fov) map.setVerticalFieldOfView(eye.fov)
    map.jumpTo(map.calculateCameraOptionsFromTo(at(eye.spot), eye.altitude, at(aim), eye.altitude + Math.sin(toRad(eye.elevation)) * AIM_M))
  }

  /** Rend la carte à son usage normal, au-dessus de l'endroit où l'on s'est arrêté. */
  stop() {
    cancelAnimationFrame(this.frame)
    this.events.abort()
    const { map } = this
    const scene = this.scene()
    if (scene) scene.closeUp = false
    const [lng, lat] = fromLocal(this.spot, MOSQUE_ORIGIN, MOSQUE_ANGLE)
    map.setVerticalFieldOfView(this.mapFov)
    map.jumpTo({ center: [lng, lat], elevation: 0, zoom: 19, pitch: 74, bearing: this.bearing })
    map.setMaxPitch(80)
    map.setMaxZoom(null)
    map.setCenterClampedToGround(true)
    this.setMapControls(true)
    for (const id of this.hidden) map.setLayoutProperty(id, 'visibility', 'visible')
    map.easeTo({ ...HOME, bearing: map.getBearing(), padding: viewPadding(), duration: reducedMotion() ? 0 : 1800 })
  }
}
