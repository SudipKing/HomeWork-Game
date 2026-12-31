import { type Camera, type Object3D, Raycaster, Vector2 } from 'three'
import type { Player } from './player'
import type { Usable } from './stage'

const TAP_REACH = 60
const raycaster = new Raycaster()

/** The thing in reach that the player most likely means. `current` gets a small bonus so the choice does not flicker. */
export function nearest(player: Player, usables: readonly Usable[], current: Usable | null): Usable | null {
  const { position, heading } = player
  let best: Usable | null = null
  let bestScore = Infinity
  for (const usable of usables) {
    const dx = usable.x - position.x
    const dz = usable.z - position.z
    const distance = Math.hypot(dx, dz)
    if (distance > usable.reach + (usable === current ? 0.3 : 0)) continue
    const ahead = distance < 0.01 ? 1 : (dx * Math.sin(heading) + dz * Math.cos(heading)) / distance
    if (ahead < -0.2 && distance > 0.9) continue
    const score = distance - ahead * 0.45 - (usable === current ? 0.25 : 0)
    if (score >= bestScore) continue
    best = usable
    bestScore = score
  }
  return best
}

/** The thing drawn under a tap or click. */
export function tapped(clientX: number, clientY: number, canvas: HTMLElement, camera: Camera, usables: readonly Usable[]): Usable | null {
  const area = canvas.getBoundingClientRect()
  raycaster.setFromCamera(new Vector2(((clientX - area.left) / area.width) * 2 - 1, 1 - ((clientY - area.top) / area.height) * 2), camera)
  let best: Usable | null = null
  let closest = TAP_REACH
  for (const usable of usables) {
    if (!isShown(usable.hit)) continue
    const hit = raycaster.intersectObject(usable.hit, true)[0]
    if (!hit || hit.distance >= closest) continue
    closest = hit.distance
    best = usable
  }
  return best
}

export function isFacing(player: Player, { mark }: Usable): boolean {
  const { position, heading } = player
  const dx = mark.x - position.x
  const dz = mark.z - position.z
  return dx * Math.sin(heading) + dz * Math.cos(heading) > 0.35 * Math.hypot(dx, dz)
}

function isShown(object: Object3D): boolean {
  for (let at: Object3D | null = object; at; at = at.parent) if (!at.visible) return false
  return true
}
