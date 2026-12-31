import { describe, expect, it } from 'vitest'
import { AWAY, bodyRadius, Chase, chaseSpeed, COOLDOWN, DOORSTEP, type Ground, TOP_SPEED } from './chase'
import { pathX, plotAt } from './layout'
import { box } from './physics/shapes'
import { Solids } from './physics/solids'

const WALK = 6.2
const DT = 1 / 60
const plots = Array.from({ length: 6 }, (_, i) => plotAt(i))
const ground: Ground = {
  doorsteps: plots.map((plot) => plot.front),
  solids: new Solids(plots.map((plot) => box(plot.x, plot.z, 7, 6.2, plot.yaw))),
}
/** On the path, far from any door. */
const openZ = -17.5
const open = { x: pathX(openZ), z: openZ }

function chaser(threat: number, mood: 'sleepy' | 'awake' | 'hunting' | 'furious', calm = false): Chase {
  const chase = new Chase(ground, calm)
  chase.threat = threat
  chase.mood = mood
  chase.place(open)
  return chase
}

function run(chase: Chase, seconds: number, prey: { x: number; z: number; fair: boolean }, each?: (time: number) => void): number {
  let caught = 0
  for (let time = 0; time < seconds; time += DT) {
    each?.(time)
    if (chase.update(DT, prey) === 'caught') caught++
  }
  return caught
}

describe('Chase', () => {
  it('catches a student who stands still, once, then keeps its distance and its peace', () => {
    for (const calm of [false, true]) {
      const chase = chaser(0.8, 'hunting', calm)
      expect(run(chase, 25, { ...open, fair: true })).toBe(1)
      expect(COOLDOWN).toBeGreaterThanOrEqual(45)
      expect(run(chase, 25, { ...open, fair: true })).toBe(0)
      expect(Math.hypot(chase.x - open.x, chase.z - open.z)).toBeGreaterThan(5)
    }
  })

  it('may hunt again only after the cooldown and after getting away', () => {
    const chase = chaser(1, 'furious')
    const times: number[] = []
    for (let time = 0; time < 200; time += DT) if (chase.update(DT, { ...open, fair: true }) === 'caught') times.push(time)
    expect(times.length).toBeGreaterThan(1)
    for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBeGreaterThan(45)
    expect(AWAY).toBeGreaterThan(8)
  })

  it('walks into view before it pounces', () => {
    for (const view of [{ x: 0, z: 1 }, { x: 0, z: -1 }, { x: 0.6, z: 0.8 }]) {
      const chase = chaser(0.8, 'hunting')
      const prey = { ...open, fair: true, view }
      for (let i = 0; i < 60 * 60 && chase.state !== 'crouch'; i++) chase.update(DT, prey)
      expect(chase.state).toBe('crouch')
      expect((chase.x - open.x) * view.x + (chase.z - open.z) * view.z).toBeGreaterThan(0)
    }
  })

  it('never catches while asleep or while the student is safe', () => {
    expect(run(chaser(1, 'sleepy'), 90, { ...open, fair: true })).toBe(0)
    expect(run(chaser(1, 'furious'), 90, { ...open, fair: false })).toBe(0)
  })

  it('gives up mid-pounce when a panel opens', () => {
    const chase = chaser(0.8, 'hunting')
    const prey = { ...open, fair: true }
    for (let i = 0; i < 60 * 40 && chase.state !== 'leap'; i++) chase.update(DT, prey)
    expect(chase.state).toBe('leap')
    prey.fair = false
    expect(run(chase, 5, prey)).toBe(0)
  })

  it('is always slower than walking, and walking away is enough', () => {
    for (const mood of ['sleepy', 'awake', 'hunting', 'furious'] as const) for (const threat of [0, 0.5, 1, 7]) expect(chaseSpeed(threat, mood)).toBeLessThan(WALK)
    expect(TOP_SPEED).toBeLessThan(WALK)
    const chase = chaser(1, 'furious')
    const prey = { x: pathX(8), z: 8, fair: true }
    expect(run(chase, 17, prey, () => {
      prey.z -= WALK * DT
      prey.x = pathX(prey.z)
    })).toBe(0)
  })

  it('stays off every doorstep, so doors and ruins are safe and reachable', () => {
    for (const plot of plots) {
      const chase = chaser(1, 'furious')
      const prey = { ...plot.front, fair: true }
      chase.place(prey)
      expect(run(chase, 60, prey, () => {
        for (const step of ground.doorsteps) expect(Math.hypot(chase.x - step.x, chase.z - step.z)).toBeGreaterThan(DOORSTEP)
      })).toBe(0)
    }
  })

  it('rests beside the path, not on it', () => {
    for (const threat of [0, 0.5, 1]) {
      const chase = chaser(threat, 'sleepy')
      for (let z = 5; z > -100; z -= 9) {
        run(chase, 20, { x: pathX(z), z, fair: true })
        if (chase.speed < 0.05) expect(Math.abs(chase.x - pathX(chase.z))).toBeGreaterThan(bodyRadius(threat) + 1)
      }
    }
  })

  it('moves smoothly from step to step', () => {
    const chase = chaser(1, 'furious')
    let [x, z] = [chase.x, chase.z]
    run(chase, 60, { ...open, fair: true }, () => {
      expect(Math.hypot(chase.x - x, chase.z - z)).toBeLessThan(0.45)
      ;[x, z] = [chase.x, chase.z]
    })
  })
})
