import type { SoloGame } from './types'
import { snakeGame, g2048Game, pongGame } from './classics'
import { breakoutGame, flappyGame, dinoGame, invadersGame } from './arcade1'
import { tetrisGame, minesGame, simonGame, taupesGame } from './arcade2'
import { reflexeGame, viseGame, clicsGame, taquinGame, lightsGame } from './arcade3'

export const GAMES_2D: SoloGame[] = [
  snakeGame,
  g2048Game,
  breakoutGame,
  flappyGame,
  dinoGame,
  invadersGame,
  tetrisGame,
  minesGame,
  simonGame,
  taupesGame,
  reflexeGame,
  viseGame,
  clicsGame,
  pongGame,
  taquinGame,
  lightsGame,
]
