import { Group } from 'three'
import { Kit } from './kit'
import type { Look } from './look'
import { damp, Spring } from './math'
import { AMBER } from './palette'
import type { Usable } from './stage'

/** The floating arrow over whatever the student can use right now. */
export class Marker {
  readonly root = new Group()
  private readonly size = new Spring(0, 220, 14)
  private shown: Usable | null = null

  constructor(private readonly look: Look) {
    const arrow = new Kit().cone(0.17, 0.3, '#ffffff', { rx: Math.PI }, 4).mesh(look.glow(AMBER))
    arrow.castShadow = false
    this.root.add(arrow, look.halo('#ffa040', 0.95))
  }

  point(usable: Usable | null): void {
    if (usable && !this.shown) this.root.position.copy(usable.mark)
    if (usable && usable !== this.shown) this.size.kick(5)
    this.shown = usable
    this.size.target = usable ? 1 : 0
  }

  update(dt: number): void {
    const time = this.look.time.value
    const size = Math.max(0, this.size.update(dt))
    this.root.visible = size > 0.02
    this.root.scale.setScalar(Math.max(0.001, size))
    this.root.rotation.y = time * 2.2
    if (!this.shown) return
    const { mark } = this.shown
    this.root.position.x = damp(this.root.position.x, mark.x, 14, dt)
    this.root.position.y = damp(this.root.position.y, mark.y + Math.sin(time * 4) * 0.08, 14, dt)
    this.root.position.z = damp(this.root.position.z, mark.z, 14, dt)
  }
}
