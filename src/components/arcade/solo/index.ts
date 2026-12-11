import type { SoloGame } from './types'
import { GAMES_2D } from './games2d'
import { GAMES_3D } from './games3d'

export const SOLO_ALL: SoloGame[] = [...GAMES_2D, ...GAMES_3D]
export const SOLO_BY_ID: Record<string, SoloGame> = Object.fromEntries(SOLO_ALL.map((g) => [g.id, g]))
