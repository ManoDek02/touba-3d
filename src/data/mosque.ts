import { fromLocal, type LngLat } from '../domain/geo'

/** Centre du bâtiment principal. */
export const MOSQUE_ORIGIN: LngLat = [-15.87555, 14.8632]

/** Orientation du bâtiment (vers la qibla), mesurée sur son contour OSM. */
export const MOSQUE_ANGLE = (19 * Math.PI) / 180

/** Contour réel du bâtiment : OpenStreetMap, way 362222045 (ODbL). */
export const MOSQUE_FOOTPRINT: readonly LngLat[] = [
  [-15.8761375, 14.8633527],
  [-15.8759587, 14.8634124],
  [-15.8759409, 14.8633624],
  [-15.8752554, 14.8635911],
  [-15.8751316, 14.8632447],
  [-15.875031, 14.8632782],
  [-15.8749789, 14.8631323],
  [-15.8750811, 14.8630982],
  [-15.8759438, 14.8628104],
  [-15.8760224, 14.8630307],
  [-15.8760407, 14.8630817],
]

/**
 * Identifiant du bâtiment dans les tuiles Protomaps (2^45 + identifiant OSM).
 * Sert à masquer son volume générique, remplacé par notre modèle.
 */
export const MOSQUE_TILE_ID = 2 ** 45 + 362222045

/**
 * Repères du modèle, en mètres : x vers la qibla, y vers le nord du bâtiment.
 * Positions estimées d'après photos, à affiner avec des relevés sur place.
 */
export const LAMP_FALL_LOCAL = [-24, 0] as const
export const MAUSOLEUM_LOCAL = [33, 17] as const

export const mosquePoint = (x: number, y: number): LngLat =>
  fromLocal([x, y], MOSQUE_ORIGIN, MOSQUE_ANGLE)
