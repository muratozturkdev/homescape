import { useMemo } from 'react'
import * as THREE from 'three'
import { domainOf, isActive } from '@/ha/derive'
import { CATALOG } from '@/model/catalog'
import { heatMode, lampOf, soilMoisture } from '@/model/household'
import { Glow, Mist, useLitMaterial } from './effects'
import { boxG, cached, cylG, icoG, merge, rboxG, rod, vcMat, type Part, type V3 } from './merge'
import { C } from './palette'
import { Ball, Box, Cyl, M, mat, rng } from './primitives'
import { bodyOf, clear, disc, entitiesOf, geo, noHit, plane, TAU, textTexture, torus, type P } from './shared'
import { Flames } from './smart'
import { woodGrainTexture } from './textures'

/*
 * Hobby and sports items (pool table, table tennis, arcade machine, dartboard, guitar, drum kit, weight bench) and more of the
 * garden (vegetable bed, pizza oven, basketball hoop, playhouse, egg chair, firewood, caravan, snowman). Same local
 * convention as kit/household.tsx.
 */

const CHROME = mat('#dfe3ea', { roughness: 0.25, metalness: 0.3 })
const DARK = mat('#2a2c33', { roughness: 0.5 })

/* ---------- hobby and sports ---------- */

const BALLS = ['#f5c04a', '#3f56e0', '#e2564b', '#7a4fc4', '#f0863a', '#2fbf71', '#8a2f3a', '#1f2230', '#f5c04a', '#3f56e0', '#e2564b', '#7a4fc4', '#f0863a', '#2fbf71', '#8a2f3a']
const poolBalls = () =>
  cached('pool-balls', () => {
    const r = 0.029
    const parts: Part[] = [{ g: icoG(r, 2), p: [-0.62, 0.829, 0.04], c: '#ffffff' }]
    let n = 0
    for (let row = 0; row < 5; row++) for (let k = 0; k <= row; k++) parts.push({ g: icoG(r, 2), p: [0.45 + row * r * 1.75, 0.829, (k - row / 2) * r * 2.02], c: BALLS[n++] })
    return merge(parts)
  })
const poolPockets = () =>
  cached('pool-pockets', () => merge([-1, 0, 1].flatMap((x) => [-1, 1].map((z): Part => ({ g: cylG(x ? 0.06 : 0.052, 0.012, 20), p: [x * 1.1, 0.832, z * (x ? 0.555 : 0.58)] })))))
const poolCue = () =>
  cached('pool-cue', () =>
    merge([
      { g: cylG(0.014, 0.62, 12, 0.01), p: [0, -0.4, 0], c: '#5a3322' },
      { g: cylG(0.01, 0.78, 12, 0.006), p: [0, 0.3, 0], c: '#e8cf9f' },
      { g: cylG(0.006, 0.02, 10), p: [0, 0.7, 0], c: '#3f7be0' },
    ]),
  )

/** Pool table with its balls racked and a cue across it. Cloth color Item.body, wood color Item.top. */
export function PoolTable({ v }: P) {
  const wood = mat(v.opts.top ?? '#8a5a3b', { roughness: 0.55 })
  return (
    <group>
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => <Cyl key={`${x}${z}`} r={0.05} rTop={0.075} h={0.6} position={[x * 1.0, 0.3, z * 0.48]} material={wood} segments={18} />))}
      <Box size={[2.3, 0.2, 1.22]} position={[0, 0.67, 0]} material={wood} radius={0.03} />
      <Box size={[2.24, 0.03, 1.14]} position={[0, 0.785, 0]} color={v.opts.body ?? '#2b8a63'} />
      {[-1, 1].map((z) => (
        <Box key={z} size={[2.44, 0.07, 0.11]} position={[0, 0.8, z * 0.625]} material={wood} radius={0.02} />
      ))}
      {[-1, 1].map((x) => (
        <Box key={x} size={[0.11, 0.07, 1.34]} position={[x * 1.17, 0.8, 0]} material={wood} radius={0.02} />
      ))}
      <M g={poolPockets()} m={mat('#14161d')} shadow={false} />
      <M g={poolBalls()} m={vcMat(0.25)} />
      <M g={poolCue()} m={vcMat(0.5)} position={[-0.2, 0.85, -0.25]} rotation={[0, 0.35, Math.PI / 2]} />
    </group>
  )
}

const tennisLines = () =>
  cached('tt-lines', () => {
    const y = 0.7625
    const parts: Part[] = [{ g: boxG(2.74, 0.002, 0.006), p: [0, y, 0] }]
    for (const s of [-1, 1]) parts.push({ g: boxG(2.74, 0.002, 0.02), p: [0, y, s * 0.752] }, { g: boxG(0.02, 0.002, 1.52), p: [s * 1.36, y, 0] })
    return merge(parts)
  })
const tennisNet = () =>
  cached('tt-net', () => {
    const parts: Part[] = [{ g: boxG(0.006, 0.014, 1.74), p: [0, 0.908, 0] }]
    for (let i = 0; i <= 28; i++) parts.push({ g: boxG(0.003, 0.14, 0.003), p: [0, 0.834, -0.86 + i * 0.0614] })
    for (let i = 0; i < 4; i++) parts.push({ g: boxG(0.003, 0.003, 1.72), p: [0, 0.785 + i * 0.032, 0] })
    return merge(parts)
  })
const paddle = (c: string) =>
  cached(`paddle${c}`, () =>
    merge([
      { g: cylG(0.078, 0.012, 24), c },
      { g: rboxG(0.1, 0.018, 0.026, 0.006), p: [0.115, 0, 0], c: '#c9a06c' },
    ]),
  )

/** Table tennis table with a net, two bats and a ball. Table color Item.body. */
export function TableTennis({ v }: P) {
  return (
    <group>
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => <Box key={`${x}${z}`} size={[0.04, 0.73, 0.04]} position={[x * 1.05, 0.365, z * 0.58]} material={DARK} />))}
      {[-1, 1].map((x) => (
        <Box key={x} size={[0.03, 0.03, 1.16]} position={[x * 1.05, 0.2, 0]} material={DARK} />
      ))}
      {[-1, 1].map((x) => (
        <Box key={`t${x}`} size={[1.366, 0.03, 1.525]} position={[x * 0.686, 0.745, 0]} color={v.opts.body ?? '#3f56e0'} />
      ))}
      <M g={tennisLines()} m={mat(C.white)} shadow={false} />
      <M g={tennisNet()} m={mat('#e9ecf5')} shadow={false} />
      {[-1, 1].map((z) => (
        <Box key={z} size={[0.02, 0.18, 0.02]} position={[0, 0.83, z * 0.87]} material={DARK} />
      ))}
      <M g={paddle('#e2564b')} m={vcMat(0.7)} position={[1.0, 0.775, 0.32]} rotation-y={-0.5} />
      <M g={paddle('#23252b')} m={vcMat(0.7)} position={[-0.95, 0.775, -0.25]} rotation-y={2.6} />
      <Ball r={0.02} position={[0.78, 0.782, 0.1]} color="#ffffff" />
    </group>
  )
}

/** Side outline of the arcade cabinet (z to the front, y up) */
const cabinetSide = (t: number) =>
  cached(`arcade-side-${t}`, () => {
    const pts: [number, number][] = [
      [-0.36, 0], [0.3, 0], [0.3, 0.82], [0.38, 0.9], [0.38, 0.98], [0.1, 1.08], [-0.02, 1.52], [0.14, 1.58], [0.14, 1.78], [-0.3, 1.78], [-0.36, 1.6],
    ]
    const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y)))
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false })
    // the outline is drawn in x-y; turned so that its -x is the front (+z) and its depth runs across (x)
    return g.translate(0, 0, -t / 2).rotateY(Math.PI / 2)
  })
/** The game on the arcade screen: rows of little invaders, a ship, its shot and the score */
const arcadeScreen = () =>
  textTexture('arcade', 160, 128, (g) => {
    g.fillStyle = '#0b0d1c'
    g.fillRect(0, 0, 160, 128)
    const bug = ['00100100', '01111110', '11011011', '11111111', '01011010', '10000001']
    ;['#ff6fae', '#4fc3ff', '#7dffb2'].forEach((c, row) => {
      g.fillStyle = c
      for (let k = 0; k < 6; k++) bug.forEach((line, y) => [...line].forEach((b, x) => b === '1' && g.fillRect(14 + k * 23 + x * 2, 24 + row * 19 + y * 2, 2, 2)))
    })
    g.fillStyle = '#ffd76a'
    g.fillRect(74, 112, 14, 5)
    g.fillRect(79, 107, 4, 5)
    g.fillRect(80, 92, 2, 7)
    g.font = '600 11px ui-monospace, monospace'
    g.fillText('1UP 04820', 8, 13)
  })

/** Arcade machine: screen, lit sign, joystick and buttons; it plays while its plug or player is on. Color Item.body. */
export function ArcadeMachine({ v }: P) {
  const side = mat(bodyOf(v, '#3f56e0'), { roughness: 0.55 })
  const sign = useLitMaterial('#5a5f78', v.on, '#ff6fae', 1, 1.5)
  const on = v.on
  const tex = arcadeScreen()
  const screen = useMemo(() => new THREE.MeshBasicMaterial({ map: on ? tex : null, color: on ? '#ffffff' : '#14161f', toneMapped: false }), [on, tex])
  return (
    <group>
      <M g={cabinetSide(0.56)} m={DARK} />
      {[-1, 1].map((s) => (
        <M key={s} g={cabinetSide(0.03)} m={side} position={[s * 0.295, 0, 0]} scale={[1, 1.01, 1.03]} />
      ))}
      {/* screen on the slanted face between (0.1, 1.08) and (-0.02, 1.52) */}
      <group position={[0, 1.3, 0.045]} rotation-x={-0.266}>
        <mesh geometry={plane(0.46, 0.37)} material={screen} position={[0, 0, 0.006]} />
      </group>
      <Box size={[0.54, 0.17, 0.02]} position={[0, 1.68, 0.145]} material={sign} shadow={false} />
      {/* control panel, sloping toward the player */}
      <group position={[0, 1.035, 0.245]} rotation-x={0.34}>
        <Box size={[0.55, 0.015, 0.28]} position={[0, 0, 0]} color="#e9ecf5" shadow={false} />
        <Cyl r={0.007} h={0.07} position={[-0.14, 0.04, 0]} material={CHROME} segments={10} />
        <Ball r={0.024} position={[-0.14, 0.085, 0]} color="#e2564b" />
        {['#f5c04a', '#2fbf71', '#4f9dff'].map((c, i) => (
          <Cyl key={c} r={0.019} h={0.016} position={[0.04 + i * 0.065, 0.014, -0.02 + (i % 2) * 0.03]} color={c} segments={18} shadow={false} />
        ))}
      </group>
      <Box size={[0.3, 0.34, 0.01]} position={[0, 0.5, 0.302]} color="#1b1d26" radius={0.004} shadow={false} />
      {[-0.06, 0.06].map((x) => (
        <Box key={x} size={[0.03, 0.06, 0.008]} position={[x, 0.58, 0.31]} color="#ff8a3d" shadow={false} />
      ))}
      {on && <Glow position={[0, 1.35, 0.2]} color="#8f9ef0" opacity={v.night ? 0.55 : 0.22} size={1.2} />}
    </group>
  )
}

const dartboard = () =>
  textTexture('dartboard', 512, 512, (g) => {
    const N = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]
    const ring = (r0: number, r1: number, a: string, b: string) => {
      for (let i = 0; i < 20; i++) {
        const a0 = ((i - 0.5) / 20) * TAU - Math.PI / 2
        g.beginPath()
        g.arc(256, 256, r1, a0, a0 + TAU / 20)
        g.arc(256, 256, r0, a0 + TAU / 20, a0, true)
        g.fillStyle = i % 2 ? b : a
        g.fill()
      }
    }
    g.fillStyle = '#16181f'
    g.fillRect(0, 0, 512, 512)
    ring(0, 192, '#1d2029', '#efe4cf')
    ring(108, 122, '#d8433a', '#2c9a5f')
    ring(180, 194, '#d8433a', '#2c9a5f')
    for (const [r, c] of [[20, '#2c9a5f'], [9, '#d8433a']] as const) {
      g.beginPath()
      g.arc(256, 256, r, 0, TAU)
      g.fillStyle = c
      g.fill()
    }
    g.fillStyle = '#f2f2ee'
    g.font = '600 30px ui-sans-serif, system-ui, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    N.forEach((n, i) => {
      const a = (i / 20) * TAU - Math.PI / 2
      g.fillText(String(n), 256 + Math.cos(a) * 222, 256 + Math.sin(a) * 222)
    })
  })
const dart = (c: string) =>
  cached(`dart${c}`, () =>
    merge([
      { g: cylG(0.002, 0.03, 6), p: [0, 0, 0.012], r: [Math.PI / 2, 0, 0], c: '#dfe3ea' },
      { g: cylG(0.005, 0.05, 8), p: [0, 0, 0.05], r: [Math.PI / 2, 0, 0], c: '#8d93ae' },
      { g: cylG(0.0025, 0.04, 6), p: [0, 0, 0.095], r: [Math.PI / 2, 0, 0], c: '#2a2c33' },
      { g: boxG(0.032, 0.001, 0.035), p: [0, 0, 0.125], c },
      { g: boxG(0.001, 0.032, 0.035), p: [0, 0, 0.125], c },
    ]),
  )

/** Dartboard (on the wall, its bull at 1.73 m) with three darts in it. */
export function Dartboard() {
  const board = useMemo(() => new THREE.MeshStandardMaterial({ map: dartboard(), roughness: 0.9 }), [])
  return (
    <group position={[0, 1.73, 0]}>
      <Cyl r={0.226} h={0.04} rotation-x={Math.PI / 2} position={[0, 0, -0.01]} color="#16181f" segments={48} />
      <mesh position={[0, 0, 0.0115]} geometry={disc(0.226, 48)} material={board} receiveShadow />
      <mesh position={[0, 0, 0.011]} geometry={torus(0.226, 0.005, 48)} material={CHROME} />
      <M g={dart('#4f9dff')} m={vcMat(0.5)} position={[0.01, 0.008, 0.01]} rotation-x={-0.12} shadow={false} />
      <M g={dart('#f5c04a')} m={vcMat(0.5)} position={[-0.02, 0.1, 0.01]} rotation-x={-0.16} shadow={false} />
      <M g={dart('#e2564b')} m={vcMat(0.5)} position={[0.085, -0.04, 0.01]} rotation-x={-0.1} shadow={false} />
    </group>
  )
}

/** Guitar body seen from the front, its middle at the origin: waist between two bouts; electric: with two horns */
function guitarShape(electric: boolean) {
  const s = new THREE.Shape()
  if (electric) {
    s.moveTo(0, -0.2).bezierCurveTo(0.2, -0.2, 0.2, -0.03, 0.13, 0.02).bezierCurveTo(0.11, 0.07, 0.17, 0.12, 0.13, 0.2).bezierCurveTo(0.1, 0.2, 0.05, 0.16, 0.03, 0.12)
    s.lineTo(-0.03, 0.12).bezierCurveTo(-0.05, 0.17, -0.11, 0.24, -0.15, 0.24).bezierCurveTo(-0.17, 0.14, -0.11, 0.07, -0.13, 0.02).bezierCurveTo(-0.2, -0.03, -0.2, -0.2, 0, -0.2)
  } else {
    s.moveTo(0, -0.24).bezierCurveTo(0.24, -0.24, 0.24, -0.02, 0.135, 0.02).bezierCurveTo(0.1, 0.05, 0.17, 0.09, 0.145, 0.16).bezierCurveTo(0.12, 0.23, 0.05, 0.23, 0, 0.22)
    s.bezierCurveTo(-0.05, 0.23, -0.12, 0.23, -0.145, 0.16).bezierCurveTo(-0.17, 0.09, -0.1, 0.05, -0.135, 0.02).bezierCurveTo(-0.24, -0.02, -0.24, -0.24, 0, -0.24)
  }
  return s
}
const guitarBody = (electric: boolean) =>
  cached(`guitar-${electric}`, () => {
    const t = electric ? 0.04 : 0.085
    return new THREE.ExtrudeGeometry(guitarShape(electric), { depth: t, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -t)
  })
const guitarNeck = (electric: boolean) =>
  cached(`guitar-neck-${electric}`, () => {
    const parts: Part[] = [
      { g: boxG(0.046, 0.48, 0.022), p: [0, 0.42, 0.006], c: '#4a2e20' },
      { g: rboxG(0.075, 0.15, 0.02, 0.008), p: [0, 0.73, 0.0], r: [-0.14, 0, 0], c: electric ? '#e8cf9f' : '#6b4630' },
    ]
    for (let i = 0; i < 9; i++) parts.push({ g: boxG(0.044, 0.002, 0.003), p: [0, 0.62 - i * 0.045, 0.018], c: '#cfd4dc' })
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) parts.push({ g: cylG(0.007, 0.03, 8), p: [s * 0.045, 0.69 + i * 0.04, 0], r: [0, 0, Math.PI / 2], c: '#dfe3ea' })
    for (let i = 0; i < 6; i++) parts.push(rod([-0.016 + i * 0.0064, -0.1, 0.018], [-0.014 + i * 0.0056, 0.67, 0.021], 0.0009, '#eef0f4', 4))
    parts.push({ g: boxG(0.1, 0.018, 0.012), p: [0, -0.1, 0.012], c: '#2a1c14' })
    if (electric) for (const y of [-0.05, 0.03]) parts.push({ g: rboxG(0.09, 0.03, 0.014, 0.004), p: [0, y, 0.01], c: '#23252b' })
    else parts.push({ g: cylG(0.043, 0.002, 26), p: [0, 0.06, 0.008], r: [Math.PI / 2, 0, 0], c: '#1a1210' })
    return merge(parts)
  })
const guitarStand = () =>
  cached('guitar-stand', () =>
    merge([
      rod([0, 0.52, -0.1], [-0.17, 0.0, 0.06], 0.01), rod([0, 0.52, -0.1], [0.17, 0.0, 0.06], 0.01), rod([0, 0.52, -0.1], [0, 0.0, -0.18], 0.01), rod([0, 0.52, -0.1], [0, 0.78, -0.12], 0.009),
      rod([-0.12, 0.14, 0.015], [-0.12, 0.13, 0.12], 0.009), rod([0.12, 0.14, 0.015], [0.12, 0.13, 0.12], 0.009), rod([-0.045, 0.78, -0.12], [0.045, 0.78, -0.12], 0.008),
    ]),
  )

/** Guitar on a stand, acoustic or electric (Item.variant). Body color Item.body. */
export function Guitar({ v }: P) {
  const electric = v.opts.variant === 'electric'
  return (
    <group>
      <M g={guitarStand()} m={DARK} />
      <group position={[0, 0.38, 0.055]} rotation-x={-0.16}>
        <M g={guitarBody(electric)} m={mat(v.opts.body ?? '#d9a15c', { roughness: 0.35 })} />
        <M g={guitarNeck(electric)} m={vcMat(0.45)} />
      </group>
    </group>
  )
}

/** Drum: shell, two rims and a skin */
function Drum({ r, h, at, rot, shell }: { r: number; h: number; at: V3; rot?: V3; shell: THREE.Material }) {
  return (
    <group position={at} rotation={rot}>
      <Cyl r={r} h={h} material={shell} segments={30} />
      <Cyl r={r - 0.006} h={h + 0.012} color="#f6f6f2" segments={30} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, (s * h) / 2, 0]} rotation-x={Math.PI / 2} geometry={torus(r, 0.009, 30)} material={CHROME} castShadow />
      ))}
    </group>
  )
}
const drumStands = () =>
  cached('drum-stands', () => {
    const parts: Part[] = []
    const tripod = (x: number, z: number, h: number) => {
      parts.push(rod([x, 0.06, z], [x, h, z], 0.011, undefined, 8))
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.4
        parts.push(rod([x, 0.2, z], [x + Math.cos(a) * 0.16, 0.008, z + Math.sin(a) * 0.16], 0.008, undefined, 6))
      }
    }
    tripod(-0.62, -0.02, 0.86)
    tripod(-0.5, 0.36, 1.2)
    tripod(0.6, 0.3, 1.14)
    tripod(-0.36, -0.2, 0.5)
    parts.push(rod([-0.2, 0.55, 0.15], [-0.2, 0.74, 0.1], 0.01), rod([0.2, 0.55, 0.15], [0.2, 0.74, 0.1], 0.01))
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU
      parts.push(rod([0.46 + Math.cos(a) * 0.19, 0.0, -0.16 + Math.sin(a) * 0.19], [0.46 + Math.cos(a) * 0.19, 0.42, -0.16 + Math.sin(a) * 0.19], 0.008))
    }
    return merge(parts)
  })

/** Drum kit: bass drum at the front, two toms, a floor tom, snare, hi-hat and two cymbals; the stool is behind it. Color Item.body. */
export function DrumKit({ v }: P) {
  const shell = mat(v.opts.body ?? '#e2564b', { roughness: 0.3 })
  const brass = mat('#e0b94f', { roughness: 0.3, metalness: 0.3 })
  return (
    <group>
      <M g={drumStands()} m={CHROME} />
      <Drum r={0.28} h={0.36} at={[0, 0.29, 0.28]} rot={[Math.PI / 2, 0, 0]} shell={shell} />
      <Cyl r={0.09} h={0.004} position={[0, 0.29, 0.468]} rotation-x={Math.PI / 2} color={C.ink} segments={24} shadow={false} />
      <Drum r={0.145} h={0.17} at={[-0.2, 0.76, 0.1]} rot={[-0.3, 0, 0.1]} shell={shell} />
      <Drum r={0.16} h={0.19} at={[0.2, 0.75, 0.1]} rot={[-0.3, 0, -0.1]} shell={shell} />
      <Drum r={0.19} h={0.32} at={[0.46, 0.38, -0.16]} shell={shell} />
      <Drum r={0.175} h={0.12} at={[-0.36, 0.56, -0.2]} rot={[-0.06, 0, 0.05]} shell={CHROME} />
      {[0.845, 0.87].map((y, i) => (
        <Cyl key={y} r={i ? 0.02 : 0.17} rTop={i ? 0.17 : 0.02} h={0.016} position={[-0.62, y, -0.02]} material={brass} segments={30} />
      ))}
      <Cyl r={0.215} rTop={0.02} h={0.026} position={[-0.5, 1.2, 0.36]} rotation={[-0.2, 0, 0.16]} material={brass} segments={32} />
      <Cyl r={0.235} rTop={0.02} h={0.028} position={[0.6, 1.14, 0.3]} rotation={[-0.2, 0, -0.18]} material={brass} segments={32} />
      <Cyl r={0.02} h={0.42} position={[0, 0.21, -0.45]} material={CHROME} segments={12} />
      <Cyl r={0.16} rTop={0.13} h={0.02} position={[0, 0.012, -0.45]} material={DARK} segments={20} />
      <Cyl r={0.16} h={0.08} position={[0, 0.46, -0.45]} material={DARK} segments={26} />
    </group>
  )
}

const benchFrame = () =>
  cached('weight-bench', () => {
    const parts: Part[] = []
    for (const s of [-1, 1]) {
      parts.push({ g: boxG(0.05, 1.02, 0.05), p: [s * 0.46, 0.52, -0.5] }, { g: boxG(0.05, 0.05, 0.46), p: [s * 0.46, 0.025, -0.44] })
      parts.push({ g: boxG(0.05, 0.03, 0.09), p: [s * 0.46, 1.0, -0.45] }, { g: boxG(0.05, 0.08, 0.02), p: [s * 0.46, 1.03, -0.41] })
    }
    parts.push({ g: boxG(0.92, 0.05, 0.05), p: [0, 0.12, -0.5] }, { g: boxG(0.05, 0.05, 1.1), p: [0, 0.34, 0.06] })
    parts.push({ g: boxG(0.05, 0.34, 0.05), p: [0, 0.18, 0.5] }, { g: boxG(0.4, 0.04, 0.05), p: [0, 0.02, 0.5] }, { g: boxG(0.05, 0.3, 0.05), p: [0, 0.22, -0.46] })
    return merge(parts)
  })
const barbell = () =>
  cached('barbell', () => {
    const parts: Part[] = [{ g: cylG(0.014, 1.7, 12), r: [0, 0, Math.PI / 2], c: '#cfd4dc' }]
    for (const s of [-1, 1]) {
      parts.push({ g: cylG(0.19, 0.04, 30), p: [s * 0.62, 0, 0], r: [0, 0, Math.PI / 2], c: '#2a2c33' })
      parts.push({ g: cylG(0.15, 0.035, 28), p: [s * 0.665, 0, 0], r: [0, 0, Math.PI / 2], c: '#e2564b' })
      parts.push({ g: cylG(0.11, 0.03, 26), p: [s * 0.702, 0, 0], r: [0, 0, Math.PI / 2], c: '#f5c04a' })
      parts.push({ g: cylG(0.026, 0.03, 14), p: [s * 0.735, 0, 0], r: [0, 0, Math.PI / 2], c: '#8d93ae' })
    }
    return merge(parts)
  })

/** Weight bench with a loaded barbell on its uprights. Pad color Item.body. */
export function WeightBench({ v }: P) {
  return (
    <group>
      <M g={benchFrame()} m={mat('#3a3f50', { roughness: 0.5 })} />
      <Box size={[0.3, 0.08, 1.22]} position={[0, 0.41, 0.06]} color={v.opts.body ?? '#1f2440'} radius={0.035} />
      <M g={barbell()} m={vcMat(0.45)} position={[0, 1.035, -0.45]} />
    </group>
  )
}

/* ---------- garden ---------- */

const wood = (color: string) => cached(`wood${color}`, () => new THREE.MeshStandardMaterial({ map: woodGrainTexture(), color, roughness: 0.75 }))

/** Vegetables of a raised bed along its length L: a row of lettuces, tomatoes on stakes and carrot tops, one merged mesh */
function vegetables(L: number) {
  return cached(`veg-${L.toFixed(2)}`, () => {
    const r = rng(7)
    const parts: Part[] = []
    const row = (step: number, plant: (x: number, i: number) => void) => {
      const n = Math.max(1, Math.floor((L - 0.24) / step))
      for (let i = 0; i < n; i++) plant(((i + 0.5) / n - 0.5) * (L - 0.2), i)
    }
    const Y = 0.36
    row(0.26, (x, i) => {
      const c = i % 2 ? '#9ccf6a' : '#6fae58'
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU
        parts.push({ g: icoG(0.06, 1), p: [x + Math.cos(a) * 0.05, Y + 0.03, 0.26 + Math.sin(a) * 0.05], s: [1, 0.55, 1], r: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], c })
      }
      parts.push({ g: icoG(0.045, 1), p: [x, Y + 0.06, 0.26], c: '#c6e59a' })
    })
    row(0.4, (x) => {
      const h = 0.62 + r() * 0.12
      parts.push(rod([x, Y - 0.05, -0.24], [x, Y + h + 0.06, -0.24], 0.01, '#c9a06c', 6))
      for (let k = 0; k < 9; k++) parts.push({ g: icoG(0.055 + r() * 0.03, 0), p: [x + (r() - 0.5) * 0.2, Y + 0.1 + (k / 9) * h, -0.24 + (r() - 0.5) * 0.18], s: [1, 0.6, 1], c: k % 2 ? C.leaf : C.leafDark })
      for (let k = 0; k < 6; k++) parts.push({ g: icoG(0.027, 1), p: [x + (r() - 0.5) * 0.22, Y + 0.14 + r() * (h - 0.2), -0.24 + (r() < 0.5 ? -1 : 1) * (0.07 + r() * 0.04)], c: r() < 0.7 ? '#e2452f' : '#f0a63a' })
    })
    row(0.14, (x) => {
      parts.push({ g: cylG(0.018, 0.03, 10), p: [x, Y + 0.008, 0.02], c: '#f0863a' })
      for (let k = 0; k < 4; k++) parts.push(rod([x, Y + 0.01, 0.02], [x + (r() - 0.5) * 0.1, Y + 0.13 + r() * 0.05, 0.02 + (r() - 0.5) * 0.1], 0.005, '#5f9e50', 5))
    })
    return merge(parts)
  })
}

/**
 * Raised vegetable bed: lettuce, carrots and tomatoes in a wooden box. Length Item.len. It is watered while the bound valve or
 * pump is on, and the soil is dark when wet and pale when a moisture sensor reads under 25 %.
 */
export function VegetableBed({ v }: P) {
  const L = v.opts.len ?? CATALOG.vegetableBed.size[0]
  const board = wood('#c9a06c')
  const all = entitiesOf(v)
  const wet = soilMoisture(all)
  const watering = all.some((e) => ['valve', 'switch'].includes(domainOf(e.entity_id)) && isActive(e))
  const soil = watering ? '#3f2c1d' : wet == null ? '#5f4330' : wet < 25 ? '#a3835f' : wet > 60 ? '#463020' : '#5f4330'
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s}>
          {[0.09, 0.27].map((y) => (
            <Box key={y} size={[L, 0.17, 0.04]} position={[0, y, s * 0.43]} material={board} />
          ))}
          {[0.09, 0.27].map((y) => (
            <Box key={`e${y}`} size={[0.04, 0.17, 0.82]} position={[s * (L / 2 - 0.02), y, 0]} material={board} />
          ))}
        </group>
      ))}
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => <Box key={`${x}${z}`} size={[0.06, 0.4, 0.06]} position={[x * (L / 2 - 0.05), 0.2, z * 0.4]} material={board} />))}
      <Box size={[L - 0.08, 0.04, 0.82]} position={[0, 0.33, 0]} color={soil} />
      <Cyl r={0.008} h={L - 0.14} position={[0, 0.356, 0.13]} rotation-z={Math.PI / 2} color="#2a2c33" segments={8} shadow={false} />
      <M g={vegetables(L)} m={vcMat(0.8, true)} />
      {[-0.28, 0.28].map((k) => (
        <group key={k} position={[k * L, 0, 0]}>
          <Mist active={watering} y={0.42} size={0.5} color="#bfe0ff" />
        </group>
      ))}
    </group>
  )
}

/** Opening of the pizza oven: an arch, seen from the front */
const ovenArch = (k: number) =>
  geo(`oven-arch-${k}`, () => {
    const w = 0.17 * k
    return new THREE.ShapeGeometry(new THREE.Shape().moveTo(-w, 0).lineTo(w, 0).lineTo(w, 0.1).absarc(0, 0.1, w, 0, Math.PI, false).lineTo(-w, 0), 18)
  })
const ovenFront = () =>
  cached('oven-front', () => {
    const parts: Part[] = []
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI
      parts.push({ g: boxG(0.055, 0.075, 0.1), p: [Math.cos(a) * 0.21, 0.1 + Math.sin(a) * 0.21, 0], r: [0, 0, a + Math.PI / 2], c: i % 2 ? '#b8603f' : '#a5523a' })
    }
    for (const s of [-1, 1]) parts.push({ g: boxG(0.075, 0.1, 0.1), p: [s * 0.21, 0.04, 0], c: '#a5523a' })
    return merge(parts)
  })
const stackedLogs = (w: number, rows: number, d: number, seed: number) =>
  cached(`logs-${w.toFixed(2)}-${rows}-${seed}`, () => {
    const r = rng(seed)
    const parts: Part[] = []
    const R = 0.05
    for (let y = 0; y < rows; y++) {
      const n = Math.floor((w - R * 2) / (R * 2.05)) + (y % 2 ? 0 : 1)
      for (let i = 0; i < n; i++) {
        const k = 0.82 + r() * 0.2
        const x = (i - (n - 1) / 2) * R * 2.05
        const len = d * (0.9 + r() * 0.1)
        const at: V3 = [x, R + y * R * 1.78, (r() - 0.5) * 0.02]
        parts.push({ g: cylG(R * k, len, 9), p: at, r: [Math.PI / 2, 0, 0], c: ['#7a5236', '#8a5f40', '#6b4630'][Math.floor(r() * 3)] })
        parts.push({ g: cylG(R * k * 0.86, len + 0.006, 9), p: at, r: [Math.PI / 2, 0, 0], c: ['#e2c08f', '#d9b27c', '#ecd0a4'][Math.floor(r() * 3)] })
      }
    }
    return merge(parts)
  })

/** Pizza oven: a domed oven on a brick base with firewood under it; flames and chimney smoke while it is on. Dome color Item.body. */
export function PizzaOven({ v }: P) {
  const dome = mat(bodyOf(v, '#f1e9da'), { roughness: 0.9 })
  const on = heatMode(entitiesOf(v)) === 'heat'
  return (
    <group>
      {[-1, 1].map((s) => (
        <Box key={s} size={[0.14, 0.78, 0.84]} position={[s * 0.38, 0.39, 0]} color="#b56a4c" />
      ))}
      <Box size={[0.64, 0.78, 0.1]} position={[0, 0.39, -0.37]} color="#a5523a" />
      <M g={stackedLogs(0.6, 4, 0.6, 3)} m={vcMat(0.9)} position={[0, 0.01, 0.02]} />
      <Box size={[0.96, 0.08, 0.92]} position={[0, 0.82, 0]} color="#cdd0da" radius={0.012} />
      <mesh position={[0, 0.86, -0.06]} scale={[1, 0.95, 0.95]} geometry={geo('oven-dome', () => new THREE.SphereGeometry(0.42, 32, 16, 0, TAU, 0, Math.PI / 2))} material={dome} castShadow receiveShadow />
      <M g={ovenFront()} m={vcMat(0.9)} position={[0, 0.86, 0.33]} />
      <mesh position={[0, 0.862, 0.342]} geometry={ovenArch(1)} material={mat('#1c1512')} />
      <Cyl r={0.06} h={0.34} position={[0, 1.36, 0.12]} color="#2f3342" segments={18} />
      <Cyl r={0.085} rTop={0.03} h={0.06} position={[0, 1.56, 0.12]} color="#2f3342" segments={18} />
      {on && (
        <group position={[0, 0.86, 0.35]} scale={0.62}>
          <Flames y={0.02} night={v.night} />
        </group>
      )}
      <group position={[0, 0, 0.12]}>
        <Mist active={on} y={1.58} size={0.8} color="#d6d9e2" />
      </group>
    </group>
  )
}

const hoopNet = () =>
  cached('hoop-net', () => {
    const parts: Part[] = []
    const ring = (k: number): [number, number] => [0.225 - k * 0.028, -k * 0.105]
    for (let k = 0; k < 4; k++)
      for (let i = 0; i < 12; i++) {
        const [r0, y0] = ring(k)
        const [r1, y1] = ring(k + 1)
        const a0 = ((i + k * 0.5) / 12) * TAU
        for (const d of [-0.5, 0.5]) {
          const a1 = a0 + (d / 12) * TAU
          parts.push(rod([Math.cos(a0) * r0, y0, Math.sin(a0) * r0], [Math.cos(a1) * r1, y1, Math.sin(a1) * r1], 0.004, undefined, 4))
        }
      }
    return merge(parts)
  })

/** Basketball hoop on a weighted stand: the rim is 3.05 m up, as in a real one; a ball lies beside it. */
export function BasketballHoop({ v }: P) {
  return (
    <group>
      <Box size={[0.8, 0.16, 0.6]} position={[0, 0.08, -0.42]} color="#3a3f50" radius={0.05} />
      <Cyl r={0.055} h={3.0} position={[0, 1.55, -0.42]} color="#3a3f50" segments={18} />
      {[2.95, 3.2].map((y, i) => (
        <Box key={y} size={[0.05, 0.05, 0.42]} position={[0, y, -0.24]} rotation-x={i ? 0.25 : 0} color="#3a3f50" />
      ))}
      <Box size={[1.15, 0.75, 0.035]} position={[0, 3.28, -0.03]} color={C.white} radius={0.012} />
      <Box size={[1.15, 0.03, 0.04]} position={[0, 2.92, -0.028]} color={v.opts.body ?? '#e2564b'} />
      {[3.1, 3.42].map((y) => (
        <Box key={y} size={[0.44, 0.02, 0.004]} position={[0, y, -0.01]} color={v.opts.body ?? '#e2564b'} shadow={false} />
      ))}
      {[-0.21, 0.21].map((x) => (
        <Box key={x} size={[0.02, 0.34, 0.004]} position={[x, 3.26, -0.01]} color={v.opts.body ?? '#e2564b'} shadow={false} />
      ))}
      <Box size={[0.12, 0.06, 0.1]} position={[0, 3.05, 0.03]} color="#f0863a" />
      <mesh position={[0, 3.05, 0.29]} rotation-x={Math.PI / 2} geometry={torus(0.225, 0.011, 32)} material={mat('#f0863a')} castShadow />
      <M g={hoopNet()} m={mat('#f4f5f8')} position={[0, 3.045, 0.29]} />
      <group position={[0.42, 0.12, 0.35]} rotation={[0.4, 0.3, 0.5]}>
        <Ball r={0.12} color="#e07b35" detail={3} />
        {[0, Math.PI / 2].map((a) => (
          <mesh key={a} rotation-y={a} geometry={torus(0.1195, 0.0025, 32)} material={mat('#2a1c14')} />
        ))}
        <mesh rotation-x={Math.PI / 2} geometry={torus(0.1195, 0.0025, 32)} material={mat('#2a1c14')} />
      </group>
    </group>
  )
}

/** Gable roof of the playhouse: two boards meeting at the ridge (along z) */
const PLAY_W = 1.4
/** Gable wall over the front and back, a triangle */
const gableG = () =>
  geo('playhouse-gable', () => new THREE.ExtrudeGeometry(new THREE.Shape().moveTo(-PLAY_W / 2, 0).lineTo(PLAY_W / 2, 0).lineTo(0, 0.5).closePath(), { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015))

/** Playhouse: a small wooden cabin with a door opening and shuttered windows, lit from inside while its light is on. Colors Item.body and Item.top. */
export function Playhouse({ v }: P) {
  const wall = mat(bodyOf(v, '#f5d77e'), { roughness: 0.8 })
  const trim = mat(C.white)
  const roof = mat(v.opts.top ?? '#e2564b', { roughness: 0.8 })
  const lamp = lampOf(entitiesOf(v))
  const pane = useLitMaterial('#9fc4e6', Boolean(lamp), lamp?.color ?? '#ffd9a0', lamp?.level ?? 1, 1.5)
  const H = 1.15
  const D = 1.3
  const slope = Math.hypot(PLAY_W / 2 + 0.12, 0.58)
  const a = Math.atan2(0.5, PLAY_W / 2)
  return (
    <group>
      <Box size={[PLAY_W + 0.1, 0.06, D + 0.1]} position={[0, 0.03, 0]} material={wood('#c9a06c')} />
      <Box size={[PLAY_W, H, 0.03]} position={[0, H / 2 + 0.05, -D / 2]} material={wall} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box size={[0.03, H, D]} position={[(s * PLAY_W) / 2, H / 2 + 0.05, 0]} material={wall} />
          {/* window with shutters on each side */}
          <Box size={[0.012, 0.34, 0.34]} position={[s * (PLAY_W / 2 + 0.016), 0.74, 0]} material={pane} shadow={false} />
          <Box size={[0.018, 0.34, 0.02]} position={[s * (PLAY_W / 2 + 0.02), 0.74, 0]} material={trim} shadow={false} />
          <Box size={[0.018, 0.02, 0.34]} position={[s * (PLAY_W / 2 + 0.02), 0.74, 0]} material={trim} shadow={false} />
          {[-1, 1].map((z) => (
            <Box key={z} size={[0.02, 0.38, 0.14]} position={[s * (PLAY_W / 2 + 0.018), 0.74, z * 0.25]} material={roof} shadow={false} />
          ))}
          <Box size={[slope, 0.035, D + 0.28]} position={[(s * (PLAY_W / 2 + 0.08)) / 2, H + 0.05 + 0.245, 0]} rotation-z={-s * a} material={roof} />
        </group>
      ))}
      {/* front: wall pieces around the door opening, a half door */}
      <Box size={[0.3, H, 0.03]} position={[-0.55, H / 2 + 0.05, D / 2]} material={wall} />
      <Box size={[0.52, H, 0.03]} position={[0.44, H / 2 + 0.05, D / 2]} material={wall} />
      <Box size={[0.6, 0.14, 0.03]} position={[-0.12, H - 0.02, D / 2]} material={wall} />
      <Box size={[0.28, 0.3, 0.012]} position={[0.44, 0.76, D / 2 + 0.018]} material={pane} shadow={false} />
      <Box size={[0.28, 0.02, 0.02]} position={[0.44, 0.76, D / 2 + 0.024]} material={trim} shadow={false} />
      <Box size={[0.02, 0.3, 0.02]} position={[0.44, 0.76, D / 2 + 0.024]} material={trim} shadow={false} />
      <Box size={[0.34, 0.1, 0.1]} position={[0.44, 0.55, D / 2 + 0.06]} material={trim} />
      {[-0.1, 0, 0.1].map((x, i) => (
        <Ball key={x} r={0.055} position={[0.44 + x, 0.64, D / 2 + 0.06]} color={['#ff8a7a', '#f5c04a', '#f2b8c6'][i]} detail={1} flat />
      ))}
      <group position={[-0.39, 0.06, D / 2 + 0.015]} rotation-y={-0.9}>
        <Box size={[0.5, 0.52, 0.025]} position={[0.25, 0.26, 0]} material={roof} />
      </group>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, H + 0.05, (s * D) / 2]} geometry={gableG()} material={wall} castShadow receiveShadow />
      ))}
      {lamp && <Glow position={[0, 0.8, D / 2 + 0.1]} color={lamp.color} opacity={lamp.level * (v.night ? 0.6 : 0.25)} size={1.5} />}
    </group>
  )
}

const eggBasket = () =>
  cached('egg-basket', () => {
    const parts: Part[] = []
    const A = 0.44
    const B = 0.58
    // Wicker: hoops around the egg and ribs from its bottom to its top, left open at the front
    const open = (y: number) => 0.95 - Math.min(0.55, Math.abs(y) * 0.7)
    const at = (y: number, a: number): V3 => {
      const k = Math.sqrt(Math.max(0, 1 - (y / B) ** 2)) * A
      return [Math.sin(a) * k, y, Math.cos(a) * k]
    }
    for (let j = 0; j <= 12; j++) {
      const y = -B * 0.94 + (j / 12) * B * 1.88
      const o = y > -0.3 ? open(y) : 0
      const n = 20
      for (let i = 0; i < n; i++) parts.push(rod(at(y, o + (i / n) * (TAU - 2 * o)), at(y, o + ((i + 1) / n) * (TAU - 2 * o)), 0.009, undefined, 5))
    }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU
      const front = Math.min(a, TAU - a)
      for (let j = 0; j < 10; j++) {
        const y0 = -B * 0.96 + (j / 10) * B * 1.92
        const y1 = y0 + B * 0.192
        if (front < 0.95 && y1 > -0.3 && front < open((y0 + y1) / 2)) continue
        parts.push(rod(at(y0, a), at(y1, a), 0.007, undefined, 5))
      }
    }
    return merge(parts)
  })
const eggStand = () =>
  cached('egg-stand', () => {
    const parts: Part[] = [{ g: new THREE.TorusGeometry(0.47, 0.02, 8, 40), p: [0, 0.02, 0], r: [Math.PI / 2, 0, 0] }]
    // One curved pole from the back of the ring over the top
    const p = (k: number): V3 => {
      if (k < 0.35) return [0, 0.02 + (k / 0.35) * 1.05, -0.47 - Math.sin((k / 0.35) * 1.5) * 0.03]
      const a = ((k - 0.35) / 0.65) * (Math.PI / 2)
      return [0, 1.07 + Math.sin(a) * 0.88, -0.5 + (1 - Math.cos(a)) * 0.5]
    }
    for (let i = 0; i < 18; i++) parts.push(rod(p(i / 18), p((i + 1) / 18), 0.022, undefined, 10))
    parts.push(rod([0, 1.95, 0], [0, 1.6, 0], 0.007))
    return merge(parts)
  })

/** Hanging egg chair: a wicker basket with cushions on a curved stand, for the garden or a room. Cushion color Item.body. */
export function EggChair({ v }: P) {
  const cushion = mat(v.opts.body ?? '#efe4cf', { roughness: 0.9 })
  return (
    <group>
      <M g={eggStand()} m={DARK} />
      <M g={eggBasket()} m={mat('#a8865e', { roughness: 0.85 })} position={[0, 1.03, 0.02]} />
      <Cyl r={0.33} h={0.12} position={[0, 0.64, 0.04]} material={cushion} segments={28} />
      <Box size={[0.52, 0.5, 0.12]} position={[0, 0.94, -0.22]} rotation-x={-0.2} material={cushion} radius={0.055} />
      <Box size={[0.26, 0.24, 0.1]} position={[0.14, 0.84, -0.06]} rotation={[-0.25, -0.2, 0.15]} color={C.mint} radius={0.045} />
    </group>
  )
}

/** Firewood rack: split logs stacked under a small roof. Width Item.len. */
export function FirewoodRack({ v }: P) {
  const L = v.opts.len ?? CATALOG.firewoodRack.size[0]
  const frame = wood('#a97c50')
  return (
    <group>
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => <Box key={`${x}${z}`} size={[0.06, z < 0 ? 1.28 : 1.42, 0.06]} position={[x * (L / 2 - 0.05), z < 0 ? 0.64 : 0.71, z * 0.17]} material={frame} />))}
      {[-1, 1].map((z) => (
        <Box key={z} size={[L - 0.1, 0.06, 0.05]} position={[0, 0.09, z * 0.13]} material={frame} />
      ))}
      <Box size={[L + 0.12, 0.03, 0.56]} position={[0, 1.37, 0]} rotation-x={-0.36} color="#5d6274" />
      <M g={stackedLogs(L - 0.16, 10, 0.36, 11)} m={vcMat(0.9)} position={[0, 0.12, 0]} />
    </group>
  )
}

const caravanShell = () =>
  cached('caravan-shell', () => {
    // Side outline (z to the front, y up), drawn across the width
    const s = new THREE.Shape()
    s.moveTo(-2.1, 0.42).lineTo(1.95, 0.42).bezierCurveTo(2.16, 0.46, 2.2, 0.9, 2.12, 1.3).bezierCurveTo(2.02, 1.95, 1.8, 2.42, 1.35, 2.46).lineTo(-1.7, 2.46).bezierCurveTo(-2.05, 2.44, -2.14, 2.2, -2.16, 1.8).lineTo(-2.2, 0.8).bezierCurveTo(-2.2, 0.55, -2.18, 0.45, -2.1, 0.42)
    return new THREE.ExtrudeGeometry(s, { depth: 1.98, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3, curveSegments: 12 }).translate(0, 0, -0.99).rotateY(-Math.PI / 2)
  })
/** Window of the caravan: rounded pane on a side (x) or at an end (z) */
const caravanPane = (w: number, h: number) => cached(`cpane-${w}-${h}`, () => rboxG(0.02, h, w, 0.01))

/**
 * Caravan (4.9 m with its drawbar): rounded body with a colored stripe, windows that light up while its light is on, a door
 * with a step on the right side. Stripe color Item.body.
 */
export function Caravan({ v }: P) {
  const stripe = mat(bodyOf(v, '#3f56e0'), { roughness: 0.5 })
  const shell = mat(v.unavailable ? '#d4d8e2' : '#f6f6f2', { roughness: 0.45 })
  const lamp = lampOf(entitiesOf(v))
  const pane = useLitMaterial('#3d4a66', Boolean(lamp), lamp?.color ?? '#ffd9a0', lamp?.level ?? 1, 1.3)
  return (
    <group position={[0, 0, -0.25]}>
      <M g={caravanShell()} m={shell} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box size={[0.012, 0.16, 4.06]} position={[s * 1.056, 0.86, -0.05]} material={stripe} shadow={false} />
          <Box size={[0.012, 0.05, 4.08]} position={[s * 1.056, 1.01, -0.05]} color={C.sun} shadow={false} />
          <M g={caravanPane(0.95, 0.56)} m={pane} position={[s * 1.058, 1.62, 1.0]} shadow={false} />
          <M g={caravanPane(0.8, 0.5)} m={pane} position={[s * 1.058, 1.62, -1.45]} shadow={false} />
          <Cyl r={0.33} h={0.2} position={[s * 0.96, 0.33, -0.25]} rotation-z={Math.PI / 2} color="#23252b" segments={28} />
          <Cyl r={0.19} h={0.21} position={[s * 0.965, 0.33, -0.25]} rotation-z={Math.PI / 2} material={CHROME} segments={24} />
          <Box size={[0.03, 0.16, 0.92]} position={[s * 1.05, 0.68, -0.25]} material={shell} radius={0.014} />
        </group>
      ))}
      {/* door with a round window and a step */}
      <Box size={[0.014, 1.72, 0.66]} position={[1.056, 1.36, -0.25]} color="#e6e9f1" radius={0.006} shadow={false} />
      <M g={caravanPane(0.34, 0.5)} m={pane} position={[1.064, 1.78, -0.25]} shadow={false} />
      <Box size={[0.02, 0.1, 0.03]} position={[1.075, 1.32, -0.02]} material={DARK} shadow={false} />
      <Box size={[0.26, 0.18, 0.5]} position={[1.0, 0.1, -0.25]} material={DARK} radius={0.012} />
      {/* front window, roof hatch, tail lights and the drawbar with its jockey wheel */}
      <group position={[0, 1.66, 2.1]} rotation-x={-0.24}>
        <Box size={[1.5, 0.56, 0.02]} material={pane} radius={0.009} shadow={false} />
      </group>
      <Box size={[0.6, 0.08, 0.6]} position={[0, 2.56, 0.3]} color="#dfe3ec" radius={0.03} />
      {[-1, 1].map((s) => (
        <Box key={s} size={[0.12, 0.22, 0.02]} position={[s * 0.82, 0.78, -2.265]} color={C.alarm} shadow={false} />
      ))}
      <M g={drawbar()} m={DARK} />
      {lamp && <Glow position={[1.2, 1.6, 0.4]} color={lamp.color} opacity={v.night ? 0.5 : 0.12} size={2.4} />}
      <Box size={[1.9, 0.02, 4.1]} position={[0, 0.4, -0.05]} material={clear('#2a2c33', 0.9)} shadow={false} raycast={noHit} />
    </group>
  )
}
const drawbar = () =>
  cached('drawbar', () =>
    merge([rod([-0.55, 0.42, 2.05], [0, 0.42, 2.66], 0.035), rod([0.55, 0.42, 2.05], [0, 0.42, 2.66], 0.035), rod([0, 0.1, 2.5], [0, 0.72, 2.5], 0.025), { g: cylG(0.1, 0.06, 20), p: [0, 0.1, 2.5], r: [0, 0, Math.PI / 2] }, { g: icoG(0.05, 2), p: [0, 0.44, 2.68] }]),
  )

const snowmanParts = () =>
  cached('snowman', () => {
    const coal = '#23252b'
    const parts: Part[] = [
      { g: icoG(0.36, 3), p: [0, 0.32, 0], s: [1, 0.92, 1], c: '#fbfcff' },
      { g: icoG(0.26, 3), p: [0, 0.82, 0], c: '#fbfcff' },
      { g: icoG(0.185, 3), p: [0, 1.2, 0], c: '#fbfcff' },
      { g: cylG(0.028, 0.2, 10, 0.002), p: [0, 1.2, 0.26], r: [Math.PI / 2, 0, 0], c: '#f0863a' },
      { g: cylG(0.19, 0.02, 26), p: [0, 1.345, -0.01], r: [-0.06, 0, 0.05], c: coal },
      { g: cylG(0.125, 0.19, 26), p: [0.005, 1.44, -0.015], r: [-0.06, 0, 0.05], c: coal },
      rod([0.2, 0.9, 0], [0.56, 1.14, 0.06], 0.014, '#6b4630', 6), rod([0.45, 1.065, 0.045], [0.55, 1.04, 0.1], 0.009, '#6b4630', 5),
      rod([-0.2, 0.9, 0], [-0.55, 1.08, 0.1], 0.014, '#6b4630', 6), rod([-0.44, 1.02, 0.07], [-0.5, 1.15, 0.04], 0.009, '#6b4630', 5),
    ]
    for (const s of [-1, 1]) parts.push({ g: icoG(0.02, 1), p: [s * 0.065, 1.25, 0.168], c: coal })
    for (let i = 0; i < 5; i++) parts.push({ g: icoG(0.012, 1), p: [(i - 2) * 0.035, 1.125 + Math.abs(i - 2) * 0.011, 0.168], c: coal })
    for (const y of [0.72, 0.83, 0.94]) parts.push({ g: icoG(0.02, 1), p: [0, y, Math.sqrt(0.26 ** 2 - (y - 0.82) ** 2) + 0.002], c: coal })
    return merge(parts)
  })

/** Snowman with a hat, a carrot nose and a scarf (Item.body). */
export function Snowman({ v }: P) {
  const scarf = mat(v.opts.body ?? '#e2564b', { roughness: 0.95 })
  return (
    <group>
      <M g={snowmanParts()} m={vcMat(0.9)} />
      <mesh position={[0, 1.04, 0]} rotation-x={Math.PI / 2} geometry={torus(0.155, 0.038, 28)} material={scarf} castShadow />
      <Box size={[0.085, 0.3, 0.03]} position={[0.1, 0.89, 0.215]} rotation={[-0.12, 0, 0.1]} material={scarf} radius={0.012} />
    </group>
  )
}
