import { Vector3 } from 'three'
import type { CameraRig } from './camera'
import type { Effects } from './effects'
import type { Input } from './input'
import { angleDelta } from './math'
import type { Point } from './physics/shapes'
import { slide } from './physics/slide'
import { type Player, PLAYER_RADIUS } from './player'
import type { Stage } from './stage'

/** How far apart the puffs of dust are when sprinting. */
const DUST_EVERY = 1.9

/** Turns the keys or the joystick into walking, and stops the player at anything solid. */
export class Movement {
  private readonly wish = new Vector3()
  private readonly stick: Point = { x: 0, z: 0 }
  private readonly lastStick: Point = { x: 0, z: 0 }
  private basisYaw = 0
  private dust = 0

  constructor(
    private readonly player: Player,
    private readonly input: Input,
    private readonly rig: CameraRig,
    private readonly effects: Effects,
  ) {}

  /** Makes "forward" mean the way the camera looks now. */
  align(yaw = this.rig.yaw): void {
    this.basisYaw = yaw
  }

  /** For arriving somewhere new: whatever is held down counts as a fresh press. */
  reset(yaw: number): void {
    this.align(yaw)
    this.lastStick.x = this.lastStick.z = 0
  }

  /** `facing` is something to keep looking at, such as a monster. */
  update(dt: number, stage: Stage, free: boolean, facing: Point | null): void {
    const { player } = this
    player.steer(this.direction(free), this.input.sprinting, dt)
    if (facing) player.face(facing.x, facing.z, dt)
    const { position, velocity } = player
    slide(position, velocity, PLAYER_RADIUS, dt, (point) => stage.confine(point, PLAYER_RADIUS, player.feet))
    const landed = player.update(dt, stage.groundAt(position.x, position.z))
    if (landed) this.effects.puff(position.x, position.y + 0.05, position.z, 8, 1.6)
    this.kickUpDust(dt)
  }

  private direction(free: boolean): Vector3 {
    const { stick, lastStick, wish } = this
    this.input.read(stick)
    if (!free) stick.x = stick.z = 0
    const pushing = stick.x !== 0 || stick.z !== 0
    // Holding one direction keeps walking the same way in the world even while the camera swings round.
    const turned = Math.abs(angleDelta(Math.atan2(stick.x, stick.z), Math.atan2(lastStick.x, lastStick.z))) > 0.4
    if (pushing && (turned || (lastStick.x === 0 && lastStick.z === 0))) {
      this.align()
      lastStick.x = stick.x
      lastStick.z = stick.z
    }
    if (!pushing) lastStick.x = lastStick.z = 0
    const sin = Math.sin(this.basisYaw)
    const cos = Math.cos(this.basisYaw)
    return wish.set(stick.x * cos - stick.z * sin, 0, -stick.x * sin - stick.z * cos)
  }

  private kickUpDust(dt: number): void {
    const { position, velocity, grounded } = this.player
    const speed = Math.hypot(velocity.x, velocity.z)
    this.dust += speed * dt
    if (this.dust <= DUST_EVERY || speed <= 7.5 || !grounded) return
    this.dust = 0
    this.effects.puff(position.x, position.y + 0.05, position.z, 2, 0.7)
  }
}
