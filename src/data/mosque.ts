import { fromLocal, type LngLat, type LocalPoint } from '../domain/geo'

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
 * Repères du modèle, en mètres : x vers la qibla, y vers le nord du bâtiment.
 * Positions estimées d'après photos, à affiner avec des relevés sur place.
 */
export const LAMP_FALL_LOCAL = [-24, 0] as const
export const MAUSOLEUM_LOCAL = [33, 17] as const

export const mosquePoint = (x: number, y: number): LngLat =>
  fromLocal([x, y], MOSQUE_ORIGIN, MOSQUE_ANGLE)

/**
 * Abords de la mosquée, dans le même repère local en mètres.
 * Contours OpenStreetMap (ODbL) : ways 362586641, 362586731, 362586730 et 362586396.
 */
export const GALLERY_LOCAL: readonly LocalPoint[] = [
  [4, 64], [14, 53], [5, 41], [-20, 41], [-26, 48], [-32, 42], [-57, 42], [-63, 47], [-70, 41], [-80, 41],
  [-80, -34], [-73, -34], [-67, -41], [-58, -35], [-35, -34], [-29, -40], [-23, -33], [2, -33], [13, -46],
  [5, -57], [-21, -56], [-28, -49], [-35, -56], [-58, -56], [-64, -50], [-71, -56], [-95, -56], [-92, 65],
  [-71, 64], [-64, 57], [-57, 64], [-33, 65], [-27, 58], [-20, 64],
]
export const LINK_LOCAL: readonly LocalPoint[] = [
  [-64, 5], [-54, 5], [-54, -1], [-64, -1], [-64, -19], [-72, -19], [-71, 26], [-64, 26],
]
export const ANNEX_LOCAL: readonly LocalPoint[] = [[60, 33], [74, 32], [74, 13], [60, 14]]
export const ESPLANADE_LOCAL: readonly LocalPoint[] = [[81, 69], [80, -61], [-99, -59], [-95, 68]]

/** Identifiants dans les tuiles de tout ce que notre modèle remplace. */
export const LANDMARK_TILE_IDS = [362222045, 362586641, 362586731, 362586730].map((id) => 2 ** 45 + id)
