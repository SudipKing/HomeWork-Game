import { Color, Matrix4, Quaternion, Vector3 } from 'three'
import type { CameraRig } from './camera'
import type { Effects } from './effects'
import type { House } from './buildings/house'
import type { Look } from './look'
import { clamp, ease, lerp, Random, TAU } from './math'
import type { Ruin } from './buildings/ruin'
import type { Timeline } from './timeline'

const LIFT_END = 0.75
const WALLS_END = 2.05
const ROOF_START = 1.95
const ROOF_LAND = 2.45
const LIGHTS_START = 2.65

const TIMBER = new Color('#a5683c')

interface Flight {
  from: Vector3
  to: Vector3
  turn: Quaternion
  scale: Vector3
  leave: number
  arrive: number
  spin: number
  hover: number
  /** Some stones stretch into timber on the way. */
  beam: boolean
}

/** The ruin's own bricks lift off, spiral in and become the walls, one storey at a time. */
export async function playBuildSequence(tools: { timeline: Timeline; effects: Effects; camera: CameraRig; look: Look }, ruin: Ruin, house: House): Promise<void> {
  const { timeline, effects, camera } = tools
  const random = new Random(house.course.plot + 5)
  const storeys = Math.max(1, house.storeyCount)
  const popAt = (storey: number) => lerp(LIFT_END + 0.35, WALLS_END, storeys === 1 ? 1 : storey / (storeys - 1))
  const world = new Vector3()

  house.hideAll()
  ruin.root.visible = true
  ruin.clear(0)
  const flights = ruin.bricks.map((brick, i): Flight => {
    const storey = Math.min(storeys - 1, Math.floor((i / ruin.bricks.length) * storeys))
    const to = house.storeyCount > 0 ? house.brickGoal(storey, random, new Vector3()) : new Vector3(0, 1, 0)
    const arrive = popAt(storey) + random.range(-0.16, 0.05)
    return { from: brick.position, to, turn: brick.rotation, scale: brick.scale, leave: random.range(0.12, 0.5), arrive, spin: random.range(3, 7), hover: random.range(0.8, 3.4), beam: i % 6 === 0 }
  })

  flights.forEach((brick, i) => brick.beam && ruin.stones.setColorAt(i, TIMBER))
  if (ruin.stones.instanceColor) ruin.stones.instanceColor.needsUpdate = true

  const matrix = new Matrix4()
  const position = new Vector3()
  const spin = new Quaternion()
  const size = new Vector3()
  const up = new Vector3(0.3, 1, 0.15).normalize()
  const total = WALLS_END + 0.3
  const flight = timeline.run(total, (t) => {
    const time = t * total
    ruin.clear(clamp((time - 0.2) / 0.6, 0, 1))
    flights.forEach((brick, i) => {
      const lift = ease.out(clamp((time - brick.leave) / 0.55, 0, 1))
      const travel = clamp((time - brick.leave - 0.35) / Math.max(0.2, brick.arrive - brick.leave - 0.35), 0, 1)
      const glide = ease.inOut(travel)
      const swirl = Math.sin(travel * Math.PI) * 4.2
      const angle = Math.atan2(brick.from.z, brick.from.x) + travel * brick.spin
      position.lerpVectors(brick.from, brick.to, glide)
      position.x += Math.cos(angle) * swirl
      position.z += Math.sin(angle) * swirl
      position.y += lift * brick.hover * (1 - glide) + Math.sin(travel * Math.PI) * 1.4
      if (time < brick.leave) position.x += Math.sin(time * 70 + i) * 0.03
      spin.setFromAxisAngle(up, lift * 0.8 + glide * TAU * 1.5).multiply(brick.turn)
      size.copy(brick.scale)
      if (brick.beam) size.set(lerp(size.x, 2.7, lift), lerp(size.y, 0.55, lift), lerp(size.z, 0.5, lift))
      size.multiplyScalar(travel >= 1 ? 0 : 1 - Math.max(0, travel - 0.9) * 4)
      ruin.stones.setMatrixAt(i, matrix.compose(position, spin, size))
    })
    ruin.stones.instanceMatrix.needsUpdate = true
    const sample = flights[Math.floor(Math.random() * flights.length)]
    if (sample && time > 0.4) {
      const angle = Math.random() * TAU
      ruin.root.localToWorld(world.set(Math.cos(angle) * 4.6, 1 + time * 3 * Math.random(), Math.sin(angle) * 4.6))
      effects.trail(world.x, world.y, world.z, '#ffc26a')
    }
  })

  const { x, y, z } = house.root.position
  camera.shake(0.45)
  effects.puff(x, y + 0.3, z, 26, 3.6)
  timeline.after(0.45, () => effects.puff(x, y + 0.5, z, 18, 4.4))
  for (let storey = 0; storey < storeys && house.storeyCount > 0; storey++)
    timeline.after(popAt(storey), () => {
      house.raise(storey)
      camera.shake(0.22)
      const height = y + house.restingHeight(storey)
      effects.puff(x, height, z, 14, 4.6)
      effects.burst(x, height + 1.2, z, 24, 7, '#ffc26a')
    })
  const roof = timeline.run(ROOF_LAND - ROOF_START, (t) => house.dropRoof(1 - ease.in(t)), ROOF_START)
  timeline.after(ROOF_LAND, () => {
    house.landRoof()
    camera.shake(0.6)
    effects.puff(x, y + house.height - 3, z, 20, 4.5)
    effects.puff(x, y + 0.2, z, 24, 5.4)
  })
  for (let storey = 0; storey < house.storeyCount; storey++) timeline.after(LIGHTS_START + storey * 0.13, () => house.light(storey))
  timeline.after(LIGHTS_START + 0.3, () => {
    house.showSign()
    effects.burst(x, y + house.height, z, 60, 9, '#ffd27a')
    effects.confettiBurst(x, y + house.height, z, 60, y)
  })
  await Promise.all([flight, roof, timeline.run(0, () => undefined, 3.35)])
  ruin.root.visible = false
}
