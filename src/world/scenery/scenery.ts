import { type Color, Group } from 'three'
import type { Lamp } from '../environment'
import { groundHeight, pathX, type Plot } from '../layout'
import type { Look } from '../look'
import { Random } from '../math'
import type { Obstacle } from '../physics/shapes'
import { camp } from './camp'
import { fences } from './fences'
import { fireflies } from './fireflies'
import { createGrass } from './grass'
import { ridges } from './hills'
import { lampPosts } from './lamp-posts'
import { mistBanks } from './mist'
import { moonGate } from './moon-gate'
import { mushrooms } from './mushrooms'
import { paving } from './paving'
import { rocks } from './rocks'
import { terrain } from './terrain'
import type { Clear, Height } from './trail'
import { forest } from './trees'

export interface Scenery {
  root: Group
  lamps: Lamp[]
  solids: Obstacle[]
  /** Draws less on weak devices. */
  thin(on: boolean): void
  update(night: number, hill: Color, viewer: number): void
}

/** Puts the outdoors together. Each thing is built, and made solid, in its own file. */
export function createScenery(look: Look, plots: readonly Plot[]): Scenery {
  const root = new Group()
  const lamps: Lamp[] = []
  const solids: Obstacle[] = []
  const height: Height = (x, z) => groundHeight(x, z, plots)
  const clear: Clear = (x, z, fromPath, fromPlot) =>
    Math.abs(x - pathX(z)) > fromPath && plots.every((plot) => Math.hypot(x - plot.x, z - plot.z) > fromPlot)

  const woods = new Random(42)
  const grass = createGrass(look, height, plots)
  const hills = ridges()
  const flies = fireflies(look, height)
  const mist = mistBanks(look)
  root.add(
    terrain(look, height, plots),
    paving(look, height, plots),
    ...grass.meshes,
    ...forest(look, height, plots, clear, solids, woods),
    rocks(look, height, plots, clear, solids, woods),
    lampPosts(look, height, plots, lamps, solids),
    camp(look, height, lamps, solids),
    moonGate(look, height, lamps, solids),
    fences(look, height, plots, solids),
    mushrooms(look, height, clear, solids),
    hills.group,
    flies,
    mist.group,
  )

  return {
    root,
    lamps,
    solids,
    thin(on) {
      grass.thin(on)
      mist.group.visible = !on
    },
    update(night, hill, viewer) {
      grass.update(viewer)
      hills.tint(hill)
      flies.material.uniforms.uNight!.value = night
      flies.visible = night > 0.02
      mist.update(night, hill)
    },
  }
}
