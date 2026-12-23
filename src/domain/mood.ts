/** Moments de la journée proposés au visiteur. */
export const MOODS = {
  dawn: 'Aube',
  day: 'Journée',
  dusk: 'Coucher du soleil',
  night: 'Nuit',
} as const

export type Mood = keyof typeof MOODS
export const MOOD_KEYS = Object.keys(MOODS) as Mood[]

/** Ambiance correspondant à l'heure de Touba (le Sénégal vit à l'heure UTC toute l'année). */
export function moodAt(date: Date): Mood {
  const hour = date.getUTCHours() + date.getUTCMinutes() / 60
  if (hour < 6 || hour >= 19.5) return 'night'
  if (hour < 8.5) return 'dawn'
  return hour < 17.5 ? 'day' : 'dusk'
}
