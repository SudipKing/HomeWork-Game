import type { Look } from '../look'
import { type At, type Kit, matrixOf } from '../kit'
import type { Random } from '../math'
import type { HousePalette } from '../palette'

export const WIDTH = 6.4
export const DEPTH = 5.4
/** Height of the stone the walls stand on. */
export const BASE = 0.55

/** What every part of one house shares. The parts are built in a fixed order, so `random` always gives the same house. */
export interface HouseStyle {
  look: Look
  palette: HousePalette
  random: Random
}

/** Builds small parts in a wall's own frame, then turns them onto the wall. */
export function onWall(target: Kit, at: At, part: Kit): void {
  const geometry = part.geometry()
  geometry.applyMatrix4(matrixOf(at))
  target.addColoured(geometry)
}
