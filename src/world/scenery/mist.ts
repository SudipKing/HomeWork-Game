import { Color, Group, Sprite, SpriteMaterial } from 'three'
import { PATH_END, PATH_START, pathX } from '../layout'
import type { Look } from '../look'
import { Random } from '../math'

const MIST = new Color('#9a93d8')

export function mistBanks(look: Look): { group: Group; update: (night: number, color: Color) => void } {
  const group = new Group()
  const random = new Random(17)
  const material = new SpriteMaterial({ map: look.glowMap, transparent: true, depthWrite: false, opacity: 0.2, fog: false })
  for (let i = 0; i < 14; i++) {
    const sprite = new Sprite(material)
    const z = random.range(PATH_END - 8, PATH_START - 8)
    const side = random.next() < 0.5 ? -1 : 1
    sprite.position.set(pathX(z) + side * random.range(14, 28), random.range(0.5, 2), z)
    sprite.scale.set(random.range(18, 30), random.range(4, 7), 1)
    group.add(sprite)
  }
  return {
    group,
    update(night, color) {
      material.color.copy(color).lerp(MIST, 0.5)
      material.opacity = 0.1 + night * 0.16
    },
  }
}
