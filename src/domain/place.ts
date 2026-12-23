import type { LngLat } from './geo'

export const CATEGORIES = {
  spirituel: { label: 'Lieux saints', color: '#1f8a5b', icon: '☪' },
  savoir: { label: 'Savoir', color: '#3557c9', icon: '📖' },
  sante: { label: 'Santé', color: '#d0423f', icon: '✚' },
  securite: { label: 'Sécurité', color: '#5b4bb5', icon: '🛡' },
  transport: { label: 'Transport', color: '#b8690f', icon: '🚌' },
} as const

export type Category = keyof typeof CATEGORIES

export interface Source {
  label: string
  url: string
}

export interface Place {
  id: string
  name: string
  category: Category
  position: LngLat
  summary: string
  /** Récit plus long, un élément par paragraphe. */
  story?: readonly string[]
  /** Ce qui reste incertain. Affiché tel quel au visiteur. */
  toVerify?: string
  sources: readonly Source[]
  /** Fait partie du modèle 3D : marqueur discret pour ne pas le masquer. */
  onLandmark?: boolean
  /** Cadrage de la caméra, si celui par défaut ne convient pas. */
  camera?: { zoom?: number; pitch?: number; bearing?: number }
}

const normalize = (text: string) =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function filterPlaces(
  places: readonly Place[],
  query: string,
  category: Category | null,
): Place[] {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  return places.filter((place) => {
    if (category && place.category !== category) return false
    const text = normalize(`${place.name} ${place.summary} ${CATEGORIES[place.category].label}`)
    return words.every((word) => text.includes(word))
  })
}
