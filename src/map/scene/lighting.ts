import * as THREE from 'three'
import type { Mood } from '../../domain/mood'

interface LightingSpec {
  /** Direction du soleil (ou de la lune), en degrés : azimut depuis le nord, hauteur. */
  sun: readonly [azimuth: number, elevation: number]
  sunColor: string
  sunIntensity: number
  skyLight: string
  groundLight: string
  ambient: number
  zenith: string
  horizon: string
  /** Halo autour du soleil. */
  glow: string
  shadow: string
  shadowOpacity: number
  /** 0 : lumières de la ville éteintes, 1 : allumées. */
  lamps: number
  stars: number
}

const SPECS: Record<Mood, LightingSpec> = {
  dawn: {
    sun: [72, 14], sunColor: '#ffc79a', sunIntensity: 2.7,
    skyLight: '#b9c6ea', groundLight: '#c79f86', ambient: 1.45,
    zenith: '#6f93cf', horizon: '#f7d3bd', glow: '#ffd9a8',
    shadow: '#4a3f63', shadowOpacity: 0.42, lamps: 0.25, stars: 0.1,
  },
  day: {
    sun: [205, 50], sunColor: '#fff2d9', sunIntensity: 3.1,
    skyLight: '#cfe3ff', groundLight: '#cfae82', ambient: 1.5,
    zenith: '#2a78cc', horizon: '#dbe6ec', glow: '#fff6dc',
    shadow: '#3d3448', shadowOpacity: 0.46, lamps: 0, stars: 0,
  },
  dusk: {
    sun: [287, 11], sunColor: '#ff9a55', sunIntensity: 3.2,
    skyLight: '#a99bd6', groundLight: '#b57a5c', ambient: 1.35,
    zenith: '#4a4f97', horizon: '#f6a873', glow: '#ffcf87',
    shadow: '#3a2850', shadowOpacity: 0.5, lamps: 0.55, stars: 0.12,
  },
  night: {
    sun: [215, 42], sunColor: '#8fa6f0', sunIntensity: 0.5,
    skyLight: '#4458a0', groundLight: '#1c1a2c', ambient: 0.55,
    zenith: '#050818', horizon: '#26305a', glow: '#7f93d8',
    shadow: '#02040c', shadowOpacity: 0.45, lamps: 1, stars: 1,
  },
}

/** Vecteur unitaire vers le soleil, dans le repère de la scène (x est, y haut, z sud). */
export function sunDirection([azimuth, elevation]: readonly [number, number]): THREE.Vector3 {
  const a = THREE.MathUtils.degToRad(azimuth)
  const e = THREE.MathUtils.degToRad(elevation)
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e))
}

/** Valeurs de lumière courantes, partagées telles quelles avec les shaders de la scène. */
export class Lighting {
  readonly sun = new THREE.Vector3(0, 1, 0)
  readonly sunColor = new THREE.Color()
  readonly skyLight = new THREE.Color()
  readonly groundLight = new THREE.Color()
  readonly zenith = new THREE.Color()
  readonly horizon = new THREE.Color()
  readonly glow = new THREE.Color()
  readonly shadow = new THREE.Color()
  readonly lamps = { value: 0 }
  readonly stars = { value: 0 }
  readonly shadowOpacity = { value: 0 }
  sunIntensity = 0
  ambient = 0

  constructor(mood: Mood) {
    this.approach(mood, 1)
  }

  /** Se rapproche de l'ambiance voulue ; `amount` à 1 l'applique d'un coup. */
  approach(mood: Mood, amount: number) {
    const spec = SPECS[mood]
    const mix = (from: number, to: number) => from + (to - from) * amount
    this.sun.lerp(sunDirection(spec.sun), amount).normalize()
    for (const key of ['sunColor', 'skyLight', 'groundLight', 'zenith', 'horizon', 'glow', 'shadow'] as const) {
      this[key].lerp(new THREE.Color(spec[key]), amount)
    }
    this.sunIntensity = mix(this.sunIntensity, spec.sunIntensity)
    this.ambient = mix(this.ambient, spec.ambient)
    this.lamps.value = mix(this.lamps.value, spec.lamps)
    this.stars.value = mix(this.stars.value, spec.stars)
    this.shadowOpacity.value = mix(this.shadowOpacity.value, spec.shadowOpacity)
  }
}
