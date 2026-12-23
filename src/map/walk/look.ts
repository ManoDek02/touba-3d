/** Direction du regard, en degrés : cap depuis le nord, puis hauteur au-dessus de l'horizon. */
export interface Look {
  bearing: number
  elevation: number
}

const toRad = (deg: number) => (deg * Math.PI) / 180
const toDeg = (rad: number) => (rad * 180) / Math.PI

/** Au-delà, la tête basculerait en arrière. */
export const clampElevation = (elevation: number) => Math.min(78, Math.max(-55, elevation))
/** Écart entre deux caps, entre -180 et 180. */
export const turn = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180

/**
 * Direction visée par le dos du téléphone, d'après ses trois angles
 * (`DeviceOrientationEvent`). Valable en portrait comme en paysage.
 */
export function phoneLook(alpha: number, beta: number, gamma: number): Look {
  const [a, b, g] = [toRad(alpha), toRad(beta), toRad(gamma)]
  const side = -Math.sin(g)
  const front = Math.cos(g) * Math.sin(b)
  const east = side * Math.cos(a) - front * Math.sin(a)
  const north = side * Math.sin(a) + front * Math.cos(a)
  const up = -Math.cos(g) * Math.cos(b)
  return { bearing: toDeg(Math.atan2(east, north)), elevation: toDeg(Math.asin(Math.min(1, Math.max(-1, up)))) }
}
