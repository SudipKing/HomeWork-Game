import { PerspectiveCamera, Vector3 } from 'three'
import type { Point } from './physics/shapes'
import { angleDelta, clamp, damp, ease } from './math'

export interface Pose {
  position: Vector3
  look: Vector3
}

export interface CameraLimits {
  /** Moves `position` so nothing solid sits between it and `look`. */
  limitCamera(look: Vector3, position: Vector3): void
  distance: number
  /** Height of the point the camera looks at, above the player's feet. */
  eyeLine: number
}

export class CameraRig {
  readonly camera = new PerspectiveCamera(48, 1, 0.1, 700)
  yaw = 0
  pitch = 0.3
  private zoom = 1
  private yawGoal: number | null = null
  private rest = 0
  private trauma = 0
  private shot: ((out: Pose) => void) | null = null
  private blend = 1
  private blendSeconds = 1
  private portrait = false
  private inset = 0
  private width = 1
  private tall = 1
  private readonly from: Pose = { position: new Vector3(), look: new Vector3() }
  private readonly pose: Pose = { position: new Vector3(0, 5, 10), look: new Vector3() }
  private readonly next: Pose = { position: new Vector3(), look: new Vector3() }
  private readonly focus = new Vector3()

  constructor(private readonly reducedMotion: boolean) {}

  get filming(): boolean {
    return this.shot !== null
  }

  /** Moves the whole picture down by half of `inset` pixels, so signs clear the bar across the top. */
  setInset(inset: number): void {
    if (inset === this.inset) return
    this.inset = inset
    this.reframe()
  }

  resize(width: number, height: number): void {
    this.width = width
    this.tall = height
    this.camera.aspect = width / Math.max(1, height)
    this.portrait = this.camera.aspect < 0.85
    this.camera.fov = this.portrait ? 60 : 48
    this.reframe()
  }

  private reframe(): void {
    if (this.inset === 0) this.camera.clearViewOffset()
    else this.camera.setViewOffset(this.width, this.tall, 0, -this.inset / 2, this.width, this.tall)
    this.camera.updateProjectionMatrix()
  }

  orbit(dx: number, dy: number): void {
    this.yaw -= dx * 0.0055
    this.pitch = clamp(this.pitch + dy * 0.004, -0.05, 0.95)
    this.rest = 2.4
    this.yawGoal = null
  }

  zoomBy(factor: number): void {
    this.zoom = clamp(this.zoom * factor, 0.6, 1.35)
  }

  shake(amount: number): void {
    if (!this.reducedMotion) this.trauma = Math.min(1, this.trauma + amount)
  }

  /** Hands the camera to a scripted shot, or back to the player with null. */
  film(shot: ((out: Pose) => void) | null, seconds: number): void {
    this.shot = shot
    this.from.position.copy(this.pose.position)
    this.from.look.copy(this.pose.look)
    this.blend = seconds > 0 ? 0 : 1
    this.blendSeconds = Math.max(0.001, seconds)
  }

  /** Eases behind a direction unless the player is steering the view. */
  suggestYaw(yaw: number | null): void {
    this.yawGoal = yaw
  }

  snap(focus: Point & { y: number }, yaw: number, pitch: number): void {
    this.yaw = yaw
    this.pitch = pitch
    this.yawGoal = null
    this.shot = null
    this.blend = 1
    this.rest = 0
    this.focus.set(focus.x, focus.y, focus.z)
  }

  update(dt: number, player: Vector3, limits: CameraLimits, time: number): void {
    this.rest = Math.max(0, this.rest - dt)
    if (this.yawGoal !== null && this.rest === 0) this.yaw += angleDelta(this.yaw, this.yawGoal) * (1 - Math.exp(-1.7 * dt))
    this.focus.x = damp(this.focus.x, player.x, 14, dt)
    this.focus.y = damp(this.focus.y, player.y, 7, dt)
    this.focus.z = damp(this.focus.z, player.z, 14, dt)
    if (this.shot) this.shot(this.next)
    else {
      const distance = limits.distance * this.zoom * (this.portrait ? 1.22 : 1)
      const flat = Math.cos(this.pitch) * distance
      this.next.look.set(this.focus.x, this.focus.y + limits.eyeLine, this.focus.z)
      this.next.position.set(
        this.focus.x + Math.sin(this.yaw) * flat,
        this.focus.y + limits.eyeLine + Math.sin(this.pitch) * distance,
        this.focus.z + Math.cos(this.yaw) * flat,
      )
      limits.limitCamera(this.next.look, this.next.position)
    }
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / this.blendSeconds)
      const t = ease.inOut(this.blend)
      this.pose.position.lerpVectors(this.from.position, this.next.position, t)
      this.pose.look.lerpVectors(this.from.look, this.next.look, t)
    } else {
      this.pose.position.copy(this.next.position)
      this.pose.look.copy(this.next.look)
    }
    this.trauma = Math.max(0, this.trauma - dt * 1.5)
    const jolt = this.trauma * this.trauma * 0.55
    this.camera.position.copy(this.pose.position)
    this.camera.position.x += Math.sin(time * 61) * jolt
    this.camera.position.y += Math.sin(time * 73 + 2) * jolt
    this.camera.lookAt(this.pose.look)
  }
}
