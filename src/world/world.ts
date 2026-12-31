import { Vector3 } from 'three'
import type { Chaser as Threat } from '../contract/plan'
import type { InteractTarget, Place, Theme, World, WorldEvents } from '../contract/world'
import type { Change, Store } from '../state/store'
import { Arena } from './arena'
import { playBuildSequence } from './build'
import type { House } from './buildings/house'
import { CameraRig, type Pose } from './camera'
import { Chaser } from './chaser'
import { Curtain } from './curtain'
import { Effects } from './effects'
import { Environment } from './environment'
import { Hall } from './hall'
import { Input } from './input'
import { groundHeight, type Plot, pathX } from './layout'
import { Look } from './look'
import { Marker } from './marker'
import { angleDelta, clamp } from './math'
import type { BossAction } from './monster'
import { Movement } from './movement'
import { Outdoors } from './outdoors'
import { AMBER, EMBER, TEAL } from './palette'
import { Player, PLAYER_RADIUS } from './player'
import { createRenderer, type Quality, View } from './renderer'
import { WeekRoom } from './room'
import type { Stage, Usable } from './stage'
import { isFacing, nearest, tapped } from './targeting'
import { Timeline } from './timeline'

export interface WorldOptions {
  /** Pins quality instead of adapting to the device. */
  quality?: Quality
  /** Leaves the loop to the caller, who drives it with tick(). */
  manual?: boolean
}

const OUTSIDE: Place = { kind: 'outside' }
const GOLD_SECONDS = 5.2
/** Pixels the bar across the top covers, plus a little air. */
const HUD_HEIGHT = 90

export function createWorld(container: HTMLElement, store: Store, events: WorldEvents, options: WorldOptions = {}): GameWorld {
  return new GameWorld(container, store, events, options)
}

export class GameWorld implements World {
  readonly player: Player
  readonly rig: CameraRig
  stage: Stage
  place: Place = OUTSIDE
  target: Usable | null = null
  private readonly look = new Look()
  private readonly timeline = new Timeline()
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  private readonly environment: Environment
  private readonly effects: Effects
  private readonly outdoors: Outdoors
  private readonly chaser: Chaser
  private readonly view: View
  private readonly input: Input
  private readonly movement: Movement
  private readonly curtain: Curtain
  private readonly marker: Marker
  private readonly resizer: ResizeObserver
  private readonly unsubscribe: () => void
  private readonly chest = new Vector3()
  private started = false
  private rendered = false
  private travelling = false
  private staged = false
  private battle = false
  private battleIdle = 0
  private trip = 0
  private goldWaiting: string | null = null
  private goldDelay = 0
  private frameId = 0
  private lastTime = 0
  private disposed = false

  constructor(
    container: HTMLElement,
    private readonly store: Store,
    private readonly events: WorldEvents,
    private readonly options: WorldOptions,
  ) {
    const renderer = createRenderer()
    this.environment = new Environment(this.look, renderer)
    this.rig = new CameraRig(this.reducedMotion)
    this.effects = new Effects(this.look, this.reducedMotion)
    this.player = new Player(this.look)
    this.marker = new Marker(this.look)
    this.outdoors = new Outdoors(this.look, store, this.effects, this.environment)
    this.chaser = new Chaser(this.look, this.effects, this.outdoors.ground, this.reducedMotion)
    this.outdoors.root.add(this.chaser.root)
    this.stage = this.outdoors
    this.environment.scene.add(this.outdoors.root, this.player.root, this.effects.root, this.marker.root)
    this.view = new View(container, this.environment.scene, this.rig.camera, renderer, (quality, shadow) => this.setQuality(quality, shadow), options.quality)
    this.curtain = new Curtain(container, this.reducedMotion)
    this.input = new Input(renderer.domElement, {
      onUse: () => this.interact(),
      onHop: () => this.canAct && this.player.hop(),
      onTap: (x, y) => this.tap(x, y),
      onOrbit: (dx, dy) => {
        if (!this.canAct) return
        this.rig.orbit(dx, dy)
        this.movement.align()
      },
      onZoom: (factor) => this.rig.zoomBy(factor),
    })
    this.movement = new Movement(this.player, this.input, this.rig, this.effects)
    this.unsubscribe = store.subscribe((change) => this.refresh(change))
    this.resizer = new ResizeObserver(() => this.resize())
    this.resizer.observe(container)
    this.resize()
    this.arrive(null)
    this.player.root.visible = false
    this.rig.film((out) => this.introShot(out), 0)
    document.addEventListener('visibilitychange', this.onVisibility)
    if (!options.manual) this.resume()
  }

  start(): void {
    if (this.started) return
    this.started = true
    this.player.root.visible = true
    this.rig.film(null, this.reducedMotion ? 0 : 2.4)
    this.player.cheer()
    this.chaser.arrive(this.player.position)
    this.events.onPlace(this.place)
  }

  setInputEnabled(enabled: boolean): void {
    this.input.setEnabled(enabled)
    if (enabled && this.battle) this.endBattle()
    if (!enabled) this.faceBoss()
  }

  setMove(x: number, y: number): void {
    this.input.setStick(x, y)
  }

  interact(): void {
    if (this.canAct && this.target) this.use(this.target)
  }

  travel(place: Place): void {
    if (!this.exists(place) || (samePlace(place, this.place) && !this.travelling)) return
    this.start()
    void this.go(place)
  }

  setTheme(theme: Theme): void {
    this.environment.setTheme(theme, !this.rendered)
  }

  async playBuild(courseId: string): Promise<void> {
    const lot = this.outdoors.lotOf(courseId)
    if (!lot) return
    this.start()
    if (this.place.kind !== 'outside') {
      this.trip++
      this.travelling = false
      this.enter(OUTSIDE)
    }
    const { house, plot, ruin } = lot
    this.staged = true
    this.setTarget(null)
    this.standBack(plot)
    this.film(house, plot, 3.6, 11)
    await playBuildSequence({ timeline: this.timeline, effects: this.effects, camera: this.rig, look: this.look }, ruin, house)
    this.player.cheer()
    this.rig.yaw = plot.yaw * 0.55
    this.endStaging()
  }

  playTaskDone(taskId: string): void {
    const task = this.store.findTask(taskId)?.task
    const note = this.stage instanceof WeekRoom ? this.stage.noteAt(taskId) : null
    const from = note?.position ?? this.player.position.clone().setY(this.player.position.y + 1.8)
    const facing = note?.facing ?? new Vector3(0, 0, 0)
    const count = clamp(Math.round((task?.coins ?? 10) / 2), 8, 18)
    this.effects.coinBurst(from, facing, count, this.stage.groundAt(from.x, from.z))
    this.effects.burst(from.x, from.y, from.z, 22, 5, TEAL)
    this.player.cheer()
  }

  playRoomCleared(roomId: string): void {
    const room = this.stage
    if (!(room instanceof WeekRoom) || this.place.kind !== 'room' || this.place.roomId !== roomId) return
    this.timeline.after(0.45, () => {
      if (this.stage !== room) return
      const { x, y, z } = room.chestPosition
      this.effects.coinBurst(new Vector3(x, y, z), new Vector3(0, 0, 0.6), 34, 0)
      this.effects.confettiBurst(x, 1.4, z, 110, 0)
      this.effects.burst(x, y + 0.4, z, 60, 7, AMBER)
      this.environment.flash.color.set(AMBER)
      this.environment.flash.position.set(x, 2, z)
      this.environment.flash.intensity = 60
      this.rig.shake(0.35)
      this.player.cheer()
    })
  }

  playBoss(bossId: string, action: BossAction): void {
    const arena = this.stage
    if (!(arena instanceof Arena) || this.place.kind !== 'floor' || this.store.findBoss(bossId)?.course.id !== this.place.courseId) return
    if (!arena.usables.some(({ target }) => target.kind === 'boss' && target.bossId === bossId)) return
    if (!this.input.enabled) this.beginBattle(arena)
    arena.react(action)
    const { root, height } = arena.monster
    const { x, z } = root.position
    const y = height * 0.5
    const flash = (color: string, power: number) => {
      this.environment.flash.color.set(color)
      this.environment.flash.position.set(x, y + 1, z + 3)
      this.environment.flash.intensity = power
    }
    if (action === 'hit') {
      this.effects.burst(x, y, z + arena.monster.radius * 0.8, 60, 9, '#fff0c0')
      this.effects.burst(x, y, z + arena.monster.radius * 0.8, 30, 6, TEAL)
      flash('#fff2d0', 34)
      this.rig.shake(0.4)
      this.player.cheer()
    } else if (action === 'attack') {
      this.timeline.after(0.16, () => {
        const at = this.player.position
        this.player.recoil()
        this.effects.burst(at.x, 1, at.z, 44, 7, EMBER)
        this.effects.puff(at.x, 0.1, at.z, 14, 4)
        flash(EMBER, 40)
        this.rig.shake(0.75)
      })
    } else if (action === 'defeated') {
      flash('#fff2d0', 55)
      this.rig.shake(0.7)
      this.effects.burst(x, y, z, 120, 11, AMBER)
      this.timeline.after(0.7, () => {
        this.effects.puff(x, 0.6, z, 34, 5, '#cfc3ea')
        this.effects.confettiBurst(x, y, z, 160, 0)
        this.effects.coinBurst(new Vector3(x, y, z + 1.5), new Vector3(0, 0, 1), 44, 0)
        this.player.cheer()
      })
    } else {
      flash(EMBER, 45)
      this.rig.shake(0.5)
      this.player.recoil()
    }
  }

  playGold(courseId: string): void {
    if (!this.store.course(courseId)) return
    if (this.place.kind === 'outside' && !this.travelling) {
      this.celebrate(courseId)
      return
    }
    const { x, y, z } = this.player.position
    this.effects.confettiBurst(x, y + 2, z, 160, y)
    this.goldWaiting = courseId
    this.goldDelay = 1.4
  }

  setChaser(chaser: Threat | null): void {
    this.chaser.set(chaser, this.player.position, this.started && this.stage === this.outdoors)
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.frameId)
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.unsubscribe()
    this.resizer.disconnect()
    this.input.dispose()
    this.timeline.flush()
    if (this.stage !== this.outdoors) this.look.release(this.stage.root)
    this.look.release(this.environment.scene)
    this.look.dispose()
    this.curtain.dispose()
    this.view.dispose()
  }

  /** Advances the simulation. Long frames are split so springs and collisions stay stable. */
  tick(seconds: number): void {
    const time = Math.min(seconds, 0.2)
    const steps = Math.max(1, Math.ceil(time / 0.034))
    for (let i = 0; i < steps; i++) this.step(time / steps)
  }

  render(): void {
    this.rendered = true
    this.view.render(this.environment.bloom)
  }

  private step(dt: number): void {
    this.look.time.value += dt
    this.timeline.update(dt)
    this.movement.update(dt, this.stage, this.canAct, this.battle && this.stage instanceof Arena ? this.stage.monster.root.position : null)
    if (!this.travelling && !this.staged && this.started) this.setTarget(this.nearest())
    this.aim()
    this.rig.update(dt, this.player.position, this.stage, this.look.time.value)
    this.stage.update(dt, this.player.position, this.rig.camera.position)
    if (this.stage instanceof Arena && this.stage.slammed) {
      this.stage.slammed = false
      this.rig.shake(0.55)
      this.player.recoil()
    }
    this.haunt(dt)
    this.environment.update(dt, this.started || this.stage !== this.outdoors ? this.player.position : this.introFocus(), this.stage.lamps)
    this.effects.update(dt, this.chest.copy(this.player.position).setY(this.player.position.y + 0.9))
    this.marker.update(dt)
    this.watchBattle(dt)
    this.watchGold(dt)
  }

  /** Moves the deadline that follows the student around outside. */
  private haunt(dt: number): void {
    const { chaser, player, outdoors } = this
    if (this.stage !== outdoors) {
      if (this.canAct) chaser.chase.idle(dt)
      return
    }
    chaser.hushed = this.staged
    const event = chaser.update(dt, player.position, this.rig.camera.position, this.canAct && !this.rig.filming, (x, z) => outdoors.groundAt(x, z))
    if (event === 'missed') this.effects.puff(chaser.chase.x, player.position.y + 0.1, chaser.chase.z, 16, 3)
    if (event !== 'caught' || !chaser.usable || chaser.usable.target.kind !== 'chaser') return
    const { x, y, z } = player.position
    player.recoil()
    this.effects.puff(x, y + 0.1, z, 16, 3)
    this.effects.burst(x, y + 1.2, z, 40, 6, AMBER)
    if (!this.reducedMotion) this.rig.shake(0.4)
    this.events.onCaught(chaser.usable.target.itemId)
  }

  private aim(): void {
    const view = this.target && isFacing(this.player, this.target) ? this.target.view : null
    const walking = Math.hypot(this.player.velocity.x, this.player.velocity.z) > 2
    if (view !== null) this.rig.suggestYaw(view)
    else if (this.stage.homeYaw !== null) this.rig.suggestYaw(this.stage.homeYaw)
    else if (walking && Math.abs(angleDelta(this.rig.yaw, this.player.heading + Math.PI)) < 2.1) this.rig.suggestYaw(this.player.heading + Math.PI)
    else this.rig.suggestYaw(null)
  }

  private get canAct(): boolean {
    return this.started && this.input.enabled && !this.travelling && !this.staged && !this.battle
  }

  /** Doors, ruins and notes come first. The chaser is only offered where nothing else is. */
  private nearest(): Usable | null {
    const best = nearest(this.player, this.stage.usables, this.target)
    const { usable } = this.chaser
    return best ?? (this.stage === this.outdoors && usable ? nearest(this.player, [usable], this.target) : null)
  }

  private setTarget(usable: Usable | null): void {
    if (usable === this.target) return
    this.target?.focus(false)
    this.target = usable
    usable?.focus(true)
    this.marker.point(usable)
    this.events.onTarget(usable?.target ?? null)
  }

  private tap(clientX: number, clientY: number): void {
    if (!this.canAct || this.rig.filming) return
    const { usable: chaser } = this.chaser
    const usables = chaser && this.stage === this.outdoors ? [...this.stage.usables, chaser] : this.stage.usables
    const found = tapped(clientX, clientY, this.view.renderer.domElement, this.rig.camera, usables)
    if (found) this.use(found)
  }

  private use(usable: Usable): void {
    const { target } = usable
    usable.nudge()
    if (target.kind === 'boss' && this.stage instanceof Arena) this.beginBattle(this.stage)
    this.events.onInteract(target)
    const next = this.destination(target)
    if (next) void this.go(next)
  }

  private destination(target: InteractTarget): Place | null {
    const { place } = this
    if (target.kind === 'house') {
      const ground = this.store.course(target.courseId)?.floors[0]
      return ground ? { kind: 'floor', courseId: target.courseId, floorId: ground.id } : null
    }
    if (place.kind === 'outside') return null
    const { courseId, floorId } = place
    if (target.kind === 'room') return { kind: 'room', courseId, floorId, roomId: target.roomId }
    if (target.kind === 'stairs') return { kind: 'floor', courseId, floorId: target.floorId }
    if (target.kind === 'exit') return place.kind === 'room' ? { kind: 'floor', courseId, floorId } : OUTSIDE
    return null
  }

  private exists(place: Place): boolean {
    if (place.kind === 'outside') return true
    const floor = this.store.course(place.courseId)?.floors.find((candidate) => candidate.id === place.floorId)
    if (!floor) return false
    return place.kind === 'floor' || (floor.kind === 'weeks' && floor.rooms.some((room) => room.id === place.roomId))
  }

  private async go(place: Place): Promise<void> {
    const trip = ++this.trip
    this.travelling = true
    this.setTarget(null)
    const eye = this.chest.copy(this.player.position).setY(this.player.position.y + 0.9).project(this.rig.camera)
    await this.curtain.close(clamp(eye.x * 0.5 + 0.5, 0.1, 0.9), clamp(0.5 - eye.y * 0.5, 0.1, 0.9))
    if (trip !== this.trip || this.disposed) return
    this.enter(place)
    this.render()
    await this.curtain.open()
    if (trip !== this.trip) return
    this.travelling = false
    if (!this.input.enabled) this.faceBoss()
  }

  private enter(place: Place): void {
    const from = this.place
    this.battle = false
    this.setTarget(null)
    this.timeline.flush()
    this.staged = false
    if (this.stage !== this.outdoors) this.look.release(this.stage.root)
    this.place = place
    this.stage = this.buildStage(place)
    this.outdoors.root.visible = this.stage === this.outdoors
    if (this.stage !== this.outdoors) this.environment.scene.add(this.stage.root)
    this.arrive(from)
    this.events.onPlace(place)
  }

  /** Hangs the new notes without moving the student. An exam floor only waits for its next visit. */
  private rebuild(courseId: string): void {
    if (this.travelling || this.place.kind === 'outside' || this.place.courseId !== courseId || this.stage instanceof Arena) return
    this.setTarget(null)
    this.timeline.flush()
    this.look.release(this.stage.root)
    this.stage = this.buildStage(this.place)
    this.environment.scene.add(this.stage.root)
    this.environment.setSetting(this.stage.setting)
    this.stage.confine(this.player.position, PLAYER_RADIUS)
  }

  private buildStage(place: Place): Stage {
    if (place.kind === 'outside') return this.outdoors
    const course = this.store.course(place.courseId)!
    const floor = course.floors.find((candidate) => candidate.id === place.floorId)!
    if (floor.kind === 'exam') return new Arena(this.look, this.store, course, floor, this.effects)
    if (place.kind === 'floor') return new Hall(this.look, this.store, course, floor)
    return new WeekRoom(this.look, this.store, course, floor.rooms.find((room) => room.id === place.roomId)!)
  }

  private arrive(from: Place | null): void {
    const spot = this.stage.spawn(from)
    const y = this.stage.groundAt(spot.x, spot.z)
    this.player.place(spot.x, y, spot.z, spot.heading)
    this.rig.snap({ x: spot.x, y, z: spot.z }, spot.yaw, this.stage.pitch)
    if (this.stage === this.outdoors) this.chaser.arrive(this.player.position)
    this.movement.reset(spot.yaw)
    this.environment.setSetting(this.stage.setting)
    this.rig.setInset(this.stage.setting === 'outside' ? 0 : HUD_HEIGHT)
    this.step(0)
  }

  private refresh(change: Change): void {
    this.outdoors.refresh(change)
    if (this.stage !== this.outdoors) this.stage.refresh(change)
    if (change.kind === 'course-edited') this.rebuild(change.courseId)
    if (change.kind === 'task-toggled' && !change.done && this.goldWaiting === this.store.findTask(change.taskId)?.course.id) this.goldWaiting = null
  }

  /** A panel over an exam floor keeps the monster in view, so a quiz always has its opponent. */
  private faceBoss(): void {
    if (!(this.stage instanceof Arena) || this.battle || this.travelling || !this.started) return
    const arena = this.stage
    this.battle = true
    this.battleIdle = 0
    this.rig.film((out) => arena.battleShot(out, this.rig.camera.aspect), this.reducedMotion ? 0 : 0.9)
  }

  private beginBattle(arena: Arena): void {
    this.faceBoss()
    arena.monster.practise(true)
    const { x, z } = arena.battleSpot
    if (this.player.position.z < z - 0.4 || Math.hypot(this.player.position.x - x, this.player.position.z - z) > 3) this.player.place(x, 0, z, Math.PI)
  }

  private endBattle(): void {
    this.battle = false
    if (this.stage instanceof Arena) this.stage.monster.practise(false)
    this.rig.yaw = 0
    this.rig.film(null, this.reducedMotion ? 0 : 0.9)
  }

  /** Nobody opened a quiz, so give the camera back. */
  private watchBattle(dt: number): void {
    if (!this.battle || !this.input.enabled) {
      this.battleIdle = 0
      return
    }
    this.battleIdle += dt
    if (this.battleIdle > 1.2) this.endBattle()
  }

  private watchGold(dt: number): void {
    if (!this.goldWaiting || this.travelling || this.staged) return
    if (this.place.kind === 'outside') {
      const courseId = this.goldWaiting
      this.goldWaiting = null
      this.celebrate(courseId)
      return
    }
    if (!this.input.enabled) return
    this.goldDelay -= dt
    if (this.goldDelay <= 0) void this.go(OUTSIDE)
  }

  private celebrate(courseId: string): void {
    const lot = this.outdoors.lotOf(courseId)
    if (!lot) return
    const { house, plot } = lot
    this.staged = true
    this.setTarget(null)
    this.standBack(plot)
    this.film(house, plot, GOLD_SECONDS, 17)
    const { x, y, z } = house.root.position
    const top = y + house.height
    this.timeline.after(0.5, () => {
      house.setGold()
      house.jump()
      this.rig.shake(0.4)
      this.effects.burst(x, y + house.height * 0.5, z, 160, 12, AMBER)
      this.effects.confettiBurst(x, top, z, 150, y)
      this.effects.coinBurst(new Vector3(x, top, z), new Vector3(0, 0, 0), 50, y)
    })
    const shells = this.reducedMotion ? 3 : 11
    for (let i = 0; i < shells; i++)
      this.timeline.after(0.8 + (i / shells) * (GOLD_SECONDS - 1.2), () => {
        const angle = i * 2.4
        this.effects.firework(x + Math.cos(angle) * 8, top - 0.5 + (i % 3) * 1.7, z + Math.sin(angle) * 7)
        if (i % 3 === 0) house.nudge()
      })
    for (let i = 0; i < 3; i++) this.timeline.after(1 + i * 0.9, () => this.player.cheer())
    this.timeline.after(GOLD_SECONDS, () => {
      this.rig.yaw = plot.yaw * 0.55
      this.endStaging()
    })
  }

  private endStaging(): void {
    if (!this.staged) return
    this.staged = false
    this.movement.align()
    this.rig.film(null, this.reducedMotion ? 0 : 1.2)
  }

  private standBack(plot: Plot): void {
    const x = plot.front.x + Math.sin(plot.yaw) * 1.6
    const z = plot.front.z + Math.cos(plot.yaw) * 1.6
    this.player.place(x, this.stage.groundAt(x, z), z, plot.yaw + Math.PI)
  }

  /** A slow arc in front of a house, low enough to make it tower. */
  private film(house: House, plot: Plot, seconds: number, distance: number): void {
    const begin = this.look.time.value
    const base = house.root.position
    this.rig.film((out) => {
      const t = this.reducedMotion ? 0.5 : clamp((this.look.time.value - begin) / seconds, 0, 1)
      const angle = plot.yaw + Math.sign(plot.yaw) * (0.42 * t - 0.08)
      const away = distance + house.height * 0.62 - t * 1.4
      out.position.set(base.x + Math.sin(angle) * away, base.y + 2.4 + t * 1.6, base.z + Math.cos(angle) * away)
      out.position.y = Math.max(out.position.y, this.outdoors.groundAt(out.position.x, out.position.z) + 0.8)
      out.look.set(base.x, base.y + house.height * 0.49, base.z)
    }, this.reducedMotion ? 0 : 0.7)
  }

  private introZ(): number {
    const t = this.reducedMotion ? 0 : (1 - Math.cos(this.look.time.value * 0.055)) / 2
    return 13 - t * 82
  }

  private introFocus(): Vector3 {
    const z = this.introZ() - 14
    return this.chest.set(pathX(z), 0, z).clone()
  }

  private introShot(out: Pose): void {
    const time = this.reducedMotion ? 0 : this.look.time.value
    const z = this.introZ()
    const x = pathX(z) + Math.sin(time * 0.13) * 2.4
    out.position.set(x, Math.max(4.4 + Math.sin(time * 0.17) * 0.7, groundHeight(x, z, []) + 2), z)
    out.look.set(pathX(z - 18) + Math.sin(time * 0.09) * 3, 3.4, z - 18)
  }

  private setQuality(quality: Quality, shadow: number): void {
    this.environment.setShadowSize(shadow)
    this.outdoors.thin(quality === 'low')
    if (this.view) this.resize()
  }

  private resize(): void {
    const { width, height } = this.view.resize()
    this.rig.resize(width, height)
    this.effects.setPointScale(this.view.pointScale)
    if (this.rendered && !this.options.manual) this.render()
  }

  private readonly onVisibility = (): void => {
    if (document.hidden) {
      cancelAnimationFrame(this.frameId)
      this.frameId = 0
      this.input.setEnabled(this.input.enabled)
    } else this.resume()
  }

  private resume(): void {
    if (this.options.manual || this.frameId || this.disposed || document.hidden) return
    this.lastTime = performance.now()
    this.view.pause()
    const loop = (now: number) => {
      this.frameId = requestAnimationFrame(loop)
      const seconds = Math.max(0, now - this.lastTime) / 1000
      this.lastTime = now
      this.tick(seconds)
      this.render()
      this.view.watch(seconds)
    }
    this.frameId = requestAnimationFrame(loop)
  }
}

function samePlace(a: Place, b: Place): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}
