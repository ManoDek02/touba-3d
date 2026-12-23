/**
 * `high` : ville détaillée, ombres et parvis animé.
 * `low` : blocs simples et sans ombres, pour les téléphones modestes.
 */
export type Quality = 'high' | 'low'

export interface DeviceHints {
  /** Mémoire en Go (absente de certains navigateurs). */
  memory?: number
  cores?: number
  saveData?: boolean
}

/** Premier choix prudent ; la cadence réelle est ensuite mesurée à l'ouverture. */
export function guessQuality({ memory, cores, saveData }: DeviceHints): Quality {
  if (saveData) return 'low'
  if (memory !== undefined && memory < 4) return 'low'
  return cores !== undefined && cores < 6 ? 'low' : 'high'
}
