/** Échanges entre la page et le service worker. */
export type ToWorker =
  /** Vérifie que tout est là, et complète ce que le navigateur aurait effacé. */
  | { type: 'check' }
  /** Le visiteur accepte de passer à la nouvelle version. */
  | { type: 'activate' }

export type FromWorker =
  | { type: 'progress'; done: number; total: number }
  | { type: 'ready' }
  | { type: 'incomplete' }
