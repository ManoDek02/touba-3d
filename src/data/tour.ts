/** Visites guidées : identifiants de src/data/places.ts, dans l'ordre des étapes. */
export const TOURS = {
  mosquee: {
    title: 'La Grande Mosquée',
    detail: 'Les lieux saints, tout près',
    steps: ['grande-mosquee', 'lamp-fall', 'mausolee-bamba', 'daaray-kamil', 'aynou-rahmaty', 'cimetiere'],
  },
  fondation: {
    title: 'La naissance de Touba',
    detail: 'Sur les pas du fondateur',
    steps: ['darou-salam', 'grande-mosquee', 'darou-minam', 'darou-marnane', 'ndame', 'darou-khoudoss', 'mausolee-bamba'],
  },
} as const satisfies Record<string, { title: string; detail: string; steps: readonly string[] }>

export type TourId = keyof typeof TOURS
