import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial } from 'three'
import { PATH_END, PATH_START, pathX } from '../layout'
import type { Look } from '../look'
import { Random } from '../math'
import type { Height } from './trail'

export function fireflies(look: Look, height: Height): Points<BufferGeometry, ShaderMaterial> {
  const random = new Random(88)
  const count = 260
  const positions = new Float32Array(count * 3)
  const seeds = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const z = random.range(PATH_END - 4, PATH_START + 6)
    const x = pathX(z) + (random.next() - 0.5) * 30
    positions.set([x, height(x, z) + random.range(0.4, 3.2), z], i * 3)
    seeds[i] = random.next()
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, 1))
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uTime: look.time, uNight: { value: 1 }, map: { value: look.glowMap } },
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      varying float vGlow;
      void main() {
        vec3 p = position;
        float t = uTime * (0.4 + aSeed * 0.5) + aSeed * 60.0;
        p += vec3(sin(t) * 1.4, sin(t * 1.7) * 0.5, cos(t * 0.8) * 1.4);
        vGlow = smoothstep(-0.3, 0.9, sin(uTime * (1.2 + aSeed * 1.8) + aSeed * 90.0));
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = min(46.0, 190.0 / max(1.0, -view.z));
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform sampler2D map;
      uniform float uNight;
      varying float vGlow;
      void main() {
        float shape = texture2D(map, gl_PointCoord).a;
        gl_FragColor = vec4(vec3(2.4, 2.1, 0.8) * shape, shape * vGlow * uNight);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const points = new Points(geometry, material)
  points.frustumCulled = false
  return points
}
