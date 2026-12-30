import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  type ColorRepresentation,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NormalBlending,
  PlaneGeometry,
  Points,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three'
import type { Look } from './look'
import { clamp, TAU } from './math'
import { AMBER, EMBER, PARCHMENT, TEAL } from './palette'

interface Puff {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  size: number
  life: number
  color: ColorRepresentation
  drag?: number
  gravity?: number
}

/** Fixed-size pool of soft points. Oldest particles are reused first. */
class PointPool {
  readonly points: Points<BufferGeometry, ShaderMaterial>
  private readonly position: BufferAttribute
  private readonly color: BufferAttribute
  private readonly size: BufferAttribute
  private readonly velocity: Float32Array
  private readonly life: Float32Array
  private readonly span: Float32Array
  private readonly drag: Float32Array
  private readonly gravity: Float32Array
  private readonly base: Float32Array
  private readonly tint = new Color()
  private next = 0
  private active = 0

  constructor(
    look: Look,
    private readonly count: number,
    private readonly additive: boolean,
  ) {
    const attribute = (width: number) => new BufferAttribute(new Float32Array(count * width), width).setUsage(DynamicDrawUsage)
    this.position = attribute(3)
    this.color = attribute(4)
    this.size = attribute(1)
    this.velocity = new Float32Array(count * 3)
    this.life = new Float32Array(count)
    this.span = new Float32Array(count).fill(1)
    this.drag = new Float32Array(count)
    this.gravity = new Float32Array(count)
    this.base = new Float32Array(count)
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', this.position)
    geometry.setAttribute('aColor', this.color)
    geometry.setAttribute('aSize', this.size)
    this.points = new Points(
      geometry,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: additive ? AdditiveBlending : NormalBlending,
        uniforms: { map: { value: look.glowMap }, uScale: { value: 600 } },
        vertexShader: `
          attribute vec4 aColor;
          attribute float aSize;
          uniform float uScale;
          varying vec4 vColor;
          void main() {
            vColor = aColor;
            vec4 view = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aSize * uScale / max(0.5, -view.z);
            gl_Position = projectionMatrix * view;
          }`,
        fragmentShader: `
          uniform sampler2D map;
          varying vec4 vColor;
          void main() {
            float shape = texture2D(map, gl_PointCoord).a;
            gl_FragColor = vec4(vColor.rgb, vColor.a * shape);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    )
    this.points.frustumCulled = false
    this.points.renderOrder = 5
  }

  spawn(puff: Puff): void {
    const i = this.next
    this.next = (this.next + 1) % this.count
    this.position.setXYZ(i, puff.x, puff.y, puff.z)
    this.velocity.set([puff.vx, puff.vy, puff.vz], i * 3)
    this.tint.set(puff.color)
    const boost = this.additive ? 2.2 : 1
    this.color.setXYZW(i, this.tint.r * boost, this.tint.g * boost, this.tint.b * boost, 1)
    this.life[i] = this.span[i] = puff.life
    this.base[i] = puff.size
    this.drag[i] = puff.drag ?? 1.5
    this.gravity[i] = puff.gravity ?? 0
    this.active = Math.max(this.active, puff.life)
  }

  update(dt: number): void {
    this.points.visible = this.active > 0
    if (this.active <= 0) return
    this.active -= dt
    for (let i = 0; i < this.count; i++) {
      const life = this.life[i]!
      if (life <= 0) {
        this.size.setX(i, 0)
        continue
      }
      this.life[i] = life - dt
      const slow = Math.exp(-this.drag[i]! * dt)
      const j = i * 3
      this.velocity[j] = this.velocity[j]! * slow
      this.velocity[j + 1] = this.velocity[j + 1]! * slow - this.gravity[i]! * dt
      this.velocity[j + 2] = this.velocity[j + 2]! * slow
      this.position.setXYZ(
        i,
        this.position.getX(i) + this.velocity[j]! * dt,
        this.position.getY(i) + this.velocity[j + 1]! * dt,
        this.position.getZ(i) + this.velocity[j + 2]! * dt,
      )
      const left = clamp(life / this.span[i]!, 0, 1)
      this.color.setW(i, this.additive ? left : left * 0.7)
      this.size.setX(i, this.base[i]! * (this.additive ? 0.4 + left * 0.6 : 1.7 - left * 0.8))
    }
    this.position.needsUpdate = this.color.needsUpdate = this.size.needsUpdate = true
  }
}

interface Flake {
  position: Vector3
  velocity: Vector3
  spin: Vector3
  turn: Vector3
  life: number
  floor: number
  homing: boolean
}

/** Tumbling solid pieces: coins and confetti. */
class FlakePool {
  readonly mesh: InstancedMesh
  private readonly flakes: Flake[]
  private readonly matrix = new Matrix4()
  private readonly rotation = new Quaternion()
  private readonly scale = new Vector3()
  private next = 0
  private wasActive = true

  constructor(mesh: InstancedMesh, private readonly flutter: boolean) {
    this.mesh = mesh
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.flakes = Array.from({ length: mesh.count }, () => ({
      position: new Vector3(),
      velocity: new Vector3(),
      spin: new Vector3(),
      turn: new Vector3(),
      life: 0,
      floor: 0,
      homing: false,
    }))
  }

  spawn(x: number, y: number, z: number, velocity: Vector3, life: number, floor: number, homing: boolean, color?: ColorRepresentation): void {
    const index = this.next
    const flake = this.flakes[index]!
    this.next = (this.next + 1) % this.flakes.length
    flake.position.set(x, y, z)
    flake.velocity.copy(velocity)
    flake.spin.set(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 8 - 4)
    flake.life = life
    flake.floor = floor
    flake.homing = homing
    if (color !== undefined) {
      this.mesh.setColorAt(index, new Color(color))
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
    }
  }

  update(dt: number, collector: Vector3): void {
    const active = this.flakes.some((flake) => flake.life > 0)
    this.mesh.visible = active
    if (!active && !this.wasActive) return
    this.wasActive = active
    this.flakes.forEach((flake, i) => {
      flake.life -= dt
      if (flake.homing && flake.life < 0.55 && flake.life > 0) {
        flake.position.lerp(collector, 1 - Math.exp(-11 * dt))
      } else {
        flake.velocity.y -= (this.flutter ? 3.2 : 15) * dt
        if (this.flutter) {
          flake.velocity.multiplyScalar(Math.exp(-1.7 * dt))
          flake.velocity.x += Math.sin(flake.life * 7 + i) * dt * 3
        }
        flake.position.addScaledVector(flake.velocity, dt)
        if (flake.position.y < flake.floor + 0.1) {
          flake.position.y = flake.floor + 0.1
          flake.velocity.y = this.flutter ? 0 : Math.abs(flake.velocity.y) * 0.5
          flake.velocity.x *= 0.7
          flake.velocity.z *= 0.7
        }
      }
      flake.turn.addScaledVector(flake.spin, dt)
      this.rotation.setFromAxisAngle(this.scale.set(0.3, 1, 0.2).normalize(), flake.turn.y)
      const tilt = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), flake.turn.x + Math.PI / 2)
      this.rotation.multiply(tilt)
      this.scale.setScalar(flake.life > 0 ? Math.min(1, flake.life * 4) : 0)
      this.mesh.setMatrixAt(i, this.matrix.compose(flake.position, this.rotation, this.scale))
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

const CONFETTI = [AMBER, TEAL, EMBER, PARCHMENT, '#8f7bff', '#ff9ecb']

export class Effects {
  readonly root = new Group()
  private readonly sparks: PointPool
  private readonly dust: PointPool
  private readonly coins: FlakePool
  private readonly confetti: FlakePool
  private readonly amount: number
  private readonly heading = new Vector3()

  constructor(look: Look, reducedMotion: boolean) {
    this.amount = reducedMotion ? 0.3 : 1
    this.sparks = new PointPool(look, 900, true)
    this.dust = new PointPool(look, 220, false)
    const gold = new MeshStandardMaterial({ color: '#ffc04a', emissive: '#d97a10', emissiveIntensity: 0.75, roughness: 0.3, metalness: 0.35 })
    this.coins = new FlakePool(new InstancedMesh(new CylinderGeometry(0.17, 0.17, 0.05, 14), gold, 90), false)
    const paper = new MeshBasicMaterial({ color: '#d8d4e0', side: 2 })
    this.confetti = new FlakePool(new InstancedMesh(new PlaneGeometry(0.17, 0.11), paper, 220), true)
    this.root.add(this.sparks.points, this.dust.points, this.coins.mesh, this.confetti.mesh)
  }

  setPointScale(pixels: number): void {
    this.sparks.points.material.uniforms.uScale!.value = pixels
    this.dust.points.material.uniforms.uScale!.value = pixels
  }

  update(dt: number, collector: Vector3): void {
    this.sparks.update(dt)
    this.dust.update(dt)
    this.coins.update(dt, collector)
    this.confetti.update(dt, collector)
  }

  puff(x: number, y: number, z: number, count: number, spread: number, color: ColorRepresentation = '#a59ab8'): void {
    for (let i = 0; i < Math.ceil(count * this.amount); i++) {
      const angle = Math.random() * TAU
      const speed = spread * (0.4 + Math.random() * 0.8)
      this.dust.spawn({
        x: x + Math.cos(angle) * spread * 0.3,
        y: y + Math.random() * 0.4,
        z: z + Math.sin(angle) * spread * 0.3,
        vx: Math.cos(angle) * speed,
        vy: 0.5 + Math.random() * 1.2,
        vz: Math.sin(angle) * speed,
        size: 0.8 + Math.random() * 1.4,
        life: 0.7 + Math.random() * 0.8,
        color,
        drag: 2.4,
      })
    }
  }

  burst(x: number, y: number, z: number, count: number, speed: number, color: ColorRepresentation, gravity = 3): void {
    for (let i = 0; i < Math.ceil(count * this.amount); i++) {
      const angle = Math.random() * TAU
      const lift = Math.acos(Math.random() * 2 - 1)
      const force = speed * (0.55 + Math.random() * 0.45)
      this.sparks.spawn({
        x,
        y,
        z,
        vx: Math.sin(lift) * Math.cos(angle) * force,
        vy: Math.cos(lift) * force,
        vz: Math.sin(lift) * Math.sin(angle) * force,
        size: 0.18 + Math.random() * 0.22,
        life: 0.6 + Math.random() * 0.9,
        color,
        gravity,
        drag: 1.7,
      })
    }
  }

  trail(x: number, y: number, z: number, color: ColorRepresentation): void {
    this.sparks.spawn({ x, y, z, vx: Math.random() - 0.5, vy: Math.random() * 0.6, vz: Math.random() - 0.5, size: 0.22, life: 0.5, color })
  }

  /** Coins pop out towards `facing`, bounce, then fly to the player. */
  coinBurst(from: Vector3, facing: Vector3, count: number, floor: number): void {
    for (let i = 0; i < count; i++) {
      this.heading.set(
        facing.x * (1.5 + Math.random() * 2) + (Math.random() - 0.5) * 4,
        3.5 + Math.random() * 3.5,
        facing.z * (1.5 + Math.random() * 2) + (Math.random() - 0.5) * 4,
      )
      this.coins.spawn(from.x, from.y, from.z, this.heading, 1.1 + Math.random() * 0.8, floor, true)
    }
    this.burst(from.x, from.y, from.z, 26, 4, AMBER)
  }

  confettiBurst(x: number, y: number, z: number, count: number, floor: number): void {
    for (let i = 0; i < Math.ceil(count * this.amount); i++) {
      this.heading.set((Math.random() - 0.5) * 11, 5 + Math.random() * 7, (Math.random() - 0.5) * 11)
      this.confetti.spawn(x, y, z, this.heading, 2.5 + Math.random() * 1.8, floor, false, CONFETTI[i % CONFETTI.length])
    }
  }

  firework(x: number, y: number, z: number): void {
    const color = CONFETTI[Math.floor(Math.random() * CONFETTI.length)]!
    this.burst(x, y, z, 70, 11, color, 2.4)
    this.burst(x, y, z, 24, 5, '#fff3d0', 1.5)
  }
}
