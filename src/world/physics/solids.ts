import { pushOut } from './push-out'
import type { Obstacle, Point } from './shapes'

const CELL = 3
const SPAN = 4096

function key(column: number, row: number): number {
  return (column + SPAN / 2) * SPAN + row + SPAN / 2
}

/** Everything solid in one place, sorted into squares so only what is close by gets checked. */
export class Solids {
  readonly all: Obstacle[] = []
  private readonly cells = new Map<number, Obstacle[]>()

  constructor(obstacles: readonly Obstacle[] = []) {
    this.add(...obstacles)
  }

  add(...obstacles: Obstacle[]): void {
    for (const obstacle of obstacles) {
      this.all.push(obstacle)
      const reach = obstacle.kind === 'round' ? obstacle.r : Math.hypot(obstacle.halfWidth, obstacle.halfDepth)
      this.visit(obstacle, reach, (at) => {
        const cell = this.cells.get(at)
        if (cell) cell.push(obstacle)
        else this.cells.set(at, [obstacle])
      })
    }
  }

  /** One round of pushing a circle out of everything it touches. `feet` is how far it is off the ground. */
  push(point: Point, radius: number, feet = 0): boolean {
    let moved = false
    this.visit({ x: point.x, z: point.z }, radius, (at) => {
      for (const obstacle of this.cells.get(at) ?? []) {
        if (obstacle.hop !== undefined && feet >= obstacle.hop) continue
        if (pushOut(obstacle, point, radius)) moved = true
      }
    })
    return moved
  }

  private visit({ x, z }: Point, reach: number, each: (at: number) => void): void {
    const right = Math.floor((x + reach) / CELL)
    const far = Math.floor((z + reach) / CELL)
    for (let column = Math.floor((x - reach) / CELL); column <= right; column++)
      for (let row = Math.floor((z - reach) / CELL); row <= far; row++) each(key(column, row))
  }
}
