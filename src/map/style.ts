import { layers, namedFlavor, type Flavor } from '@protomaps/basemaps'
import type { LayerSpecification, LineLayerSpecification, StyleSpecification } from 'maplibre-gl'
import { LANDMARK_TILE_IDS } from '../data/mosque'
import type { Mood } from '../domain/mood'

const SOURCE = 'touba'
export const ROUTE_SOURCE = 'route'
export const TILES_PATH = 'tiles/touba.pmtiles'

interface Palette {
  flavor: Flavor
  building: [string, string]
  route: { line: string; casing: string }
  sky: { sky: string; horizon: string }
  light: { color: string; intensity: number }
}

/** Rues et sols accordés à la lumière de la scène 3D. */
const streets = (sand: string, main: string, minor: string, edge: string, buildings: string, green: string) => ({
  earth: sand, background: sand, buildings,
  highway: main, major: main, link: main, minor_a: minor, minor_b: minor, other: minor, minor_service: minor, pedestrian: minor,
  highway_casing_early: edge, highway_casing_late: edge, major_casing_early: edge, major_casing_late: edge,
  link_casing: edge, minor_casing: edge, minor_service_casing: edge,
  park_a: green, park_b: green, wood_a: green, wood_b: green, scrub_a: sand, scrub_b: sand, sand, beach: sand,
  hospital: sand, school: sand, industrial: sand,
})

const PALETTES: Record<Mood, Palette> = {
  dawn: {
    flavor: { ...namedFlavor('light'), ...streets('#e2c3a6', '#a79a9c', '#efdac6', '#c6a48c', '#c9a98f', '#b9b68c') },
    building: ['#efe2d6', '#d9c6b8'],
    route: { line: '#1660d8', casing: '#ffffff' },
    sky: { sky: '#6f93cf', horizon: '#f7d3bd' },
    light: { color: '#ffe0c8', intensity: 0.35 },
  },
  day: {
    flavor: { ...namedFlavor('light'), ...streets('#e6cda3', '#9d9a96', '#f4e6ca', '#cdb084', '#cdb189', '#b7bd84') },
    building: ['#efe0c6', '#dcc39b'],
    route: { line: '#1660d8', casing: '#ffffff' },
    sky: { sky: '#2a78cc', horizon: '#dbe6ec' },
    light: { color: '#fff4e0', intensity: 0.35 },
  },
  dusk: {
    flavor: { ...namedFlavor('light'), ...streets('#cf9f7c', '#847684', '#e2b793', '#a97a60', '#b2846a', '#94905f') },
    building: ['#e0ac86', '#c08763'],
    route: { line: '#1450c0', casing: '#ffffff' },
    sky: { sky: '#4a4f97', horizon: '#f6a873' },
    light: { color: '#ffc194', intensity: 0.4 },
  },
  night: {
    flavor: { ...namedFlavor('dark'), ...streets('#1b1f30', '#3a3b4b', '#2b2d3d', '#141726', '#151929', '#18261f') },
    building: ['#2a3452', '#3a4468'],
    route: { line: '#5fb4ff', casing: '#08122b' },
    sky: { sky: '#050818', horizon: '#26305a' },
    light: { color: '#8fa3e0', intensity: 0.25 },
  },
}

/** La scène 3D se glisse juste avant : le trajet et les noms de quartiers restent toujours lisibles. */
export const FIRST_LAYER_ABOVE_SCENE = 'route-casing'
export const SIMPLE_BUILDINGS = 'buildings-3d'

/** Les noms de rues sont peints au sol : devant les minarets, ils barreraient la vue. */
const isAbove = (layer: LayerSpecification) => layer.type === 'symbol' && !layer.id.startsWith('roads_')

export function buildStyle(mood: Mood, baseUrl: string): StyleSpecification {
  const palette = PALETTES[mood]
  const base = layers(SOURCE, palette.flavor, { lang: 'fr' })
    // Nos propres lieux remplacent les points d'intérêt génériques, qui
    // demanderaient en plus une planche d'icônes à télécharger.
    .filter((layer) => layer.id !== 'pois' && layer.id !== 'roads_shields' && layer.id !== 'roads_oneway')
    // Les limites administratives n'aident pas à s'orienter et passeraient devant la mosquée.
    .filter((layer) => !layer.id.startsWith('boundaries'))
    // De près, les noms de quartiers flotteraient devant les bâtiments.
    .map((layer) => (layer.id.startsWith('places_') ? { ...layer, maxzoom: 16 } : layer))

  return {
    version: 8,
    glyphs: `${baseUrl}fonts/{fontstack}/{range}.pbf`,
    sources: {
      [ROUTE_SOURCE]: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      [SOURCE]: {
        type: 'vector',
        url: `pmtiles://${baseUrl}${TILES_PATH}`,
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> · <a href="https://github.com/microsoft/GlobalMLBuildingFootprints" target="_blank" rel="noreferrer">Microsoft</a> · <a href="https://protomaps.com" target="_blank" rel="noreferrer">Protomaps</a>',
      },
    },
    sky: {
      'sky-color': palette.sky.sky, 'horizon-color': palette.sky.horizon, 'fog-color': palette.sky.horizon,
      'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.8,
    },
    light: { anchor: 'map', position: [1.3, 210, 40], ...palette.light },
    layers: [
      ...base.filter((layer) => !isAbove(layer)),
      {
        id: SIMPLE_BUILDINGS,
        type: 'fill-extrusion',
        source: SOURCE,
        'source-layer': 'buildings',
        // Sous le zoom 15, les tuiles fusionnent tous les bâtiments en un seul.
        minzoom: 15,
        filter: ['!', ['in', ['id'], ['literal', LANDMARK_TILE_IDS]]],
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
      ...base.filter(isAbove),
    ],
  }
}
