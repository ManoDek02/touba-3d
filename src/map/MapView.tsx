import { addProtocol, LngLatBounds, Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Protocol } from 'pmtiles'
import { useEffect, useRef } from 'react'
import { AREA, isInArea } from '../data/area'
import { PLACES } from '../data/places'
import type { Mood } from '../domain/mood'
import { CATEGORIES, filterPlaces, type Place } from '../domain/place'
import type { Quality } from '../domain/quality'
import { savedQuality } from '../state/quality'
import { useAppStore } from '../state/store'
import { CATEGORY_ICONS, createIconElement } from '../ui/icons'
import { flyIn, measureFrames, reducedMotion, startView, viewPadding, wantsIntro } from './camera'
import { SceneLayer } from './scene/SceneLayer'
import { buildStyle, FIRST_LAYER_ABOVE_SCENE, ROUTE_SOURCE, SIMPLE_BUILDINGS } from './style'

// Le worker est livré comme fichier à part : MapLibre doit connaître son adresse.
setWorkerUrl(workerUrl)
addProtocol('pmtiles', new Protocol().tile)

const BASE_URL = new URL(import.meta.env.BASE_URL, window.location.origin).href
/** Au-delà de cette durée médiane par image, on passe à l'affichage allégé. */
const SLOW_FRAME_MS = 48
const TOUR_STEP_MS = 11_000

/** (Ré)installe la scène 3D, par exemple quand le niveau de qualité change. */
function installScene(map: MapLibreMap, mood: Mood, quality: Quality): SceneLayer {
  if (map.getLayer('scene-3d')) map.removeLayer('scene-3d')
  map.setLayoutProperty(SIMPLE_BUILDINGS, 'visibility', 'visible')
  const scene = new SceneLayer({
    mood,
    quality,
    onCityReady: () => map.setLayoutProperty(SIMPLE_BUILDINGS, 'visibility', 'none'),
  })
  map.addLayer(scene, FIRST_LAYER_ABOVE_SCENE)
  // Pour mesurer ou inspecter la scène depuis la console, en développement seulement.
  if (import.meta.env.DEV) Object.assign(window, { touba: { map, scene } })
  return scene
}

/** Applique les couleurs d'une ambiance sans recharger la carte ni la scène. */
function paintMood(map: MapLibreMap, mood: Mood) {
  const style = buildStyle(mood, BASE_URL)
  for (const layer of style.layers) {
    for (const [name, value] of Object.entries(layer.paint ?? {})) {
      map.setPaintProperty(layer.id, name as Parameters<MapLibreMap['setPaintProperty']>[1], value)
    }
  }
  if (style.sky) map.setSky(style.sky)
  if (style.light) map.setLight(style.light)
}

function currentPath() {
  const { routeState } = useAppStore.getState()
  return routeState.status === 'ready' ? routeState.route.path : []
}

function drawRoute(map: MapLibreMap) {
  const coordinates = currentPath().map(([lng, lat]) => [lng, lat])
  // La source n'existe pas tant que le style charge : il sera dessiné à la fin du chargement.
  map.getSource<GeoJSONSource>(ROUTE_SOURCE)?.setData({
    type: 'FeatureCollection',
    features: coordinates.length < 2
      ? []
      : [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } }],
  })
}

function createUserMarker() {
  const element = document.createElement('div')
  element.className = 'me'
  const marker = new Marker({ element })
  element.setAttribute('role', 'img')
  element.setAttribute('aria-label', 'Votre position')
  return marker
}

function createMarker(place: Place, onSelect: (id: string) => void) {
  const { color } = CATEGORIES[place.category]
  const button = document.createElement('button')
  button.type = 'button'
  button.className = place.onLandmark ? 'marker is-landmark' : 'marker'
  button.style.setProperty('--marker-color', color)
  button.title = place.name
  const pin = document.createElement('span')
  pin.className = 'marker-pin'
  pin.append(createIconElement(CATEGORY_ICONS[place.category], 20))
  const label = document.createElement('span')
  label.className = 'marker-label'
  label.textContent = place.name
  button.append(label, pin)
  button.addEventListener('click', (event) => {
    event.stopPropagation()
    onSelect(place.id)
  })
  const marker = new Marker({ element: button, anchor: 'bottom' }).setLngLat([
    place.position[0],
    place.position[1],
  ])
  // MapLibre pose son propre aria-label sur l'élément : on le remplace après coup.
  button.setAttribute('aria-label', place.name)
  return marker
}

export function MapView({ onReady }: { onReady: () => void }) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markers = useRef(new Map<string, Marker>())
  const userMarker = useRef<Marker | null>(null)
  const sceneRef = useRef<SceneLayer | null>(null)
  const readyRef = useRef(onReady)
  const {
    selectedId, category, query, mood, quality, select, position, routeState, origin, destinationId,
    tourStep, tourPaused, goToTourStep, setTourPaused, setQuality,
  } = useAppStore()
  const located = position !== null && isInArea(position.lngLat)
  const routeReady = routeState.status === 'ready'

  useEffect(() => {
    const intro = wantsIntro()
    const map = new MapLibreMap({
      container: container.current!,
      style: buildStyle(useAppStore.getState().mood, BASE_URL),
      ...startView(intro),
      minZoom: 12,
      maxPitch: 80,
      maxBounds: [[AREA.west, AREA.south], [AREA.east, AREA.north]],
      canvasContextAttributes: { antialias: true },
      attributionControl: { compact: true },
      // Au-delà, l'œil ne gagne presque rien et la carte graphique peine.
      pixelRatio: Math.min(window.devicePixelRatio, 2),
    })
    map.setPadding(viewPadding())
    map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right')
    // Pendant un trajet, toucher la carte pour l'explorer ne doit pas le fermer.
    map.on('click', () => {
      const state = useAppStore.getState()
      if (!state.destinationId) state.select(null)
    })
    // Reprendre la main sur la carte suspend la visite guidée.
    const pause = () => {
      if (useAppStore.getState().tourStep !== null) setTourPaused(true)
    }
    for (const gesture of ['mousedown', 'touchstart', 'wheel'] as const) map.on(gesture, pause)
    mapRef.current = map

    let stopMeasure = () => {}
    map.once('load', () => {
      const state = useAppStore.getState()
      sceneRef.current = installScene(map, state.mood, state.quality)
      // Le visiteur a pu changer d'ambiance pendant le chargement.
      paintMood(map, state.mood)
      drawRoute(map)
      readyRef.current()
      if (!intro) return
      flyIn(map)
      stopMeasure = measureFrames(map, 5000, (median) => {
        if (median > SLOW_FRAME_MS && savedQuality() === null) setQuality('low')
      })
    })

    const current = markers.current
    for (const place of PLACES) current.set(place.id, createMarker(place, select).addTo(map))

    return () => {
      stopMeasure()
      sceneRef.current = null
      current.clear()
      userMarker.current = null
      mapRef.current = null
      map.remove()
    }
  }, [select, setTourPaused, setQuality])

  useEffect(() => {
    // Pendant le chargement, rien à faire : l'ambiance sera appliquée à la fin.
    if (!mapRef.current || !sceneRef.current) return
    paintMood(mapRef.current, mood)
    sceneRef.current.setMood(mood, !reducedMotion())
  }, [mood])

  useEffect(() => {
    if (!mapRef.current || !sceneRef.current) return
    sceneRef.current = installScene(mapRef.current, useAppStore.getState().mood, quality)
  }, [quality])

  useEffect(() => {
    const visible = new Set(filterPlaces(PLACES, query, category).map((place) => place.id))
    markers.current.forEach((marker, id) => {
      marker.getElement().hidden = !visible.has(id) && id !== selectedId
      marker.getElement().classList.toggle('is-selected', id === selectedId)
    })
  }, [query, category, selectedId])

  useEffect(() => {
    const map = mapRef.current
    const place = PLACES.find(({ id }) => id === selectedId)
    if (!map || !place) return
    map.flyTo({
      center: [place.position[0], place.position[1]],
      zoom: 17,
      pitch: 60,
      bearing: map.getBearing(),
      ...place.camera,
      padding: viewPadding(),
      duration: reducedMotion() ? 0 : 2600,
    })
  }, [selectedId])

  // Visite guidée : on tourne lentement autour du lieu, puis on passe au suivant.
  useEffect(() => {
    const map = mapRef.current
    if (!map || tourStep === null || tourPaused || reducedMotion()) return
    const orbit = () => {
      orbiting = true
      map.easeTo({ bearing: map.getBearing() + 50, duration: TOUR_STEP_MS, easing: (t) => t })
    }
    // Laisse d'abord finir le vol lancé par le choix du lieu.
    let orbiting = false
    const begin = setTimeout(orbit, 2700)
    const next = setTimeout(() => goToTourStep(tourStep + 1), 2700 + TOUR_STEP_MS)
    return () => {
      clearTimeout(begin)
      clearTimeout(next)
      // Une pause pendant le vol le laisse arriver jusqu'au lieu.
      if (orbiting) map.stop()
    }
  }, [tourStep, tourPaused, goToTourStep])

  useEffect(() => {
    if (mapRef.current) drawRoute(mapRef.current)
  }, [routeState])

  // Cadre le trajet à son ouverture, pas à chaque pas : la carte reste libre ensuite.
  useEffect(() => {
    const map = mapRef.current
    const path = currentPath()
    if (!map || !destinationId || !routeReady || path.length === 0) return
    const bounds = new LngLatBounds()
    for (const [lng, lat] of path) bounds.extend([lng, lat])
    map.setPadding(viewPadding())
    map.fitBounds(bounds, {
      padding: 50,
      pitch: 40,
      bearing: map.getBearing(),
      maxZoom: 17.5,
      duration: reducedMotion() ? 0 : 1800,
    })
  }, [destinationId, origin, routeReady])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (!position || !located) {
      userMarker.current?.remove()
      userMarker.current = null
      return
    }
    const [lng, lat] = position.lngLat
    if (userMarker.current) {
      userMarker.current.setLngLat([lng, lat])
      return
    }
    userMarker.current = createUserMarker().setLngLat([lng, lat]).addTo(map)
    if (!useAppStore.getState().destinationId) {
      map.flyTo({ center: [lng, lat], zoom: 17, padding: viewPadding(), duration: reducedMotion() ? 0 : 1800 })
    }
  }, [position, located])

  return <div ref={container} className="map" aria-label="Carte 3D de Touba" />
}
