import { Color, Group, Vector3 } from 'three'
import type { Course } from '../contract/course'
import type { Place } from '../contract/world'
import { type Change, PLOT_COUNT, type Store } from '../state/store'
import type { Ground } from './chase'
import type { Effects } from './effects'
import type { Environment, Lamp } from './environment'
import { House } from './buildings/house'
import { houseSolids, houseSteps } from './buildings/house-solids'
import { Ruin } from './buildings/ruin'
import { groundHeight, PATH_END, PATH_START, pathX, type Plot, plotAt } from './layout'
import type { Look } from './look'
import { clamp, TAU } from './math'
import { AMBER } from './palette'
import { pushOut } from './physics/push-out'
import { settle } from './physics/settle'
import { box, placed, type Point } from './physics/shapes'
import { rayBox } from './physics/sight'
import { Solids } from './physics/solids'
import { type Step, stepHeight } from './physics/steps'
import { createScenery, type Scenery } from './scenery/scenery'
import type { Spawn, Stage, Usable } from './stage'

const ROAM = 19
/** Distance from the middle of a plot to its door. */
const DOOR = 3.2
/** Keeps lamp posts from filling the view. */
const LAMP_CLEARANCE = 3.4
const ignore = () => undefined

interface Lot {
  plot: Plot
  ruin: Ruin
  house: House | null
  /** Building waits for playBuild, so the ruin stays until then. */
  waiting: number
}

export class Outdoors implements Stage {
  readonly root = new Group()
  readonly setting = 'outside'
  readonly distance = 8.6
  readonly pitch = 0.2
  readonly eyeLine = 1.55
  readonly homeYaw = null
  readonly usables: Usable[] = []
  readonly lamps: Lamp[] = []
  private readonly plots = Array.from({ length: PLOT_COUNT }, (_, i) => plotAt(i))
  private readonly lots: Lot[]
  private readonly scenery: Scenery
  private solids = new Solids()
  private steps: Step[] = []
  private smoke = 0

  constructor(
    private readonly look: Look,
    private readonly store: Store,
    private readonly effects: Effects,
    private readonly environment: Environment,
  ) {
    this.scenery = createScenery(look, this.plots)
    this.root.add(this.scenery.root)
    this.lamps.push(...this.scenery.lamps)
    this.lots = this.plots.map((plot, i) => {
      const ruin = new Ruin(look, i)
      this.stand(ruin.root, plot)
      this.root.add(ruin.root)
      return { plot, ruin, house: null, waiting: 0 }
    })
    for (const course of store.courses) this.addHouse(course)
    this.solidify()
    this.list()
  }

  /** What a creature walking about out here has to respect. */
  get ground(): Ground {
    return { solids: { push: (point, radius, feet) => this.solids.push(point, radius, feet) }, doorsteps: this.plots.map((plot) => plot.front) }
  }

  thin(on: boolean): void {
    this.scenery.thin(on)
  }

  lotOf(courseId: string): { ruin: Ruin; house: House; plot: Plot } | null {
    const course = this.store.course(courseId)
    const lot = course && this.lots[course.plot]
    if (!course || !lot) return null
    lot.waiting = 0
    lot.house ??= this.addHouse(course)
    this.list()
    return { ruin: lot.ruin, house: lot.house, plot: lot.plot }
  }

  groundAt(x: number, z: number): number {
    return groundHeight(x, z, this.plots) + stepHeight(this.steps, { x, z })
  }

  confine(point: Point, radius: number, feet = 0): boolean {
    return settle(() => {
      const strayed = this.stayInValley(point)
      return this.solids.push(point, radius, feet) || strayed
    })
  }

  private stayInValley(point: Point): boolean {
    const { x, z } = point
    point.z = clamp(point.z, PATH_END + 2, PATH_START + 3)
    const middle = pathX(point.z)
    point.x = clamp(point.x, middle - ROAM, middle + ROAM)
    return point.x !== x || point.z !== z
  }

  limitCamera(look: Vector3, position: Vector3): void {
    let reach = 1
    for (const lot of this.lots) {
      if (!lot.house && !lot.ruin.root.visible) continue
      const height = lot.house?.height ?? 3.6
      reach = Math.min(reach, rayBox(box(lot.plot.x, lot.plot.z, 7.2, 6.4, lot.plot.yaw, height), look, position, 0.35))
    }
    if (reach < 1) {
      const lost = (1 - reach) * position.distanceTo(look)
      position.lerpVectors(look, position, Math.max(0.12, reach))
      position.y += Math.min(3, lost * 0.28)
    }
    for (const lamp of this.scenery.lamps) pushOut({ kind: 'round', x: lamp.x, z: lamp.z, r: LAMP_CLEARANCE }, position, 0)
    position.y = Math.max(position.y, this.groundAt(position.x, position.z) + 0.6)
  }

  spawn(from: Place | null): Spawn {
    const course = from && from.kind !== 'outside' ? this.store.course(from.courseId) : undefined
    const plot = course && this.plots[course.plot]
    if (!plot) return { x: pathX(7.5), z: 7.5, heading: Math.PI, yaw: 0 }
    const out = { x: plot.front.x + Math.sin(plot.yaw) * 0.7, z: plot.front.z + Math.cos(plot.yaw) * 0.7 }
    return { ...out, heading: plot.yaw, yaw: plot.yaw * 0.3 }
  }

  /** Raises any house whose build animation was never asked for. */
  update(dt: number, player: Vector3, camera: Vector3): void {
    for (const lot of this.lots) {
      if (lot.waiting > 0) {
        lot.waiting -= dt
        const course = this.store.courseAt(this.lots.indexOf(lot))
        if (lot.waiting <= 0 && course) {
          lot.house = this.addHouse(course)
          lot.ruin.root.visible = false
          this.list()
        }
      }
      if (lot.ruin.root.visible) lot.ruin.update(dt)
      lot.house?.update(dt)
    }
    this.scenery.update(this.environment.mood.levels.stars, this.environment.mood.colors.hill, camera.z)
    this.smoke -= dt
    if (this.smoke > 0) return
    this.smoke = 0.4
    for (const { house, ruin } of this.lots) {
      if (!house || ruin.root.visible || house.root.position.distanceTo(player) > 45) continue
      if (house.golden) {
        const angle = Math.random() * TAU
        const { x, y, z } = house.root.position
        this.effects.burst(x + Math.cos(angle) * 4, y + Math.random() * house.height, z + Math.sin(angle) * 4, 3, 0.8, AMBER, -0.6)
      }
      const at = house.root.localToWorld(new Vector3(house.chimney.x, house.height - 3 + house.chimney.y, house.chimney.z))
      this.effects.puff(at.x, at.y, at.z, 1, 0.25, '#b9b2d0')
    }
  }

  refresh(change: Change): void {
    if (change.kind === 'course-added') {
      const course = this.store.course(change.courseId)
      const lot = course && this.lots[course.plot]
      if (lot && !lot.house) lot.waiting = 1.5
      return
    }
    for (const lot of this.lots) lot.house?.refresh(true)
  }

  private addHouse(course: Course): House {
    const lot = this.lots[course.plot]!
    const house = new House(this.look, course, this.store)
    this.stand(house.root, lot.plot)
    lot.house = house
    lot.ruin.root.visible = false
    this.root.add(house.root)
    const glow = new Vector3(0, 2.4, 4.4).applyAxisAngle(new Vector3(0, 1, 0), lot.plot.yaw)
    this.lamps.push({ x: lot.plot.x + glow.x, y: house.root.position.y + glow.y, z: lot.plot.z + glow.z, color: new Color('#ffa85a'), power: 15 })
    this.solidify()
    return house
  }

  /** Lists everything solid again, because a house has other edges than the ruin it replaced. */
  private solidify(): void {
    this.solids = new Solids(this.scenery.solids)
    this.steps = []
    for (const { plot, house, ruin } of this.lots) {
      this.solids.add(...(house ? houseSolids(plot) : placed(ruin.solids, plot)))
      if (house) this.steps.push(...houseSteps(plot))
    }
  }

  private stand(root: Group, plot: Plot): void {
    root.position.set(plot.x, this.groundAt(plot.x, plot.z), plot.z)
    root.rotation.y = plot.yaw
  }

  private list(): void {
    this.usables.length = 0
    this.lots.forEach(({ plot, ruin, house }, i) => {
      const y = this.groundAt(plot.front.x, plot.front.z)
      const place = new Vector3(plot.x + Math.sin(plot.yaw) * 3.7, y + 3.3, plot.z + Math.cos(plot.yaw) * 3.7)
      // Measured from the door itself, so it is still ahead of someone standing on the top step.
      const common = { x: plot.x + Math.sin(plot.yaw) * DOOR, z: plot.z + Math.cos(plot.yaw) * DOOR, reach: 5.2, mark: place, view: null }
      if (house) this.usables.push({ ...common, target: { kind: 'house', courseId: house.course.id }, hit: house.hit, focus: ignore, nudge: () => house.nudge() })
      else this.usables.push({ ...common, target: { kind: 'ruin', plot: i }, hit: ruin.hit, focus: ignore, nudge: () => ruin.nudge() })
    })
  }
}
