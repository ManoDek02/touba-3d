import { addProtocol, LngLatBounds, Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Protocol } from 'pmtiles'
import { useEffect, useRef } from 'react'
import { AREA, isInArea } from '../data/area'
import { MOSQUE_ORIGIN } from '../data/mosque'
import { PLACES } from '../data/places'
import { CATEGORIES, filterPlaces, type Place } from '../domain/place'
import { useAppStore, type Theme } from '../state/store'
import { MosqueLayer } from './mosque/MosqueLayer'
import { buildStyle, ROUTE_SOURCE } from './style'

// Le worker est livré comme fichier à part : MapLibre doit connaître son adresse.
setWorkerUrl(workerUrl)
addProtocol('pmtiles', new Protocol().tile)

const BASE_URL = new URL(import.meta.env.BASE_URL, window.location.origin).href
const HOME = { zoom: 17, pitch: 66, bearing: -58 }
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Zone de la carte laissée libre par le panneau. */
function viewPadding() {
  return window.innerWidth < 720
    ? { top: 60, bottom: window.innerHeight * 0.45, left: 0, right: 0 }
    : { top: 60, bottom: 0, left: 380, right: 0 }
}

function applyTheme(map: MapLibreMap, theme: Theme) {
  map.once('style.load', () => {
    map.addLayer(new MosqueLayer(theme))
    drawRoute(map)
  })
  map.setStyle(buildStyle(theme, BASE_URL), { diff: false })
}

function currentPath() {
  const { routeState } = useAppStore.getState()
  return routeState.status === 'ready' ? routeState.route.path : []
}

function drawRoute(map: MapLibreMap) {
  const coordinates = currentPath().map(([lng, lat]) => [lng, lat])
  // La source n'existe pas tant que le style charge : applyTheme rappellera alors.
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
  const { color, icon } = CATEGORIES[place.category]
  const button = document.createElement('button')
  button.type = 'button'
  button.className = place.onLandmark ? 'marker is-landmark' : 'marker'
  button.style.setProperty('--marker-color', color)
  button.title = place.name
  const pin = document.createElement('span')
  pin.className = 'marker-pin'
  pin.textContent = icon
  button.append(pin)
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

export function MapView() {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markers = useRef(new Map<string, Marker>())
  const userMarker = useRef<Marker | null>(null)
  const { selectedId, category, query, theme, select, position, routeState, origin, destinationId } =
    useAppStore()
  const located = position !== null && isInArea(position.lngLat)
  const routeReady = routeState.status === 'ready'

  useEffect(() => {
    const map = new MapLibreMap({
      container: container.current!,
      center: [MOSQUE_ORIGIN[0], MOSQUE_ORIGIN[1]],
      ...HOME,
      minZoom: 12,
      maxPitch: 78,
      maxBounds: [[AREA.west, AREA.south], [AREA.east, AREA.north]],
      canvasContextAttributes: { antialias: true },
      attributionControl: { compact: true },
    })
    map.setPadding(viewPadding())
    map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right')
    // Pendant un trajet, toucher la carte pour l'explorer ne doit pas le fermer.
    map.on('click', () => {
      const state = useAppStore.getState()
      if (!state.destinationId) state.select(null)
    })
    mapRef.current = map

    const current = markers.current
    for (const place of PLACES) current.set(place.id, createMarker(place, select).addTo(map))

    return () => {
      current.clear()
      userMarker.current = null
      mapRef.current = null
      map.remove()
    }
  }, [select])

  useEffect(() => {
    if (mapRef.current) applyTheme(mapRef.current, theme)
  }, [theme])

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
