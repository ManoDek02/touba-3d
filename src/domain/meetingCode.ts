import { AREA, isInArea } from '../data/area'
import type { LngLat } from './geo'

// Sans I, L, O, 0 ni 1, qui se confondent à l'écrit. 31 est premier : la clé de
// contrôle repère ainsi toute lettre fausse et toute inversion de deux voisines.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const BASE = ALPHABET.length
const DIGITS = 5
// Cases d'environ 4 m sur 2,4 m ; leur nombre tient dans 31^5.
const COLUMNS = 4096
const ROWS = 6900

const checkOf = (digits: readonly number[]) => digits.reduce((sum, digit, i) => sum + digit * (i + 1), 0) % BASE

/** Code de 6 caractères qui contient la position elle-même : aucun serveur n'est nécessaire. */
export function encodePosition([lng, lat]: LngLat): string {
  if (!isInArea([lng, lat])) throw new RangeError('Position hors de Touba')
  const column = Math.min(COLUMNS - 1, Math.floor(((lng - AREA.west) / (AREA.east - AREA.west)) * COLUMNS))
  const row = Math.min(ROWS - 1, Math.floor(((lat - AREA.south) / (AREA.north - AREA.south)) * ROWS))
  let rest = row * COLUMNS + column
  const digits: number[] = []
  for (let i = 0; i < DIGITS; i++) {
    digits.unshift(rest % BASE)
    rest = Math.floor(rest / BASE)
  }
  return [...digits, checkOf(digits)].map((digit) => ALPHABET[digit]).join('')
}

/** Position (au centre de la case) d'un code tapé à la main, ou null s'il contient une erreur. */
export function decodePosition(code: string): LngLat | null {
  const digits = [...code.toUpperCase().replace(/[\s-]/g, '')].map((char) => ALPHABET.indexOf(char))
  if (digits.length !== DIGITS + 1 || digits.includes(-1)) return null
  const check = digits.pop()
  if (check !== checkOf(digits)) return null
  const value = digits.reduce((sum, digit) => sum * BASE + digit, 0)
  const row = Math.floor(value / COLUMNS)
  if (row >= ROWS) return null
  return [
    AREA.west + (((value % COLUMNS) + 0.5) / COLUMNS) * (AREA.east - AREA.west),
    AREA.south + ((row + 0.5) / ROWS) * (AREA.north - AREA.south),
  ]
}

/** « K7M2QF » devient « K7M 2QF », plus facile à dicter. */
export const formatCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`
