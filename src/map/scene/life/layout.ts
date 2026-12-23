import type { LocalPoint } from '../../../domain/geo'

/**
 * Décor des abords de la mosquée, en mètres dans son repère (x : qibla, y : nord).
 * Rien ici n'est relevé sur place : palmiers et parasols s'inspirent de photos,
 * étals et véhicules sont imaginés. Ils n'apparaissent que pendant la promenade.
 */
const range = (from: number, to: number, step: number) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)

export const PARVIS_PALMS: readonly LocalPoint[] = [
  [58, -10], [58, 9], [69, -10], [69, 8], [57, 43], [69, 43], [60, -31], [74, -34], [40, -52], [17, 61],
]
export const EDGE_PALMS: readonly LocalPoint[] = [
  ...range(-90, 75, 15).flatMap((x): LocalPoint[] => [[x, -65], [x, 74]]),
  ...range(-52, 40, 13).map((y): LocalPoint => [86, y]),
]

/** Étals : côté sud tournés vers le parvis, côté nord de même. */
export const STALLS: readonly LocalPoint[] = [
  ...[-86, -81, -76, -71, -66, -51, -46, -41, -36, -21, -16, -11, -6, -1, 11, 16, 21, 26, 38, 43, 48, 53, 63, 68, 73].map((x): LocalPoint => [x, -71]),
  ...[-80, -75, -70, -47, -42, -37, -12, -7, -2, 3, 26, 31, 36, 52, 57, 62].map((x): LocalPoint => [x, 80]),
]

export interface Vehicle {
  at: LocalPoint
  /** Vrai si le véhicule est garé dans l'axe est-ouest du plan. */
  along: boolean
  kind: 'car' | 'taxi' | 'bus'
}
export const VEHICLES: readonly Vehicle[] = [
  ...[-78, -70, -56, -48, -40, -24, -8, 0, 8, 26, 34, 50, 58, 74].map((x, i): Vehicle => ({
    at: [x, -83], along: true, kind: i % 5 === 1 ? 'bus' : i % 3 === 0 ? 'taxi' : 'car',
  })),
  ...[-48, -39, -24, -15, 0, 9, 24].map((y, i): Vehicle => ({
    at: [96, y], along: false, kind: i % 3 === 1 ? 'bus' : i % 2 === 0 ? 'car' : 'taxi',
  })),
]
export const VEHICLE_SIZE = { car: [4.3, 1.8], taxi: [4.3, 1.8], bus: [6.2, 2.1] } as const
