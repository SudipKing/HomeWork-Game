import type { Place } from '../../src/contract/world'
import type { Preview } from '../../src/world/preview'

/** The checks look inside the world, past what is public. */
export interface Inside {
  world: any
  store: Preview['store']
  courses: Preview['courses']
  chase: Preview['chase']
  step: Preview['step']
}

export function inside(): Inside {
  return (window as unknown as { preview: Inside }).preview
}

const turn = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

/** Lets travel finish at once, because the curtain is only decoration. */
export function begin(): Inside {
  const page = inside()
  page.world.curtain.close = async () => {}
  page.world.curtain.open = async () => {}
  page.world.start()
  page.step(0.2)
  return page
}

export async function go(place: Place): Promise<boolean> {
  const { world } = inside()
  world.travel(place)
  await turn()
  await turn()
  world.tick(0.1)
  return JSON.stringify(world.place) === JSON.stringify(place)
}

export function placesOf(course: Preview['courses'][number]): Place[] {
  return course.floors.flatMap((floor): Place[] => [
    { kind: 'floor', courseId: course.id, floorId: floor.id },
    ...(floor.kind === 'weeks' ? floor.rooms.map((room): Place => ({ kind: 'room', courseId: course.id, floorId: floor.id, roomId: room.id })) : []),
  ])
}

export { turn }
