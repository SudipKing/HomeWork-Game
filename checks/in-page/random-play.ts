import type { ChaserMood } from '../../src/contract/plan'
import type { Place } from '../../src/contract/world'
import { Random } from '../../src/world/math'
import { rooms } from '../../src/state/store'
import { begin, go, placesOf, turn } from './world'

const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ArrowUp', 'ArrowLeft']
const MOODS: ChaserMood[] = ['sleepy', 'awake', 'hunting', 'furious']

export interface PlayReport {
  /** What went wrong, with how often and where first. */
  problems: Record<string, string>
  places: number
  walksAtTheEnd: boolean
}

/** Presses everything in a random but repeatable order, and checks after every frame that nothing has gone wrong. */
export async function randomPlay(seed: number, actions: number): Promise<PlayReport> {
  const { world, store, courses, chase } = begin()
  const random = new Random(seed)
  const count = new Map<string, number>()
  const first = new Map<string, string>()
  const visited = new Set<string>()
  let ticks = 0
  let onGround = 0
  let added = 0

  const complain = (what: string, detail: string): void => {
    count.set(what, (count.get(what) ?? 0) + 1)
    if (!first.has(what)) first.set(what, detail)
  }
  const everywhere = (): Place[] => [{ kind: 'outside' }, ...store.courses.flatMap(placesOf)]
  const tasks = () => store.courses.flatMap((course) => rooms(course).flatMap((room) => room.tasks))
  const bosses = () => store.courses.flatMap((course) => course.floors.flatMap((floor) => (floor.kind === 'exam' ? [floor.boss] : [])))

  const walk: (() => void)[] = [
    () => {
      const key = random.pick(KEYS)
      if (!world.input.keys.delete(key)) world.input.keys.add(key)
    },
    () => world.setMove(random.range(-2, 2), random.range(-2, 2)),
    () => { world.input.keys.clear(); world.setMove(0, 0) },
    () => world.canAct && world.player.hop(),
    () => world.interact(),
    () => world.canAct && world.rig.orbit(random.range(-300, 300), random.range(-200, 200)),
  ]
  const other: (() => void)[] = [
    () => world.tap(random.range(0, innerWidth), random.range(0, innerHeight)),
    () => world.rig.zoomBy(Math.exp(random.range(-1, 1))),
    () => world.travel(random.pick(everywhere())),
    () => { world.travel(random.pick(everywhere())); world.travel(random.pick(everywhere())) },
    () => { world.travel({ kind: 'floor', courseId: 'gone', floorId: 'gone' }); world.playBoss('gone', 'hit'); world.playGold('gone') },
    () => { const task = tasks()[Math.floor(random.next() * tasks().length)]; if (task) store.setDone(task.id, !store.isDone(task.id)) },
    () => { const task = tasks()[Math.floor(random.next() * tasks().length)]; if (task) store.setDate(task.id, random.pick(['2026-01-01', '2027-06-01', null])) },
    () => { const task = tasks()[Math.floor(random.next() * tasks().length)]; if (task && random.next() < 0.3) store.removeTask(task.id) },
    () => { if (added++ < 30) store.addTasks(random.pick(store.courses).id, [{ id: 'x', title: 'Extra '.repeat(20), kind: 'homework', week: Math.floor(random.range(-5, 40)), due: null, minutes: 30, details: '' }]) },
    () => { const boss = bosses()[Math.floor(random.next() * bosses().length)]; if (boss) { world.playBoss(boss.id, random.pick(['hit', 'attack', 'defeated', 'victorious'])); if (random.next() < 0.1) store.defeatBoss(boss.id) } },
    () => { world.setInputEnabled(false); world.tick(0.1); world.setInputEnabled(true) },
    () => chase(random.next(), random.pick(MOODS)),
    () => world.setTheme(random.pick(['light', 'dark'])),
    () => {
      const next = courses.find((course) => !store.course(course.id))
      if (!next || random.next() > 0.2) return
      store.addCourse(next)
      void world.playBuild(next.id)
    },
  ]

  const inspect = (): void => {
    const { position, velocity, feet, heading } = world.player
    const camera = world.rig.camera.position
    const at = `seed ${seed}, frame ${ticks}, ${JSON.stringify(world.place)}, ${[position.x, position.y, position.z].map((value: number) => value.toFixed(2)).join(' ')}`
    if (![position.x, position.y, position.z, camera.x, camera.y, camera.z, heading, world.chaser.chase.x].every(Number.isFinite)) complain('a position is not a number', at)
    if (Math.abs(position.y - world.stage.groundAt(position.x, position.z)) > 1.2) complain('the player left the ground', at)
    if (feet < 0 || feet > 1.3) complain('a hop went too high or too low', at)
    if (Math.hypot(velocity.x, velocity.z) > 9.7) complain('the player moved too fast', at)
    if (camera.y < world.stage.groundAt(camera.x, camera.z) + 0.2) complain('the camera went underground', at)
    onGround = feet === 0 ? onGround + 1 : 0
    if (onGround <= 2) return
    const point = { x: position.x, z: position.z }
    if (!world.stage.confine(point, 0.38) || Math.hypot(point.x - position.x, point.z - position.z) > 2e-3) complain('the player stood inside something', at)
  }

  for (let n = 0; n < actions; n++) {
    random.pick(random.next() < 0.75 ? walk : other)()
    const frames = Math.floor(random.range(1, 20))
    for (let i = 0; i < frames; i++) {
      // Now and then a frame takes far too long, as on a slow phone.
      world.tick(random.next() < 0.05 ? random.range(0, 3) : 1 / 60)
      ticks++
      inspect()
    }
    visited.add(JSON.stringify(world.place))
    await turn()
  }

  // Whatever happened, the game must still be playable afterwards.
  // The last action may have opened a monster's panel, which stops walking until it is closed.
  world.setInputEnabled(true)
  world.input.keys.clear()
  world.setMove(0, 0)
  await turn()
  for (let i = 0; i < 600; i++) world.tick(1 / 30)
  await turn()
  await go({ kind: 'outside' })
  for (let i = 0; i < 600; i++) world.tick(1 / 30)
  await turn()
  world.player.place(0, 0, 2, Math.PI)
  world.input.keys.add('KeyW')
  for (let i = 0; i < 60; i++) world.tick(1 / 60)
  world.input.keys.clear()
  return {
    problems: Object.fromEntries([...first].map(([what, detail]) => [what, `${count.get(what)} times, first at ${detail}`])),
    places: visited.size,
    walksAtTheEnd: Math.hypot(world.player.position.x, world.player.position.z - 2) > 1,
  }
}
