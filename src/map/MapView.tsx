import { addProtocol, LngLatBounds, Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Protocol } from 'pmtiles'
import { useEffect, useRef } from 'react'
import { AREA, isInArea } from '../data/area'
import type { LngLat } from '../domain/geo'
import { PLACES } from '../data/places'
import type { Mood } from '../domain/mood'
import { DEFAULT_NAMES, NAME_MAX, type PointKind } from '../domain/personalPoint'
import { CATEGORIES, filterPlaces, type Place } from '../domain/place'
import type { Quality } from '../domain/quality'
import { savedQuality } from '../state/quality'
import { useAppStore } from '../state/store'
import { findTarget } from '../state/targets'
import { CATEGORY_ICONS, createIconElement, POINT_ICONS } from '../ui/icons'
import { flyIn, measureFrames, reducedMotion, startView, viewPadding, wantsIntro } from './camera'
import { SceneLayer } from './scene/SceneLayer'
import { buildStyle, FIRST_LAYER_ABOVE_SCENE, ROUTE_SOURCE, SIMPLE_BUILDINGS, TILES_PATH } from './style'
import { openTiles } from './tileFile'
import { Walker } from './walk/Walker'

// Le worker est livré comme fichier à part : MapLibre doit connaître son adresse.
setWorkerUrl(workerUrl)

const BASE_URL = new URL(import.meta.env.BASE_URL, window.location.origin).href
// Même adresse que dans buildStyle : c'est elle qui relie la carte à ce lecteur.
const tileProtocol = new Protocol()
tileProtocol.add(openTiles(`${BASE_URL}${TILES_PATH}`))
addProtocol('pmtiles', tileProtocol.tile)

/** Au-delà de cette durée médiane par image, on passe à l'affichage allégé. */
const SLOW_FRAME_MS = 48
const TOUR_STEP_MS = 11_000
/** Attente maximale de la mosquée avant de montrer la carte sans elle. */
const SCENE_PATIENCE_MS = 4000

/** Installe la scène 3D. Quand la qualité change, l'ancienne reste visible jusqu'à ce que la nouvelle soit prête. */
function installScene(map: MapLibreMap, mood: Mood, quality: Quality): SceneLayer {
  const previous = map.getLayersOrder().filter((id) => id.startsWith('scene-3d'))
  const scene = new SceneLayer({
    mood,
    quality,
    onReady: () => {
      for (const id of previous) if (map.getLayer(id)) map.removeLayer(id)
      map.setLayoutProperty(SIMPLE_BUILDINGS, 'visibility', 'visible')
    },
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

/** Marqueur d'un repère du visiteur, d'un repère en cours de placement ou d'un rendez-vous reçu. */
function createPointMarker(kind: PointKind, name: string, onSelect?: () => void) {
  const element = document.createElement(onSelect ? 'button' : 'div')
  element.className = 'marker is-personal'
  element.dataset.kind = kind
  const pin = document.createElement('span')
  pin.className = 'marker-pin'
  pin.append(createIconElement(POINT_ICONS[kind], 20))
  const label = document.createElement('span')
  label.className = 'marker-label'
  label.textContent = name
  element.append(label, pin)
  if (onSelect) {
    element.addEventListener('click', (event) => {
      event.stopPropagation()
      onSelect()
    })
  }
  return new Marker({ element, anchor: 'bottom' })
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
    points, draft, incoming, walking,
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
    map.on('click', ({ lngLat }) => {
      const state = useAppStore.getState()
      if (state.incoming || state.walking) return
      if (state.draft) {
        if (isInArea([lngLat.lng, lngLat.lat])) state.updateDraft({ position: [lngLat.lng, lngLat.lat] })
        return
      }
      if (!state.destinationId) state.select(null)
    })
    // Reprendre la main sur la carte suspend la visite guidée.
    const pause = () => {
      if (useAppStore.getState().tourStep !== null) setTourPaused(true)
    }
    for (const gesture of ['mousedown', 'touchstart', 'wheel'] as const) map.on(gesture, pause)
    mapRef.current = map

    let stopMeasure = () => {}
    let removed = false
    // La scène se prépare pendant que la carte se charge.
    map.once('style.load', () => {
      const { mood, quality } = useAppStore.getState()
      sceneRef.current = installScene(map, mood, quality)
    })
    map.once('load', async () => {
      const patience = new Promise((resolve) => setTimeout(resolve, SCENE_PATIENCE_MS))
      await Promise.race([sceneRef.current?.ready, patience])
      if (removed) return
      const state = useAppStore.getState()
      // Le visiteur a pu changer d'ambiance pendant le chargement.
      paintMood(map, state.mood)
      drawRoute(map)
      readyRef.current()
      performance.mark('carte-visible')
      void sceneRef.current?.complete.then(() => {
        if (removed) return
        stopMeasure = measureFrames(map, (median) => {
          if (median > SLOW_FRAME_MS && savedQuality() === null) setQuality('low')
        })
      })
      if (!intro) return
      // Un rendez-vous reçu ou un geste rapide du visiteur passe avant le survol.
      if (state.incoming || state.draft || state.selectedId) return
      flyIn(map)
    })

    // Pendant le placement d'un repère, toucher un lieu y pose le repère.
    const pick = (id: string) => {
      const state = useAppStore.getState()
      const place = PLACES.find((candidate) => candidate.id === id)
      if (state.incoming) return
      if (!state.draft) select(id)
      else if (place) state.updateDraft({ position: place.position, name: state.draft.name || place.name.slice(0, NAME_MAX) })
    }
    const current = markers.current
    for (const place of PLACES) current.set(place.id, createMarker(place, pick).addTo(map))

    return () => {
      removed = true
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
    const target = findTarget(selectedId, useAppStore.getState().points)
    if (!map || !target) return
    const place = PLACES.find(({ id }) => id === selectedId)
    map.flyTo({
      center: [target.position[0], target.position[1]],
      zoom: 17,
      pitch: 60,
      bearing: map.getBearing(),
      ...place?.camera,
      padding: viewPadding(),
      duration: reducedMotion() ? 0 : 2600,
    })
  }, [selectedId])

  // Repères du visiteur, repère en cours de placement ou rendez-vous reçu.
  const draftKind = draft?.kind
  const draftPosition = draft?.position
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const shown: Marker[] = []
    const show = (marker: Marker, [lng, lat]: LngLat) => shown.push(marker.setLngLat([lng, lat]).addTo(map))
    for (const kind of ['retour', 'rdv'] as const) {
      const point = points[kind]
      if (!point || draftKind === kind || (kind === 'rdv' && incoming)) continue
      show(createPointMarker(kind, point.name, () => select(kind)), point.position)
    }
    if (draftKind && draftPosition) show(createPointMarker(draftKind, DEFAULT_NAMES[draftKind]), draftPosition)
    if (incoming && incoming !== 'invalid') show(createPointMarker('rdv', incoming.name), incoming.position)
    return () => shown.forEach((marker) => marker.remove())
  }, [points, draftKind, draftPosition, incoming, select])

  // Vue de dessus pour viser juste : de biais, un toit cacherait le sol derrière lui.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !draftKind) return
    const start = useAppStore.getState().draft?.position
    map.easeTo({
      ...(start && { center: [start[0], start[1]] }),
      zoom: Math.max(map.getZoom(), 17),
      pitch: 0,
      padding: viewPadding(),
      duration: reducedMotion() ? 0 : 1200,
    })
  }, [draftKind])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !incoming || incoming === 'invalid') return
    const [lng, lat] = incoming.position
    map.flyTo({ center: [lng, lat], zoom: 17.5, pitch: 50, padding: viewPadding(), duration: reducedMotion() ? 0 : 2000 })
  }, [incoming])

  // Un choix fait hors de la carte (GPS, lieu connu) peut tomber hors de l'écran.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !draftPosition) return
    const center: [number, number] = [draftPosition[0], draftPosition[1]]
    if (!map.getBounds().contains(center)) map.easeTo({ center, duration: reducedMotion() ? 0 : 1200 })
  }, [draftPosition])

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
    const map = mapRef.current
    if (!map || !walking) return
    const pins = [...markers.current.values()]
    for (const pin of pins) pin.remove()
    const walker = new Walker(map, () => sceneRef.current)
    return () => {
      walker.stop()
      for (const pin of pins) pin.addTo(map)
    }
  }, [walking])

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
