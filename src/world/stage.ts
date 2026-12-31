import type { Group, Object3D, Vector3 } from 'three'
import type { InteractTarget, Place } from '../contract/world'
import type { Change } from '../state/store'
import type { CameraLimits } from './camera'
import type { Lamp } from './environment'
import type { Point } from './physics/shapes'
import type { Setting } from './palette'

/** Something the player can walk up to and use. */
export interface Usable extends Point {
  target: InteractTarget
  reach: number
  /** Where the floating marker hangs. */
  mark: Vector3
  hit: Object3D
  /** Camera direction that shows it best, or null to leave the camera alone. */
  view: number | null
  focus(on: boolean): void
  nudge(): void
}

export interface Spawn extends Point {
  heading: number
  yaw: number
}

/** One walkable place: the outdoors, a hall, a room or an arena. */
export interface Stage extends CameraLimits {
  readonly root: Group
  readonly setting: Setting
  readonly usables: Usable[]
  readonly lamps: Lamp[]
  readonly pitch: number
  /** Camera direction to drift back to, or null to follow behind the player. */
  readonly homeYaw: number | null
  groundAt(x: number, z: number): number
  /** Moves a point out of anything solid. `feet` is its height off the ground. Returns false when there is no room to stand. */
  confine(point: Point, radius: number, feet?: number): boolean
  spawn(from: Place | null): Spawn
  update(dt: number, player: Vector3, camera: Vector3): void
  refresh(change: Change): void
}
