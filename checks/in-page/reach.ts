import { begin, go, inside, placesOf } from './world'

const RADIUS = 0.38
const INSIDE_STEP = 0.12
const OUTSIDE_STEP = 0.25
/** Several times more than the valley, the largest place, has. */
const MOST_SPOTS = 250_000

/** Walks everywhere a student can get to, in every place, and lists what is blocked or cannot be used. */
export async function checkReach(): Promise<{ places: number; problems: string[] }> {
  const { world, store } = begin()
  const problems: string[] = []
  let places = 0

  const fits = (x: number, z: number): boolean => {
    const point = { x, z }
    return world.stage.confine(point, RADIUS) && Math.hypot(point.x - x, point.z - z) < 1e-3
  }

  const check = (name: string, step: number): void => {
    places++
    const { x: startX, z: startZ } = world.player.position
    if (!fits(startX, startZ)) problems.push(`${name}: you arrive inside something`)
    const seen = new Set(['0,0'])
    const queue = [[0, 0]]
    const spots: [number, number][] = []
    while (queue.length > 0) {
      const [i, j] = queue.pop()!
      spots.push([startX + i * step, startZ + j * step])
      if (spots.length > MOST_SPOTS) throw new Error(`${name}: you can walk out through the walls`)
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        const key = `${a},${b}`
        if (seen.has(key)) continue
        seen.add(key)
        if (fits(startX + a * step, startZ + b * step)) queue.push([a, b])
      }
    }
    if (spots.length < 60) problems.push(`${name}: only ${spots.length} spots to stand on`)
    for (const usable of world.stage.usables) {
      const works = spots.some(([x, z]) => {
        if (Math.hypot(x - usable.x, z - usable.z) > usable.reach) return false
        world.player.position.set(x, 0, z)
        world.player.heading = Math.atan2(usable.mark.x - x, usable.mark.z - z)
        world.target = null
        return world.nearest() === usable
      })
      if (!works) problems.push(`${name}: cannot use ${JSON.stringify(usable.target)}`)
    }
    world.player.position.set(startX, 0, startZ)
  }

  check('outside', OUTSIDE_STEP)
  for (const course of store.courses) {
    for (const place of placesOf(course)) {
      const name = `${course.code} ${JSON.stringify(place)}`
      if (!(await go(place))) problems.push(`${name}: never arrived`)
      check(name, INSIDE_STEP)
      if (place.kind !== 'room') continue
      await go({ kind: 'floor', courseId: place.courseId, floorId: place.floorId })
      if (!fits(world.player.position.x, world.player.position.z)) problems.push(`${name}: blocked when leaving`)
    }
    await go({ kind: 'outside' })
    if (!fits(world.player.position.x, world.player.position.z)) problems.push(`${course.code}: blocked when stepping outside`)
  }
  return { places, problems }
}

/** Goes in and out many times. The counts must not grow, or a long session would slow down and crash. */
export async function countAfterTrips(rounds: number): Promise<{ geometries: number; textures: number }[]> {
  const { world, store } = begin()
  const places = placesOf(store.courses[0]).slice(0, 2)
  const counts: { geometries: number; textures: number }[] = []
  for (let round = 0; round < rounds; round++) {
    for (const place of places) await go(place)
    await go({ kind: 'outside' })
    world.render()
    const { geometries, textures } = world.view.renderer.info.memory
    counts.push({ geometries, textures })
  }
  return counts
}

/** Draws one frame and counts its colors, so a black or blank picture is noticed. */
export function colorsOnScreen(): number {
  const { world } = inside()
  world.render()
  const small = document.createElement('canvas')
  small.width = small.height = 64
  const brush = small.getContext('2d')!
  brush.drawImage(world.view.renderer.domElement, 0, 0, 64, 64)
  const { data } = brush.getImageData(0, 0, 64, 64)
  const colors = new Set<number>()
  for (let i = 0; i < data.length; i += 4) colors.add(((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3))
  return colors.size
}

/** Milliseconds of thinking per frame, without drawing, because drawing speed depends on the machine. */
export function thinkingTime(): number {
  const { world } = inside()
  const start = performance.now()
  for (let i = 0; i < 600; i++) world.tick(1 / 60)
  return (performance.now() - start) / 600
}
