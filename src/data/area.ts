import type { LngLat } from '../domain/geo'

/** Zone couverte par touba.pmtiles et roads.json. */
export const AREA = { west: -15.95, south: 14.77, east: -15.8, north: 14.92 } as const

export const isInArea = ([lng, lat]: LngLat) =>
  lng >= AREA.west && lng <= AREA.east && lat >= AREA.south && lat <= AREA.north
