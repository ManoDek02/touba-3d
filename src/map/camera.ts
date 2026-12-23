import type { Map as MapLibreMap } from 'maplibre-gl'
import { MOSQUE_ORIGIN } from '../data/mosque'
import { useAppStore } from '../state/store'

export const HOME = { center: [MOSQUE_ORIGIN[0], MOSQUE_ORIGIN[1]] as [number, number], zoom: 17.3, pitch: 73, bearing: -52 }
const ABOVE = { ...HOME, zoom: 14.6, pitch: 38, bearing: 25 }
const INTRO_KEY = 'touba3d.intro'
const INTRO_MS = 7000

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Zone de la carte laissée libre par le panneau ou par la visite guidée. */
export function viewPadding() {
  const { panelOpen, tourStep } = useAppStore.getState()
  const small = window.innerWidth < 720
  if (tourStep !== null) return { top: 40, bottom: small ? 220 : 170, left: 0, right: 0 }
  if (!panelOpen) return { top: 60, bottom: small ? 60 : 0, left: 0, right: 0 }
  return small
    ? { top: 60, bottom: window.innerHeight * 0.45, left: 0, right: 0 }
    : { top: 60, bottom: 0, left: 392, right: 0 }
}

function firstVisit(): boolean {
  try {
    if (sessionStorage.getItem(INTRO_KEY)) return false
    sessionStorage.setItem(INTRO_KEY, '1')
    return true
  } catch {
    return true
  }
}

/** Le survol d'ouverture n'a lieu qu'une fois par visite, et jamais si l'on évite les animations. */
export const wantsIntro = () => !reducedMotion() && firstVisit()
export const startView = (intro: boolean) => (intro ? ABOVE : HOME)

/** Survol d'ouverture. Le moindre geste du visiteur l'interrompt. */
export function flyIn(map: MapLibreMap) {
  map.easeTo({
    ...HOME,
    padding: viewPadding(),
    duration: INTRO_MS,
    easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  })
}

const SAMPLE_FRAMES = 60
/** Au-delà, la carte était simplement immobile ou l'onglet caché : ce n'est pas une image lente. */
const PAUSE_MS = 1000

/** Mesure la fluidité dès que la carte bouge ; `report` reçoit la durée médiane d'une image. */
export function measureFrames(map: Pick<MapLibreMap, 'on' | 'off'>, report: (median: number) => void) {
  const frames: number[] = []
  let last = performance.now()
  const stop = () => void map.off('render', onRender)
  const onRender = () => {
    const now = performance.now()
    if (now - last < PAUSE_MS) frames.push(now - last)
    last = now
    if (frames.length < SAMPLE_FRAMES) return
    stop()
    report(frames.sort((a, b) => a - b)[SAMPLE_FRAMES / 2])
  }
  map.on('render', onRender)
  return stop
}
