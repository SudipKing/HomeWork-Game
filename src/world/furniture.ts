import { Group, type Material } from 'three'
import { Kit } from './kit'
import type { Look } from './look'
import { Random, Spring, TAU } from './math'
import { AMBER, TEAL, WOOD, WOOD_DARK } from './palette'

const BOOKS = ['#c2553f', '#3d7f8c', '#d9a441', '#6b5a9e', '#4d8a5f', '#a34a6b', '#e6d8b8']

/** Each piece is built around the origin, facing +z, so callers can place it with a group. */
export function bookshelf(kit: Kit, random: Random, x: number, z: number, width: number, height: number): void {
  kit.box(width, height, 0.12, WOOD_DARK, { x, y: height / 2, z: z + 0.06 }, 0.03)
  for (const side of [-1, 1]) kit.box(0.12, height, 0.5, WOOD, { x: x + (side * (width - 0.12)) / 2, y: height / 2, z: z + 0.25 }, 0.03)
  const shelves = Math.round(height / 0.72)
  for (let shelf = 0; shelf <= shelves; shelf++) {
    const y = (shelf / shelves) * (height - 0.1) + 0.05
    kit.box(width, 0.1, 0.5, WOOD, { x, y, z: z + 0.25 }, 0.02)
    if (shelf === shelves) break
    let at = x - width / 2 + 0.18
    while (at < x + width / 2 - 0.24) {
      const thick = random.range(0.07, 0.14)
      if (random.next() < 0.13) {
        at += 0.22
        continue
      }
      const tall = random.range(0.36, 0.54)
      kit.box(thick, tall, 0.3, random.pick(BOOKS), { x: at + thick / 2, y: y + 0.05 + tall / 2, z: z + 0.25, rz: random.next() < 0.12 ? -0.18 : 0 }, 0.012)
      at += thick + 0.012
    }
  }
}

export function plant(kit: Kit, random: Random, x: number, z: number, size = 1): void {
  kit.tube(0.26 * size, 0.19 * size, 0.42 * size, '#c4694a', { x, y: 0.21 * size, z }, 10).ring(0.26 * size, 0.035 * size, '#d98363', { x, y: 0.42 * size, z, rx: Math.PI / 2 })
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * TAU + random.range(-0.2, 0.2)
    const lean = random.range(0.25, 0.85)
    const long = random.range(0.7, 1.2) * size
    kit.ball(0.5 * long, random.pick(['#4d8f5f', '#3f7a58', '#6aa865']), {
      x: x + Math.sin(angle) * lean * 0.45 * size,
      y: 0.5 * size + Math.cos(lean) * long * 0.45,
      z: z + Math.cos(angle) * lean * 0.45 * size,
      rx: Math.cos(angle) * lean,
      rz: -Math.sin(angle) * lean,
      sx: 0.26,
      sz: 0.26,
    }, 1)
  }
}

export function armchair(kit: Kit, color: string): void {
  kit
    .box(1.15, 0.34, 1, color, { y: 0.42 }, 0.12)
    .box(1.15, 0.95, 0.28, color, { y: 0.9, z: -0.42, rx: -0.12 }, 0.12)
    .box(0.24, 0.5, 1, color, { x: 0.56, y: 0.62 }, 0.1)
    .box(0.24, 0.5, 1, color, { x: -0.56, y: 0.62 }, 0.1)
    .box(0.55, 0.42, 0.16, '#f4ead2', { y: 0.8, z: -0.18, rx: -0.35, rz: 0.2 }, 0.07)
  for (const x of [-0.45, 0.45]) for (const z of [-0.38, 0.38]) kit.tube(0.05, 0.035, 0.24, WOOD_DARK, { x, y: 0.12, z }, 6)
}

export function desk(kit: Kit, glow: Kit, random: Random): void {
  kit.box(2, 0.12, 0.95, WOOD, { y: 0.88 }, 0.03)
  for (const x of [-0.88, 0.88]) for (const z of [-0.36, 0.36]) kit.box(0.11, 0.84, 0.11, WOOD_DARK, { x, y: 0.42, z }, 0.02)
  kit.box(0.6, 0.02, 0.44, '#fbf3df', { x: -0.1, y: 0.95, z: 0.1, ry: 0.15 }, 0.005)
  let y = 0.94
  for (let i = 0; i < 4; i++) {
    kit.box(0.56, 0.1, 0.4, random.pick(BOOKS), { x: -0.68, y: y + 0.05, z: -0.1, ry: random.range(-0.3, 0.3) }, 0.02)
    y += 0.105
  }
  kit.tube(0.13, 0.17, 0.05, '#40395c', { x: 0.65, y: 0.96, z: -0.15 }, 12).tube(0.02, 0.02, 0.5, '#40395c', { x: 0.65, y: 1.2, z: -0.15 }, 5).cone(0.24, 0.24, TEAL, { x: 0.65, y: 1.5, z: -0.15 }, 12)
  glow.ball(0.1, '#ffffff', { x: 0.65, y: 1.37, z: -0.15 }, 1)
}

export function globe(kit: Kit): void {
  kit
    .tube(0.05, 0.3, 0.7, WOOD_DARK, { y: 0.35 }, 8)
    .ball(0.42, '#4b8fae', { y: 1.12 }, 2)
    .ball(0.3, '#7fb061', { x: 0.17, y: 1.2, z: 0.13 }, 1)
    .ball(0.24, '#7fb061', { x: -0.2, y: 1.02, z: 0.14 }, 1)
    .ring(0.5, 0.025, '#d9a441', { y: 1.12, ry: 0.5, rz: 0.4 })
}

export function sleepingCat(kit: Kit): void {
  const fur = '#d98a4a'
  kit
    .ball(0.34, fur, { sy: 0.62, sx: 1.25, y: 0.2 }, 2)
    .ball(0.19, fur, { x: 0.36, y: 0.19, z: 0.16 }, 2)
    .cone(0.065, 0.13, fur, { x: 0.3, y: 0.38, z: 0.1 }, 4)
    .cone(0.065, 0.13, fur, { x: 0.45, y: 0.37, z: 0.14 }, 4)
    .ring(0.36, 0.06, '#f0b478', { y: 0.09, z: 0.04, rx: Math.PI / 2 }, Math.PI * 1.1)
    .ball(0.08, '#f4ead2', { x: 0.44, y: 0.14, z: 0.31 }, 1)
}

/** A chest whose lid springs open once the room is cleared. */
export class Chest {
  readonly root = new Group()
  private readonly lid = new Group()
  private readonly swing = new Spring(0, 90, 7)
  private readonly hop = new Spring(1, 200, 9)
  private readonly gold: Group

  constructor(look: Look, material: Material) {
    const box = new Kit()
      .box(1.25, 0.62, 0.8, '#94603a', { y: 0.33 }, 0.05)
      .box(1.31, 0.1, 0.86, '#d9a441', { y: 0.06 }, 0.03)
      .box(1.31, 0.09, 0.86, '#d9a441', { y: 0.61 }, 0.03)
    for (const x of [-0.5, 0.5]) box.box(0.13, 0.64, 0.86, '#d9a441', { x, y: 0.33 }, 0.03)
    const lid = new Kit().add(new Kit().tube(0.4, 0.4, 1.25, '#a56c42', { rz: Math.PI / 2 }, 16).geometry(), '#a56c42', { z: 0.4 })
    for (const x of [-0.5, 0.5]) lid.tube(0.43, 0.43, 0.13, '#d9a441', { x, z: 0.4, rz: Math.PI / 2 }, 16)
    lid.box(0.2, 0.26, 0.1, '#f2c863', { y: -0.02, z: 0.83 }, 0.03)
    this.lid.position.set(0, 0.62, -0.4)
    this.lid.add(lid.mesh(material))
    this.gold = new Group()
    const coins = new Kit()
    for (let i = 0; i < 16; i++) coins.tube(0.12, 0.12, 0.04, '#ffffff', { x: ((i % 5) - 2) * 0.21, y: 0.66 + (i % 3) * 0.04, z: ((i % 3) - 1) * 0.2, rx: (i % 4) * 0.2, rz: (i % 5) * 0.13 }, 10)
    const shine = coins.mesh(look.glow(AMBER))
    shine.castShadow = false
    const halo = look.halo('#ffb040', 2.6)
    halo.position.y = 1
    this.gold.add(shine, halo)
    this.root.add(box.mesh(material), this.lid, this.gold)
  }

  setOpen(open: boolean, instant = false): void {
    if (this.swing.target === (open ? 1 : 0)) return
    if (instant) this.swing.snap(open ? 1 : 0)
    else {
      this.swing.target = open ? 1 : 0
      this.hop.kick(-6)
    }
  }

  update(dt: number): void {
    const open = this.swing.update(dt)
    this.lid.rotation.x = -open * 1.9
    this.gold.visible = open > 0.25
    const size = this.hop.update(dt)
    this.root.scale.set(1 + (1 - size) * 0.5, size, 1 + (1 - size) * 0.5)
  }
}
