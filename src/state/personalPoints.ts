import { NO_POINTS, parsePoints, type PersonalPoints } from '../domain/personalPoint'

const KEY = 'touba3d.reperes'

export function loadPoints(): PersonalPoints {
  try {
    return parsePoints(localStorage.getItem(KEY))
  } catch {
    return NO_POINTS
  }
}

/** Prévient quand un autre onglet a modifié les repères : un lien reçu en ouvre souvent un nouveau. */
export function onPointsChanged(listener: (points: PersonalPoints) => void) {
  if (typeof window === 'undefined') return
  window.addEventListener('storage', ({ key }) => {
    if (key === KEY || key === null) listener(loadPoints())
  })
}

/** Renvoie faux si l'appareil refuse d'enregistrer : le visiteur doit alors le savoir. */
export function savePoints(points: PersonalPoints): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(points))
    return true
  } catch {
    return false
  }
}
