import { type Plot, pathX } from '../layout'
import { clamp } from '../math'

/** Ground height at a spot. */
export type Height = (x: number, z: number) => number
/** Whether a spot is at least this far from the path and from every plot. */
export type Clear = (x: number, z: number, fromPath: number, fromPlot: number) => boolean

export function plotDistance(x: number, z: number, plots: readonly Plot[]): number {
  return Math.min(...plots.map((plot) => Math.hypot(x - plot.x, z - plot.z)))
}

/** Distance from the main path or from the short walk to any front door. */
export function trailDistance(x: number, z: number, plots: readonly Plot[]): number {
  let nearest = Math.abs(x - pathX(z))
  for (const plot of plots) {
    const from = { x: pathX(plot.front.z), z: plot.front.z + 1.2 }
    const dx = plot.front.x - from.x
    const dz = plot.front.z - from.z
    const t = clamp(((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz), 0, 1)
    nearest = Math.min(nearest, Math.hypot(x - from.x - dx * t, z - from.z - dz * t) + 0.35)
  }
  return nearest
}
