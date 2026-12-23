import { layers, namedFlavor, type Flavor } from '@protomaps/basemaps'
import type { LineLayerSpecification, StyleSpecification } from 'maplibre-gl'
import { MOSQUE_TILE_ID } from '../data/mosque'
import type { Theme } from '../state/store'

const SOURCE = 'touba'
export const ROUTE_SOURCE = 'route'

const PALETTES = {
  day: {
    flavor: { ...namedFlavor('light'), earth: '#efe3cf', background: '#efe3cf', buildings: '#dcc9aa' },
    building: ['#ead9bd', '#dcc39b'],
    route: { line: '#1660d8', casing: '#ffffff' },
    sky: { 'sky-color': '#7fb4de', 'horizon-color': '#f6e6cb', 'fog-color': '#f3e4ca' },
    light: { color: '#fff4e0', intensity: 0.35 },
  },
  night: {
    flavor: { ...namedFlavor('dark'), earth: '#141a2b', background: '#141a2b', buildings: '#232c45' },
    building: ['#2a3452', '#3a4468'],
    route: { line: '#5fb4ff', casing: '#08122b' },
    sky: { 'sky-color': '#070b18', 'horizon-color': '#28325a', 'fog-color': '#141a2b' },
    light: { color: '#8fa3e0', intensity: 0.25 },
  },
} satisfies Record<Theme, {
  flavor: Flavor
  building: [string, string]
  route: { line: string; casing: string }
  sky: Record<string, string>
  light: { color: string; intensity: number }
}>

export function buildStyle(theme: Theme, baseUrl: string): StyleSpecification {
  const palette = PALETTES[theme]
  const base = layers(SOURCE, palette.flavor, { lang: 'fr' })
    // Nos propres lieux remplacent les points d'intérêt génériques, qui
    // demanderaient en plus une planche d'icônes à télécharger.
    .filter((layer) => layer.id !== 'pois' && layer.id !== 'roads_shields')
  const firstLabel = base.findIndex((layer) => layer.type === 'symbol')
  const split = firstLabel === -1 ? base.length : firstLabel

  return {
    version: 8,
    glyphs: `${baseUrl}fonts/{fontstack}/{range}.pbf`,
    sources: {
      [ROUTE_SOURCE]: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      [SOURCE]: {
        type: 'vector',
        url: `pmtiles://${baseUrl}tiles/touba.pmtiles`,
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> · <a href="https://protomaps.com" target="_blank" rel="noreferrer">Protomaps</a>',
      },
    },
    sky: { ...palette.sky, 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.8 },
    light: { anchor: 'map', position: [1.3, 210, 40], ...palette.light },
    layers: [
      ...base.slice(0, split),
      {
        id: 'buildings-3d',
        type: 'fill-extrusion',
        source: SOURCE,
        'source-layer': 'buildings',
        // Sous le zoom 15, les tuiles fusionnent tous les bâtiments en un seul.
        minzoom: 15,
        filter: ['!=', ['id'], MOSQUE_TILE_ID],
        paint: {
          'fill-extrusion-color': [
            'interpolate', ['linear'], ['%', ['id'], 7],
            0, palette.building[0],
            6, palette.building[1],
          ],
          // OSM ne donne aucune hauteur ici : on varie légèrement autour d'un étage.
          'fill-extrusion-height': [
            'interpolate', ['linear'], ['zoom'],
            15, 0,
            15.6, ['coalesce', ['get', 'height'], ['+', 3.2, ['*', 0.7, ['%', ['id'], 5]]]],
          ],
          'fill-extrusion-opacity': 0.95,
        },
      },
      // Après les bâtiments, pour que le tracé ne disparaisse jamais derrière eux.
      ...(['casing', 'line'] as const).map((part): LineLayerSpecification => ({
        id: `route-${part}`,
        type: 'line',
        source: ROUTE_SOURCE,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': palette.route[part], 'line-width': part === 'casing' ? 10 : 6 },
      })),
      ...base.slice(split),
    ],
  }
}
