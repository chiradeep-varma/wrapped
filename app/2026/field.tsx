'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { AGENT, HUMAN, N, VIS_H, type Shape } from './shapes'

const MORPH = 2.4 // default seconds for a full reshuffle, stagger included

/** The one persistent canvas: every scene is the same particles, rearranged. */
export default function Field({ shape }: { shape: Shape | null }) {
  return (
    <div data-field className="pointer-events-none fixed inset-0" aria-hidden>
      <Canvas dpr={[1, 2]} camera={{ position: [0, 0, 10], fov: 45 }} gl={{ antialias: false, alpha: true, preserveDrawingBuffer: true }}>
        <Particles shape={shape} />
      </Canvas>
    </div>
  )
}

const vertexShader = /* glsl */ `
  uniform float uProgress, uTime, uSize, uPixelRatio, uAspect, uOpacity, uStagger;
  uniform vec2 uMouse;
  uniform vec3 uHuman, uAgent;
  attribute vec3 aTo;
  attribute vec2 aInk, aAlpha;
  attribute float aSeed, aDelay;
  varying vec3 vColor;
  varying float vAlpha;

  float ease(float t) { return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0; }

  void main() {
    float t = ease(clamp((uProgress - aDelay * uStagger) / (1.0 - uStagger), 0.0, 1.0));
    vec3 p = mix(position, aTo, t);
    // in transit, each particle takes its own looping detour
    vec3 swirl = vec3(sin(aSeed * 91.7 + uTime * 0.9), cos(aSeed * 53.3 + uTime * 0.8), sin(aSeed * 27.1 + uTime * 1.1));
    p += swirl * sin(t * 3.14159) * 1.6;
    // at rest, they breathe
    p += 0.035 * vec3(sin(uTime * 0.9 + aSeed * 61.0), cos(uTime * 0.8 + aSeed * 83.0), sin(uTime * 0.7 + aSeed * 37.0));

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vec4 clip = projectionMatrix * mv;
    vec2 d = (clip.xy / clip.w - uMouse) * vec2(uAspect, 1.0);
    float push = smoothstep(0.32, 0.0, length(d));
    mv.xy += normalize(d + vec2(1e-4)) * push * 0.9;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (0.55 + aSeed * 0.9) * uPixelRatio * (10.0 / -mv.z) * (1.0 + push * 0.8);

    vColor = mix(uHuman, uAgent, mix(aInk.x, aInk.y, t));
    vAlpha = mix(aAlpha.x, aAlpha.y, t) * uOpacity * (0.78 + 0.22 * sin(uTime * 2.0 + aSeed * 40.0));
  }
`

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = (smoothstep(0.5, 0.22, d) * 0.85 + pow(smoothstep(0.5, 0.0, d), 2.0) * 0.5) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor, a);
  }
`

// Same timing as the shader, so an interrupted morph restarts from where the particles visibly are.
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const local = (p: number, delay: number, stagger: number) => ease(Math.min(Math.max((p - delay * stagger) / (1 - stagger), 0), 1))
const settle = (a: number, dt: number) => a + (Math.round(a / (2 * Math.PI)) * 2 * Math.PI - a) * Math.min(1, dt * 1.5)

// Created once and mutated every frame, like any three.js buffer; kept outside React on purpose.
function makeGpu() {
  const seeds = new Float32Array(N)
  let s = 7
  for (let i = 0; i < N; i++) seeds[i] = (s = (s * 16807) % 2147483647) / 2147483647
  const geo = new THREE.BufferGeometry()
  const start = new Float32Array(N * 3)
  for (let i = 0; i < N * 3; i++) start[i] = (seeds[(i * 7) % N] - 0.5) * 18 // begin as scattered dust
  geo.setAttribute('position', new THREE.BufferAttribute(start, 3))
  geo.setAttribute('aTo', new THREE.BufferAttribute(start.slice(), 3))
  geo.setAttribute('aInk', new THREE.BufferAttribute(new Float32Array(N * 2), 2))
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(N * 2).fill(0.08), 2))
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
  geo.setAttribute('aDelay', new THREE.BufferAttribute(seeds.slice(), 1)) // arrival order; random unless a shape sets it
  const mat = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uProgress: { value: 1 },
      uStagger: { value: 0.35 },
      uTime: { value: 0 },
      uSize: { value: 5 },
      uOpacity: { value: 0.75 },
      uPixelRatio: { value: 1 },
      uAspect: { value: 1 },
      uMouse: { value: new THREE.Vector2(9, 9) },
      uHuman: { value: new THREE.Color(HUMAN) },
      uAgent: { value: new THREE.Color(AGENT) },
    },
  })
  return { geo, mat, seeds }
}
let cache: ReturnType<typeof makeGpu> | null = null
const gpu = () => (cache ??= makeGpu())

let stills: THREE.WebGLRenderer | null = null

const FILL = 0.86 // of the frame, across or down, that a still's figure fills

/**
 * One finished frame of `shape` on a `width` × `height` canvas (drawn at twice that), for share images: every particle
 * landed and nothing in flight, whatever the live field is doing. The figure is framed as the camera sees it (tilted, in
 * perspective), centred and filling FILL of the frame. `size` scales the particles. The canvas is reused, so draw it
 * somewhere straight away.
 */
export function still(shape: Shape, width: number, height: number, size: number): HTMLCanvasElement {
  const r = (stills ??= new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true }))
  r.setPixelRatio(2)
  r.setSize(width, height, false)
  const { mat, seeds } = gpu()
  const aspect = width / height
  const tan = Math.tan((22.5 * Math.PI) / 180) // half the camera's 45° field of view

  // Scale the figure (not the dust) and shift it until its projected bounds sit centred at FILL; a few passes settle
  // the interplay of scale and perspective.
  const turn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(shape.tilt ?? [0, 0, 0])))
  const shift = new THREE.Vector3()
  const v = new THREE.Vector3()
  let k = 1
  for (let pass = 0; pass < 5; pass++) {
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (let i = 0; i < shape.core; i++) {
      v.set(shape.pos[i * 3] * k, shape.pos[i * 3 + 1] * k, shape.pos[i * 3 + 2] * k).applyMatrix4(turn).add(shift)
      const x = v.x / (10 - v.z) / (tan * aspect)
      const y = v.y / (10 - v.z) / tan
      ;[x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)]
    }
    shift.x -= ((x0 + x1) / 2) * tan * aspect * 10
    shift.y -= ((y0 + y1) / 2) * tan * 10
    k *= Math.min((2 * FILL) / (x1 - x0), (2 * FILL) / (y1 - y0))
  }
  const pos = shape.pos.slice()
  for (let i = 0; i < shape.core * 3; i++) pos[i] *= k
  const pair = (a: Float32Array) => {
    const out = new Float32Array(N * 2)
    for (let i = 0; i < N; i++) out[i * 2] = out[i * 2 + 1] = a[i]
    return out
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('aTo', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('aInk', new THREE.BufferAttribute(pair(shape.ink), 2))
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(pair(shape.alpha), 2))
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
  geo.setAttribute('aDelay', new THREE.BufferAttribute(new Float32Array(N), 1))
  const m = mat.clone()
  const u = m.uniforms
  u.uProgress.value = 1
  u.uStagger.value = 0
  u.uTime.value = 0
  u.uSize.value = (shape.size ?? 5) * size
  u.uOpacity.value = shape.glow ?? 1
  u.uPixelRatio.value = 2
  u.uAspect.value = aspect
  u.uMouse.value = new THREE.Vector2(9, 9)
  const points = new THREE.Points(geo, m)
  points.frustumCulled = false
  const tilt = new THREE.Group()
  tilt.rotation.set(...(shape.tilt ?? [0, 0, 0]))
  tilt.position.copy(shift)
  tilt.add(points)
  const scene = new THREE.Scene()
  scene.add(tilt)
  const camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 100)
  camera.position.z = 10
  r.render(scene, camera)
  geo.dispose()
  m.dispose()
  return r.domElement
}

function Particles({ shape }: { shape: Shape | null }) {
  const { gl, size } = useThree()
  const outer = useRef<THREE.Group>(null)
  const inner = useRef<THREE.Group>(null)
  const progress = useRef(1)
  const mouse = useRef({ x: 9, y: 9, tx: 9, ty: 9 })
  const current = useRef<Shape | null>(null)


  useEffect(() => {
    // Mouse only: on a touchscreen the last touch point lingers after the finger lifts, so the push would stay stuck there.
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') Object.assign(mouse.current, { tx: (e.clientX / innerWidth) * 2 - 1, ty: -((e.clientY / innerHeight) * 2 - 1) })
    }
    const away = () => Object.assign(mouse.current, { tx: 9, ty: 9 })
    window.addEventListener('pointermove', move)
    document.addEventListener('pointerleave', away)
    return () => {
      window.removeEventListener('pointermove', move)
      document.removeEventListener('pointerleave', away)
    }
  }, [])

  useEffect(() => {
    if (!shape) return
    current.current = shape
    const { geo, mat, seeds } = gpu()
    const from = geo.attributes.position.array as Float32Array
    const to = geo.attributes.aTo.array as Float32Array
    const ink = geo.attributes.aInk.array as Float32Array
    const alpha = geo.attributes.aAlpha.array as Float32Array
    const delay = geo.attributes.aDelay.array as Float32Array
    const p = progress.current
    const stagger = mat.uniforms.uStagger.value
    for (let i = 0; i < N; i++) {
      const t = local(p, delay[i], stagger)
      for (let k = 0; k < 3; k++) from[i * 3 + k] += (to[i * 3 + k] - from[i * 3 + k]) * t
      ink[i * 2] += (ink[i * 2 + 1] - ink[i * 2]) * t
      alpha[i * 2] += (alpha[i * 2 + 1] - alpha[i * 2]) * t
      ink[i * 2 + 1] = shape.ink[i]
      alpha[i * 2 + 1] = shape.alpha[i]
    }
    to.set(shape.pos)
    delay.set(shape.delay ?? seeds)
    mat.uniforms.uStagger.value = shape.stagger ?? 0.35
    for (const name of ['position', 'aTo', 'aInk', 'aAlpha', 'aDelay']) geo.attributes[name].needsUpdate = true
    progress.current = 0
  }, [shape])

  useFrame((state, dt) => {
    dt = Math.min(dt, 0.05)
    const u = gpu().mat.uniforms
    const s = current.current
    const m = mouse.current
    progress.current = Math.min(progress.current + dt / (s?.morph ?? MORPH), 1)
    m.x += (m.tx - m.x) * Math.min(1, dt * 8)
    m.y += (m.ty - m.y) * Math.min(1, dt * 8)
    u.uProgress.value = progress.current
    u.uTime.value = state.clock.elapsedTime
    u.uPixelRatio.value = gl.getPixelRatio()
    u.uAspect.value = size.width / size.height
    u.uMouse.value.set(m.x, m.y)
    u.uSize.value += ((s?.size ?? 5) - u.uSize.value) * Math.min(1, dt * 2)
    u.uOpacity.value += ((s?.glow ?? 1) - u.uOpacity.value) * Math.min(1, dt * 2)

    const o = outer.current
    const i = inner.current
    if (!o || !i) return
    const tilt = s?.tilt ?? [0, 0, 0]
    const [fx, fy] = s?.offset ?? [0, 0]
    const t = state.clock.elapsedTime
    const near = Math.abs(m.x) < 2 ? 1 : 0 // parallax only while the pointer is on the page
    const k = Math.min(1, dt * 1.8)
    o.rotation.x += (tilt[0] + Math.sin(t * 0.23) * 0.06 - m.y * 0.12 * near - o.rotation.x) * k
    o.rotation.y += (tilt[1] + Math.sin(t * (s?.rock ? 0.45 : 0.17)) * (s?.rock ?? 0.1) + m.x * 0.18 * near - o.rotation.y) * k
    o.rotation.z += (tilt[2] - o.rotation.z) * k
    o.position.x += (fx * VIS_H * (size.width / size.height) - o.position.x) * k
    o.position.y += (fy * VIS_H - o.position.y) * k
    const spin = s?.spin ?? [0, 0, 0]
    i.rotation.x = spin[0] ? i.rotation.x + spin[0] * dt : settle(i.rotation.x, dt)
    i.rotation.y = spin[1] ? i.rotation.y + spin[1] * dt : settle(i.rotation.y, dt)
    i.rotation.z = spin[2] ? i.rotation.z + spin[2] * dt : settle(i.rotation.z, dt)
  })

  return (
    <group ref={outer}>
      <group ref={inner}>
        <points geometry={gpu().geo} material={gpu().mat} frustumCulled={false} />
      </group>
    </group>
  )
}
