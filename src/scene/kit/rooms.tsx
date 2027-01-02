import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { formatNumber } from '@/i18n'
import { CATALOG } from '@/model/catalog'
import { BREAKERS, breakers, DESK_H, deskHeight, heatMode, hoodState, meterState } from '@/model/household'
import { Glow, Mist, Spin, useLitMaterial } from './effects'
import { Carcass, SwingDoor } from './furniture'
import { boxG, cached, cylG, icoG, merge, rboxG, rod, vcMat, type Part, type V3 } from './merge'
import { C } from './palette'
import { Ball, Box, Cyl, M, mat } from './primitives'
import { bodyOf, clear, disc, entitiesOf, geo, glowing, noHit, plane, TAU, torus, useDisplay, useEase, type P } from './shared'
import { softRectTexture } from './textures'

/*
 * More items for the rooms: kitchen (range hood, stand mixer, dish rack), heating and utilities (heat pump, water and gas
 * meter, breaker panel, underfloor heating), the kids' room, living room and office, bathroom. Same local convention as
 * kit/household.tsx. State logic that the checks test lives in model/household.ts.
 */

const STEEL = mat('#c9cdd6', { roughness: 0.35, metalness: 0.35 })
const CHROME = mat('#dfe3ea', { roughness: 0.25, metalness: 0.3 })
const COPPER = mat('#c07a4a', { roughness: 0.4, metalness: 0.35 })
const WATER = mat('#bfe0ff', { roughness: 0.15 })

/** Side walls slanting from one rectangle up to a smaller one (w0 × d0 below, w1 × d1 above, its center moved by dz) */
function taperG(w0: number, d0: number, w1: number, d1: number, h: number, dz = 0) {
  const g = new THREE.BoxGeometry(1, h, 1)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const top = p.getY(i) > 0
    p.setX(i, p.getX(i) * (top ? w1 : w0))
    p.setZ(i, p.getZ(i) * (top ? d1 : d0) + (top ? dz : 0))
  }
  g.computeVertexNormals()
  return g
}

/* ---------- kitchen ---------- */

/**
 * Range hood (on the wall over a stove, 1.6 m up): canopy, chimney and filter. Its lamps follow the bound light in its color;
 * while the fan runs the steam from the pans is drawn up into it. Width Item.len; the stove below hides its own built-in hood
 * (ItemNode > hooded).
 */
export function RangeHood({ v }: P) {
  const W = v.opts.len ?? CATALOG.rangeHood.size[0]
  const { lamp, speed } = hoodState(entitiesOf(v))
  const body = v.opts.body || v.unavailable ? mat(bodyOf(v, '#c9cdd6'), { roughness: 0.4, metalness: 0.2 }) : STEEL
  const bulb = useLitMaterial('#eef0f6', Boolean(lamp), lamp?.color ?? '#ffe2b8', lamp?.level ?? 1, 2)
  const canopy = geo(`hood${W.toFixed(2)}`, () => taperG(W, 0.5, 0.28, 0.26, 0.2, -0.12))
  const Y = 1.6
  return (
    <group>
      <Box size={[W, 0.06, 0.5]} position={[0, Y + 0.03, 0]} material={body} radius={0.008} />
      <M g={canopy} m={body} position={[0, Y + 0.16, 0]} />
      <Box size={[0.28, 0.7, 0.26]} position={[0, Y + 0.59, -0.12]} material={body} />
      <Box size={[W - 0.06, 0.008, 0.36]} position={[0, Y - 0.002, -0.04]} color="#6d7282" shadow={false} />
      {[-0.24, 0.24].map((k) => (
        <mesh key={k} position={[k * W * 1.2, Y - 0.003, 0.19]} rotation-x={Math.PI / 2} geometry={disc(0.028, 20)} material={bulb} />
      ))}
      {[-0.06, 0, 0.06].map((x, i) => (
        <Box key={x} size={[0.026, 0.014, 0.006]} position={[x, Y + 0.03, 0.251]} material={glowing(C.ok, speed > 0 && i < Math.ceil(speed * 3), 1.4)} shadow={false} />
      ))}
      {lamp && <Glow position={[0, Y - 0.14, 0.05]} color={lamp.color} opacity={lamp.level * (v.night ? 0.6 : 0.25)} size={0.9} />}
      <group position={[0, 0, -0.02]}>
        <Mist active={speed > 0} y={0.98} size={0.75} color="#eef3ff" />
      </group>
    </group>
  )
}

/** Stand mixer (on a counter): the whisk turns in its steel bowl while it is on. Color Item.body. */
export function StandMixer({ v }: P) {
  const body = mat(bodyOf(v, '#e2564b'), { roughness: 0.35 })
  return (
    <group>
      <Box size={[0.2, 0.035, 0.34]} position={[0, 0.0175, 0]} material={body} radius={0.015} />
      <Box size={[0.1, 0.22, 0.1]} position={[0, 0.13, -0.11]} material={body} radius={0.03} />
      <Box size={[0.12, 0.12, 0.32]} position={[0, 0.3, 0.0]} material={body} radius={0.055} />
      <Cyl r={0.035} h={0.02} position={[0, 0.3, 0.165]} rotation-x={Math.PI / 2} material={CHROME} segments={20} />
      <Box size={[0.124, 0.014, 0.24]} position={[0, 0.285, -0.01]} material={CHROME} shadow={false} />
      <Ball r={0.014} position={[0.066, 0.255, -0.09]} material={glowing(C.ok, v.on, 1.4)} shadow={false} />
      <mesh position={[0, 0.105, 0.065]} geometry={geo('mixer-bowl', () => new THREE.CylinderGeometry(0.1, 0.065, 0.14, 28, 1, true))} material={BOWL} castShadow receiveShadow />
      <mesh position={[0, 0.045, 0.065]} rotation-x={-Math.PI / 2} geometry={disc(0.067, 24)} material={BOWL} />
      <mesh position={[0, 0.1, 0.065]} rotation-x={-Math.PI / 2} geometry={disc(0.08, 24)} material={mat('#f6ead2')} />
      <group position={[0, 0.19, 0.065]}>
        <Spin speed={v.on ? 13 : 0} axis="y">
          <Cyl r={0.008} h={0.1} position={[0, 0.02, 0]} material={CHROME} segments={8} />
          {[0, 1, 2].map((i) => (
            <mesh key={i} position={[0, -0.05, 0]} rotation-y={(i * Math.PI) / 3} scale={[0.75, 1, 1]} geometry={torus(0.045, 0.002, 18)} material={CHROME} />
          ))}
        </Spin>
      </group>
    </group>
  )
}
const BOWL = new THREE.MeshStandardMaterial({ color: '#dfe3ea', roughness: 0.28, metalness: 0.3, side: THREE.DoubleSide })

const dishRack = () =>
  cached('dish-rack', () => {
    const wire = '#c3c8d4'
    const parts: Part[] = [{ g: rboxG(0.44, 0.018, 0.32, 0.008), p: [0, 0.009, 0], c: '#eef0f4' }]
    for (const y of [0.04, 0.12]) {
      for (const s of [-1, 1]) {
        parts.push(rod([-0.2, y, s * 0.14], [0.2, y, s * 0.14], 0.0035, wire, 6))
        parts.push(rod([s * 0.2, y, -0.14], [s * 0.2, y, 0.14], 0.0035, wire, 6))
      }
    }
    for (let i = 0; i <= 8; i++) for (const s of [-1, 1]) parts.push(rod([-0.2 + i * 0.05, 0.02, s * 0.14], [-0.2 + i * 0.05, 0.12, s * 0.14], 0.0025, wire, 5))
    // Plates standing in the rack, two mugs upside down and a cup with cutlery
    const plates = ['#ffffff', '#ffffff', '#dfe4ff', '#ffffff', '#bfe3d4']
    plates.forEach((c, i) => parts.push({ g: cylG(0.1, 0.01, 28), p: [-0.15 + i * 0.045, 0.125, -0.02], r: [0, 0, Math.PI / 2 - 0.12], c }))
    parts.push({ g: cylG(0.036, 0.08, 18), p: [0.12, 0.062, 0.05], c: '#ff8a7a' }, { g: cylG(0.036, 0.08, 18), p: [0.12, 0.062, -0.04], c: '#f5c04a' })
    parts.push({ g: cylG(0.03, 0.1, 16), p: [0.17, 0.08, -0.11], c: '#9fb0e8' })
    for (const [x, z] of [[0, 0], [0.012, 0.012], [-0.012, 0.008]]) parts.push(rod([0.17 + x, 0.1, -0.11 + z], [0.17 + x * 2.2, 0.2, -0.11 + z * 2], 0.004, '#aab0be', 6))
    return merge(parts)
  })

/** Dish rack (on a counter): plates, mugs and cutlery drying. */
export const DishRack = () => <M g={dishRack()} m={vcMat(0.5)} />

/* ---------- heating and utilities ---------- */

/**
 * Heat pump outdoor unit (on the ground, its back to the wall): a large fan behind a grille, a light strip that is orange
 * while it heats and blue while it cools, two insulated pipes. The fan turns while it works (model/household.ts > heatMode).
 */
export function HeatPump({ v }: P) {
  const mode = heatMode(entitiesOf(v))
  const busy = mode === 'heat' || mode === 'cool'
  const color = mode === 'cool' ? C.cool : C.heat
  const body = bodyOf(v, '#eef0f5')
  const light = useLitMaterial('#8d93ae', busy, color, 1, 2)
  const H = 0.86
  const y0 = 0.08
  const fx = -0.17
  const fy = y0 + H / 2
  const F = 0.17
  return (
    <group>
      {[-0.4, 0.4].map((x) => (
        <Box key={x} size={[0.09, y0, 0.38]} position={[x, y0 / 2, 0]} color={C.inkSoft} />
      ))}
      <Box size={[1.08, H, 0.34]} position={[0, fy, 0]} color={body} radius={0.03} />
      <Cyl r={0.34} h={0.008} position={[fx, fy, F + 0.002]} rotation={[Math.PI / 2, 0, 0]} color="#2f3342" segments={44} shadow={false} />
      <group position={[fx, fy, F + 0.014]}>
        <Spin speed={busy ? 8 : 0}>
          {[0, 1, 2].map((i) => (
            <group key={i} rotation-z={(i * TAU) / 3}>
              <Box size={[0.13, 0.26, 0.005]} position={[0.02, 0.17, 0]} rotation={[0, 0.3, -0.25]} color="#767c94" shadow={false} radius={0.002} />
            </group>
          ))}
          <Cyl r={0.055} h={0.02} rotation={[Math.PI / 2, 0, 0]} color="#4c5162" segments={20} shadow={false} />
        </Spin>
      </group>
      <M g={fanGrille()} m={STEEL} position={[fx, fy, F + 0.03]} shadow={false} />
      <Box size={[0.24, H - 0.1, 0.004]} position={[0.38, fy, F + 0.002]} color="#dfe3ec" shadow={false} />
      <Box size={[0.16, 0.014, 0.006]} position={[0.38, fy + 0.3, F + 0.006]} material={light} shadow={false} />
      {[0.1, 0.2].map((y) => (
        <group key={y}>
          <Cyl r={0.03} h={0.1} position={[0.58, y0 + y, -0.08]} rotation-z={Math.PI / 2} color="#3a3f50" segments={14} />
          <Cyl r={0.03} h={y0 + y} position={[0.62, (y0 + y) / 2, -0.08]} color="#3a3f50" segments={14} />
        </group>
      ))}
      {busy && <Glow position={[0.38, fy + 0.3, F + 0.05]} color={color} opacity={v.night ? 0.4 : 0.15} size={0.4} />}
    </group>
  )
}
const fanGrille = () =>
  cached('heat-pump-grille', () => {
    const parts: Part[] = [0.335, 0.26, 0.185, 0.11].map((r) => ({ g: new THREE.TorusGeometry(r, 0.004, 6, 44) }))
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU
      parts.push(rod([Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0], [Math.cos(a) * 0.335, Math.sin(a) * 0.335, 0], 0.003, undefined, 5))
    }
    return merge(parts)
  })

/** Reading of a meter with its unit, short enough for the small display */
function readingOf(value: number | null, unit: string) {
  return value == null ? '---' : `${formatNumber(Math.abs(value) >= 1000 ? Math.round(value) : Math.round(value * 10) / 10, 1)} ${unit}`.trim()
}

/**
 * Water meter (low on the wall): a brass body in a copper pipe between two taps; the display shows the bound reading and the
 * small red wheel turns while water flows (a flow rate sensor above zero).
 */
export function WaterMeter({ v }: P) {
  const { value, unit, flowing } = meterState(entitiesOf(v))
  const live = v.bound && !v.unavailable
  const lcd = useDisplay(live ? readingOf(value, unit) : '---', live ? 'lcd' : 'off')
  const Y = 0.55
  return (
    <group position={[0, Y, 0]}>
      <Cyl r={0.017} h={0.44} rotation-z={Math.PI / 2} position={[0, 0, -0.02]} material={COPPER} segments={14} />
      {[-0.17, 0.17].map((x) => (
        <group key={x} position={[x, 0, -0.02]}>
          <Cyl r={0.026} h={0.05} rotation-z={Math.PI / 2} material={mat('#c9a24a', { roughness: 0.4, metalness: 0.3 })} segments={14} />
          <Cyl r={0.006} h={0.04} position={[0, 0.035, 0]} material={STEEL} segments={8} />
          <Box size={[0.07, 0.012, 0.016]} position={[0, 0.058, 0]} color="#3f7be0" radius={0.005} />
        </group>
      ))}
      <Cyl r={0.062} h={0.07} rotation-x={Math.PI / 2} position={[0, 0, 0]} material={mat('#c9a24a', { roughness: 0.4, metalness: 0.3 })} segments={28} />
      <Cyl r={0.068} h={0.014} rotation-x={Math.PI / 2} position={[0, 0, 0.04]} color="#2f6fd6" segments={28} />
      <mesh position={[0, 0.014, 0.0475]} geometry={plane(0.1, 0.036)} material={lcd} />
      <group position={[0, -0.03, 0.049]}>
        <Spin speed={flowing ? 7 : 0}>
          {[0, 1, 2].map((i) => (
            <Box key={i} size={[0.026, 0.005, 0.002]} rotation-z={(i * Math.PI) / 3} color={C.alarm} shadow={false} />
          ))}
        </Spin>
      </group>
    </group>
  )
}

/** Gas meter (on the wall): two pipes from above into a cream housing; the display shows the bound reading. Color Item.body. */
export function GasMeter({ v }: P) {
  const { value, unit } = meterState(entitiesOf(v))
  const live = v.bound && !v.unavailable
  const lcd = useDisplay(live ? readingOf(value, unit) : '---', live ? 'lcd' : 'off')
  const body = mat(bodyOf(v, '#e6dfcb'), { roughness: 0.55 })
  const Y = 1.16
  return (
    <group>
      <Box size={[0.3, 0.26, 0.17]} position={[0, Y, 0]} material={body} radius={0.045} />
      <Box size={[0.31, 0.014, 0.176]} position={[0, Y + 0.02, 0]} color="#bdb59d" radius={0.006} shadow={false} />
      <Box size={[0.19, 0.08, 0.012]} position={[0, Y + 0.075, 0.084]} color="#2a2d38" radius={0.006} shadow={false} />
      <mesh position={[0, Y + 0.075, 0.0915]} geometry={plane(0.165, 0.06)} material={lcd} />
      <Box size={[0.07, 0.05, 0.004]} position={[-0.07, Y - 0.06, 0.086]} color={C.white} shadow={false} />
      <Box size={[0.03, 0.03, 0.004]} position={[0.08, Y - 0.06, 0.086]} rotation-z={Math.PI / 4} color={C.sun} shadow={false} />
      {[-0.09, 0.09].map((x) => (
        <group key={x}>
          <Cyl r={0.026} h={0.03} position={[x, Y + 0.14, 0]} material={STEEL} segments={16} />
          <Cyl r={0.017} h={0.25} position={[x, Y + 0.27, 0]} color="#e8c23c" segments={14} />
        </group>
      ))}
    </group>
  )
}

/**
 * Breaker panel (on the wall): two rows of eight breakers behind a tinted lid. The bound switches and sensors are breakers in
 * their order: up and green while on, down and amber while off (model/household.ts > breakers).
 */
export function BreakerPanel({ v }: P) {
  const list = breakers(entitiesOf(v))
  const body = bodyOf(v, '#f1f2f6')
  const Y = 1.5
  return (
    <group position={[0, Y, 0]}>
      <Box size={[0.42, 0.6, 0.07]} position={[0, 0, -0.01]} color={body} radius={0.015} />
      <Box size={[0.36, 0.5, 0.004]} position={[0, 0, 0.026]} color="#d9dce6" shadow={false} />
      {list.map((b, i) => {
        const row = i < BREAKERS / 2 ? 0 : 1
        const x = -0.147 + (i % (BREAKERS / 2)) * 0.042
        const y = row ? -0.11 : 0.11
        return (
          <group key={i} position={[x, y, 0.036]}>
            <Box size={[0.037, 0.13, 0.018]} color={C.white} radius={0.003} shadow={false} />
            <Box size={[0.016, 0.03, 0.02]} position={[0, b.on ? 0.014 : -0.014, 0.014]} color={b.bound && !b.on ? C.warn : '#2f3a66'} shadow={false} />
            <Box size={[0.022, 0.008, 0.003]} position={[0, 0.048, 0.01]} material={glowing(b.on ? C.ok : C.warn, b.bound, 1.5)} shadow={false} />
          </group>
        )
      })}
      <Box size={[0.38, 0.52, 0.004]} position={[0, 0, 0.066]} material={clear('#aebbd8', 0.18, 0.05)} shadow={false} raycast={noHit} />
      <Box size={[0.05, 0.02, 0.01]} position={[0, -0.25, 0.07]} color={C.inkSoft} shadow={false} />
    </group>
  )
}

/** Heating pipe laid in loops over w × d (m), 20 cm apart: one flat tube, built once per size. */
function heatingLoop(w: number, d: number) {
  return cached(`loop-${w.toFixed(2)}-${d.toFixed(2)}`, () => {
    const n = Math.max(2, Math.round((w - 0.1) / 0.2))
    const step = (w - 0.1) / n
    const r = step / 2
    const z0 = d / 2 - 0.05 - r
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= n; i++) {
      const x = -w / 2 + 0.05 + i * step
      const s = i % 2 ? -1 : 1
      pts.push(new THREE.Vector3(x, 0, s * z0), new THREE.Vector3(x, 0, -s * z0))
      if (i < n) for (let k = 1; k < 6; k++) pts.push(new THREE.Vector3(x + r - Math.cos((k / 6) * Math.PI) * r, 0, -s * (z0 + Math.sin((k / 6) * Math.PI) * r)))
    }
    const parts: Part[] = pts.slice(1).map((b, i) => rod(pts[i].toArray() as V3, b.toArray() as V3, 0.011, undefined, 6))
    return merge(parts).scale(1, 0.35, 1)
  })
}

/**
 * Underfloor heating: the pipe loops under a room's floor (width Item.len, length Item.len2). They show through the floor while
 * they heat (or cool), with a warm shimmer; idle they are only a faint line. Flat: furniture and rugs go on top.
 */
export function UnderfloorHeating({ v }: P) {
  const [w0, d0] = CATALOG.underfloorHeating.size
  const w = v.opts.len ?? w0
  const d = v.opts.len2 ?? d0
  const mode = heatMode(entitiesOf(v))
  const busy = mode === 'heat' || mode === 'cool'
  const color = mode === 'cool' ? C.cool : C.heat
  // In view mode an idle loop hardly shows; while editing (and in the build bar) it can be seen and grabbed
  const strong = busy || v.edit || !v.at
  const pipe = useMemo(
    () => new THREE.MeshStandardMaterial({ color: busy ? color : '#8d93ae', emissive: busy ? color : '#000000', emissiveIntensity: 1.1, transparent: true, opacity: busy ? 0.85 : strong ? 0.6 : 0.16, depthWrite: false, roughness: 0.6 }),
    [busy, color, strong],
  )
  return (
    <group>
      <mesh geometry={heatingLoop(w, d)} position={[0, 0.008, 0]} material={pipe} renderOrder={2} />
      {busy && (
        <mesh position={[0, 0.006, 0]} rotation-x={-Math.PI / 2} geometry={plane(w, d)} renderOrder={1} raycast={noHit} userData={{ selectionAid: true }}>
          <meshBasicMaterial map={softRectTexture()} color={color} transparent opacity={v.night ? 0.3 : 0.2} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
    </group>
  )
}

/* ---------- kids' room ---------- */

const bunkFrame = () =>
  cached('bunk-frame', () => {
    const W = 1.0
    const L = 2.08
    const parts: Part[] = []
    for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push({ g: boxG(0.07, 1.72, 0.07), p: [(x * (W - 0.07)) / 2, 0.86, (z * (L - 0.07)) / 2] })
    for (const y of [0.28, 1.2]) {
      for (const x of [-1, 1]) parts.push({ g: boxG(0.035, 0.14, L - 0.1), p: [(x * (W - 0.05)) / 2, y, 0] })
      for (const z of [-1, 1]) parts.push({ g: boxG(W - 0.1, 0.14, 0.035), p: [0, y, (z * (L - 0.05)) / 2] })
      parts.push({ g: boxG(W - 0.08, 0.02, L - 0.08), p: [0, y - 0.04, 0] })
    }
    // Head and foot boards, and the rail of the upper bunk (open where the ladder is)
    for (const z of [-1, 1]) for (const y of [0.5, 0.64, 1.46, 1.6]) parts.push({ g: boxG(W - 0.1, 0.07, 0.025), p: [0, y, (z * (L - 0.05)) / 2] })
    for (const y of [1.46, 1.6]) {
      parts.push({ g: boxG(0.025, 0.07, L - 0.1), p: [-(W - 0.05) / 2, y, 0] })
      parts.push({ g: boxG(0.025, 0.07, L - 0.66), p: [(W - 0.05) / 2, y, -0.28] })
    }
    for (const z of [0.52, 0.94]) parts.push({ g: boxG(0.045, 1.66, 0.045), p: [W / 2 - 0.0, 0.83, z] })
    for (const y of [0.25, 0.53, 0.81, 1.09]) parts.push({ g: cylG(0.016, 0.4, 10), p: [W / 2, y, 0.73], r: [Math.PI / 2, 0, 0] })
    return merge(parts)
  })

/** Bunk bed: two beds over each other and a ladder on the right, pillows at the back. Wood color Item.body. */
export function BunkBed({ v }: P) {
  return (
    <group>
      <M g={bunkFrame()} m={mat(v.opts.body ?? '#dcb98c', { roughness: 0.75 })} />
      {[
        { y: 0.37, blanket: C.brandLight },
        { y: 1.29, blanket: '#8fd8bd' },
      ].map(({ y, blanket }) => (
        <group key={y} position={[0, y, 0]}>
          <Box size={[0.88, 0.14, 1.96]} color={C.white} radius={0.05} />
          <Box size={[0.55, 0.1, 0.32]} position={[0, 0.1, -0.76]} color={C.offWhite} radius={0.045} />
          <Box size={[0.9, 0.06, 1.25]} position={[0, 0.07, 0.33]} color={blanket} radius={0.025} />
        </group>
      ))}
    </group>
  )
}

const highChairFrame = () =>
  cached('high-chair', () => {
    const parts: Part[] = []
    for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push(rod([x * 0.15, 0.54, z * 0.13], [x * 0.24, 0, z * 0.25], 0.017, '#d9b98f'))
    for (const x of [-1, 1]) parts.push(rod([x * 0.2, 0.24, -0.2], [x * 0.2, 0.24, 0.2], 0.011, '#d9b98f'))
    parts.push({ g: rboxG(0.3, 0.025, 0.14, 0.01), p: [0, 0.3, 0.2], c: '#d9b98f' })
    return merge(parts)
  })

/** High chair for a toddler: wooden legs, a padded seat with a harness and a tray with a cup. Seat color Item.body. */
export function HighChair({ v }: P) {
  const pad = mat(v.opts.body ?? '#bfe3d4', { roughness: 0.8 })
  return (
    <group>
      <M g={highChairFrame()} m={vcMat(0.7)} />
      <Box size={[0.34, 0.07, 0.32]} position={[0, 0.57, 0]} color={C.white} radius={0.03} />
      <Box size={[0.28, 0.04, 0.26]} position={[0, 0.61, 0.01]} material={pad} radius={0.02} />
      <Box size={[0.34, 0.42, 0.06]} position={[0, 0.78, -0.15]} rotation-x={-0.1} color={C.white} radius={0.03} />
      <Box size={[0.27, 0.34, 0.035]} position={[0, 0.79, -0.115]} rotation-x={-0.1} material={pad} radius={0.018} />
      {[-1, 1].map((s) => (
        <Box key={s} size={[0.035, 0.16, 0.28]} position={[s * 0.165, 0.68, 0]} color={C.white} radius={0.016} />
      ))}
      <Box size={[0.44, 0.022, 0.24]} position={[0, 0.77, 0.19]} color={C.white} radius={0.01} />
      <Box size={[0.38, 0.004, 0.18]} position={[0, 0.783, 0.19]} color="#eef0f6" shadow={false} />
      <Cyl r={0.028} h={0.06} position={[-0.11, 0.812, 0.18]} color={C.sun} segments={16} />
      <Cyl r={0.055} rTop={0.065} h={0.02} position={[0.05, 0.794, 0.19]} color={C.coral} segments={22} />
    </group>
  )
}

/** Changing table: a chest with three drawers, a padded mat with raised sides and a basket of diapers. Color Item.body. */
export function ChangingTable({ v }: P) {
  const color = v.opts.body ?? C.white
  return (
    <group>
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => <Box key={`${x}${z}`} size={[0.04, 0.1, 0.04]} position={[x * 0.4, 0.05, z * 0.21]} color="#d9b98f" />))}
      <Box size={[0.9, 0.76, 0.5]} position={[0, 0.47, 0]} color={color} radius={0.012} />
      {[0.23, 0.47, 0.71].map((y) => (
        <group key={y}>
          <Box size={[0.84, 0.215, 0.014]} position={[0, y, 0.254]} color={color} radius={0.005} shadow={false} />
          {[-0.2, 0.2].map((x) => (
            <Ball key={x} r={0.016} position={[x, y + 0.02, 0.27]} color="#d9b98f" shadow={false} />
          ))}
        </group>
      ))}
      <Box size={[0.9, 0.12, 0.02]} position={[0, 0.9, -0.24]} color={color} />
      {[-1, 1].map((s) => (
        <Box key={s} size={[0.02, 0.1, 0.48]} position={[s * 0.44, 0.89, 0]} color={color} />
      ))}
      <Box size={[0.6, 0.05, 0.44]} position={[0.12, 0.875, 0]} color="#bfe3d4" radius={0.024} />
      {[-1, 1].map((s) => (
        <Box key={s} size={[0.6, 0.06, 0.08]} position={[0.12, 0.905, s * 0.18]} color="#d6efe5" radius={0.03} />
      ))}
      <Box size={[0.2, 0.11, 0.3]} position={[-0.31, 0.905, 0]} color="#e6cfa6" radius={0.015} />
      {[-0.08, 0, 0.08].map((z) => (
        <Box key={z} size={[0.16, 0.06, 0.06]} position={[-0.31, 0.975, z]} color={C.white} radius={0.02} shadow={false} />
      ))}
    </group>
  )
}

const strollerFrame = () =>
  cached('stroller-frame', () => {
    const c = '#4a4f5c'
    const parts: Part[] = []
    for (const x of [-1, 1]) {
      parts.push(rod([x * 0.22, 0.12, 0.34], [x * 0.2, 0.98, -0.42], 0.013, c))
      parts.push(rod([x * 0.22, 0.12, -0.3], [x * 0.2, 0.62, 0.1], 0.013, c))
      for (const z of [0.34, -0.3]) {
        parts.push({ g: new THREE.TorusGeometry(0.1, 0.022, 8, 22), p: [x * 0.25, 0.122, z], r: [0, Math.PI / 2, 0], c: '#2a2c33' })
        parts.push({ g: cylG(0.03, 0.03, 12), p: [x * 0.25, 0.122, z], r: [0, 0, Math.PI / 2], c: '#c3c8d4' })
        for (let i = 0; i < 3; i++) parts.push({ g: boxG(0.01, 0.17, 0.014), p: [x * 0.25, 0.122, z], r: [(i * Math.PI) / 3, 0, 0], c: '#9aa0b0' })
      }
    }
    parts.push(rod([-0.2, 0.98, -0.42], [0.2, 0.98, -0.42], 0.018, '#8a5a3b'))
    parts.push(rod([-0.22, 0.14, -0.3], [0.22, 0.14, -0.3], 0.011, c), rod([-0.22, 0.14, 0.34], [0.22, 0.14, 0.34], 0.011, c))
    parts.push({ g: rboxG(0.38, 0.1, 0.42, 0.03), p: [0, 0.27, 0.0], c: '#5d6274' })
    return merge(parts)
  })
/** Quarter dome of the stroller's hood */
const hoodG = () => geo('stroller-hood', () => new THREE.SphereGeometry(0.25, 22, 12, 0, Math.PI, 0, Math.PI * 0.62))

/** Stroller: a carrycot with a folding hood on a four-wheel frame; it is pushed from the back. Fabric color Item.body. */
export function Stroller({ v }: P) {
  const color = v.opts.body ?? '#3f56e0'
  const fabric = mat(color, { roughness: 0.9 })
  const hood = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide }), [color])
  return (
    <group>
      <M g={strollerFrame()} m={vcMat(0.55)} />
      <Box size={[0.4, 0.2, 0.74]} position={[0, 0.58, 0.06]} material={fabric} radius={0.08} />
      <Box size={[0.33, 0.04, 0.64]} position={[0, 0.67, 0.06]} color={C.offWhite} radius={0.02} shadow={false} />
      <Box size={[0.38, 0.05, 0.36]} position={[0, 0.69, 0.22]} color={C.brandPale} radius={0.024} />
      <mesh position={[0, 0.66, -0.06]} rotation={[-0.35, Math.PI, 0]} scale={[0.82, 1, 1]} geometry={hoodG()} material={hood} castShadow receiveShadow />
    </group>
  )
}

const toys = () =>
  cached('toys', () =>
    merge([
      { g: icoG(0.09, 2), p: [-0.22, 0.28, 0.02], c: '#ff8a7a' },
      { g: icoG(0.07, 2), p: [0.02, 0.27, 0.08], c: '#4f9dff' },
      { g: boxG(0.11, 0.11, 0.11), p: [0.2, 0.27, -0.04], r: [0.2, 0.5, 0.1], c: '#f5c04a' },
      { g: boxG(0.09, 0.09, 0.09), p: [0.29, 0.25, 0.1], r: [0, 0.2, 0.3], c: '#2fbf71' },
      // a teddy bear looking out
      { g: icoG(0.08, 2), p: [-0.02, 0.28, -0.08], c: '#b98657' },
      { g: icoG(0.065, 2), p: [-0.02, 0.38, -0.08], c: '#b98657' },
      { g: icoG(0.022, 1), p: [-0.07, 0.43, -0.08], c: '#a5744a' },
      { g: icoG(0.022, 1), p: [0.03, 0.43, -0.08], c: '#a5744a' },
      { g: icoG(0.026, 1), p: [-0.02, 0.37, -0.025], c: '#e6cba8' },
    ]),
  )
const starG = () =>
  geo('star', () => {
    const s = new THREE.Shape()
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + Math.PI / 2
      const r = i % 2 ? 0.032 : 0.075
      if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      else s.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    return new THREE.ExtrudeGeometry(s.closePath(), { depth: 0.008, bevelEnabled: false })
  })

/** Toy box: the lid swings up when it is opened (model/containers.ts); toys inside. Color Item.body. */
export function ToyBox({ v }: P) {
  const color = v.opts.body ?? '#9fb0e8'
  const wall = mat(color, { roughness: 0.75 })
  const lid = useRef<THREE.Group>(null)
  useEase(v.open ?? 0, (k) => {
    if (lid.current) lid.current.rotation.x = -k * 1.35
  })
  return (
    <group>
      {[-1, 1].map((s) => (
        <Box key={`x${s}`} size={[0.02, 0.4, 0.43]} position={[s * 0.38, 0.22, 0]} material={wall} />
      ))}
      {[-1, 1].map((s) => (
        <Box key={`z${s}`} size={[0.78, 0.4, 0.02]} position={[0, 0.22, s * 0.205]} material={wall} />
      ))}
      <Box size={[0.76, 0.02, 0.41]} position={[0, 0.03, 0]} material={wall} />
      <M g={starG()} m={mat(C.sun)} position={[0, 0.22, 0.215]} shadow={false} />
      {!v.openParts?.length && <M g={toys()} m={vcMat(0.8)} position={[0, -0.02, 0]} />}
      <group ref={lid} position={[0, 0.425, -0.21]}>
        <Box size={[0.82, 0.03, 0.46]} position={[0, 0.005, 0.215]} color={C.white} radius={0.012} />
      </group>
    </group>
  )
}

const TENT_R = 0.56
const TENT_H = 1.35
/** Cloth of the play tent: three closed sides, and the front as two flaps drawn apart */
const tentCloth = () =>
  geo('play-tent', () => {
    const top: V3 = [0, TENT_H, 0]
    const c: V3[] = [
      [-TENT_R, 0.01, TENT_R],
      [-TENT_R, 0.01, -TENT_R],
      [TENT_R, 0.01, -TENT_R],
      [TENT_R, 0.01, TENT_R],
    ]
    // The front flaps: from the corner pole to a point that is a third of the way in, tied back half way up
    const flap = (s: number): V3[][] => {
      const corner: V3 = [s * TENT_R, 0.01, TENT_R]
      const tied: V3 = [s * 0.34, 0.62, 0.33]
      const foot: V3 = [s * 0.42, 0.01, TENT_R]
      return [
        [top, tied, corner],
        [tied, foot, corner],
      ]
    }
    const tris: V3[][] = [[top, c[0], c[1]], [top, c[1], c[2]], [top, c[2], c[3]], ...flap(-1), ...flap(1)]
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3))
    g.computeVertexNormals()
    return g
  })
const tentPoles = () =>
  cached('tent-poles', () =>
    merge(
      [-1, 1].flatMap((x) => [-1, 1].map((z) => rod([x * (TENT_R + 0.01), 0, z * (TENT_R + 0.01)], [-x * 0.1, TENT_H + 0.22, -z * 0.1], 0.014, '#c9a06c'))),
    ),
  )
const tentBulbs: V3[] = Array.from({ length: 9 }, (_, i) => {
  // Along the two front edges, from the floor to the top
  const k = 0.15 + (i % 5) * 0.17
  const s = i < 5 ? -1 : 1
  return [s * TENT_R * (1 - k) * 1.02, TENT_H * k, TENT_R * (1 - k) + 0.02]
})

/** Play tent (a tepee): cloth over four poles, a mat and a pillow inside; its fairy lights glow while it is on. Color Item.body. */
export function PlayTent({ v }: P) {
  const color = bodyOf(v, '#efe4cf')
  const cloth = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide, flatShading: true }), [color])
  const bulb = useLitMaterial('#f3e9d0', v.on, v.color, v.level, 2)
  return (
    <group>
      <M g={tentPoles()} m={vcMat(0.8)} />
      <mesh geometry={tentCloth()} material={cloth} castShadow receiveShadow />
      <Box size={[1.0, 0.03, 1.0]} position={[0, 0.02, 0]} color="#9fb0e8" radius={0.014} />
      <Box size={[0.34, 0.1, 0.24]} position={[0.1, 0.08, -0.22]} rotation-y={0.3} color={C.sun} radius={0.045} />
      {tentBulbs.map((p, i) => (
        <Ball key={i} r={0.016} position={p} material={bulb} detail={1} shadow={false} />
      ))}
      {v.on && <Glow position={[0, 0.5, 0.1]} color={v.color} opacity={v.level * (v.night ? 0.7 : 0.3)} size={1.5} />}
    </group>
  )
}

/* ---------- living room and office ---------- */

/**
 * Standing desk: its top stands as high as the bound motor or sensor says (model/household.ts > deskHeight) and what is on it
 * goes up and down with it. Width Item.len, top and frame colors Item.top and Item.body; the small display shows the height.
 */
export function StandingDesk({ v }: P) {
  const L = v.opts.len ?? CATALOG.standingDesk.size[0]
  const h = v.bound && !v.unavailable ? deskHeight(entitiesOf(v)) : DESK_H.def
  const frame = mat(v.opts.body ?? '#1f2440', { roughness: 0.5 })
  const top = useRef<THREE.Group>(null)
  useEase(h - DESK_H.def, (y) => top.current?.position.setY(y), DESK_H.speed)
  const lcd = useDisplay(String(Math.round(h * 100)), v.bound && !v.unavailable ? 'lcd' : 'off')
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (L / 2 - 0.2), 0, 0]}>
          <Box size={[0.07, 0.03, 0.64]} position={[0, 0.015, 0]} material={frame} radius={0.008} />
          <Box size={[0.085, 0.55, 0.06]} position={[0, 0.3, 0]} material={frame} />
        </group>
      ))}
      <group ref={top}>
        {[-1, 1].map((s) => (
          <group key={s} position={[s * (L / 2 - 0.2), 0, 0]}>
            <Box size={[0.065, 0.62, 0.045]} position={[0, 0.4, 0]} material={STEEL} />
            <Box size={[0.07, 0.02, 0.56]} position={[0, 0.71, 0]} material={frame} />
          </group>
        ))}
        <Box size={[L - 0.4, 0.04, 0.05]} position={[0, 0.7, 0]} material={frame} />
        <Box size={[L, 0.03, 0.7]} position={[0, 0.735, 0]} color={v.opts.top ?? '#dcb98c'} radius={0.012} />
        <Box size={[0.11, 0.022, 0.03]} position={[L / 2 - 0.14, 0.71, 0.33]} color="#1f2230" radius={0.006} shadow={false} />
        <mesh position={[L / 2 - 0.155, 0.71, 0.3465]} geometry={plane(0.05, 0.018)} material={lcd} />
      </group>
    </group>
  )
}

/** Recliner: while its motor is on (or open) the back goes down and the footrest comes up. Color Item.body. */
export function Recliner({ v }: P) {
  const color = bodyOf(v, '#8a5a3b')
  const leather = mat(color, { roughness: 0.55 })
  const back = useRef<THREE.Group>(null)
  const rest = useRef<THREE.Group>(null)
  useEase(v.on ? 1 : 0, (k) => {
    if (back.current) back.current.rotation.x = -0.12 - k * 0.5
    if (rest.current) rest.current.rotation.x = -k * 1.35
  }, 3)
  return (
    <group>
      <Box size={[0.66, 0.2, 0.62]} position={[0, 0.13, 0.0]} color={C.ink} radius={0.03} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box size={[0.17, 0.52, 0.8]} position={[s * 0.345, 0.31, 0.02]} material={leather} radius={0.06} />
          <Box size={[0.18, 0.08, 0.76]} position={[s * 0.345, 0.58, 0.03]} material={leather} radius={0.038} />
        </group>
      ))}
      <Box size={[0.52, 0.2, 0.66]} position={[0, 0.35, 0.08]} material={leather} radius={0.07} />
      <group ref={back} position={[0, 0.4, -0.24]}>
        <Box size={[0.56, 0.66, 0.17]} position={[0, 0.33, -0.03]} material={leather} radius={0.075} />
        <Box size={[0.44, 0.2, 0.1]} position={[0, 0.56, 0.06]} material={leather} radius={0.045} />
        <Box size={[0.48, 0.3, 0.1]} position={[0, 0.22, 0.05]} material={leather} radius={0.045} />
      </group>
      <group ref={rest} position={[0, 0.36, 0.4]}>
        <Box size={[0.5, 0.34, 0.07]} position={[0, -0.17, 0.02]} material={leather} radius={0.032} />
      </group>
    </group>
  )
}

const rockerFrame = () =>
  cached('rocking-chair', () => {
    const parts: Part[] = []
    for (const s of [-1, 1]) {
      const x = s * 0.25
      // The rocker: a shallow arc touching the floor in its middle
      for (let i = 0; i < 9; i++) {
        const p = (k: number): V3 => {
          const a = ((k / 9) * 2 - 1) * 0.42
          return [x, 1.0 - Math.cos(a) * 0.985, Math.sin(a) * 1.0]
        }
        parts.push(rod(p(i), p(i + 1), 0.016))
      }
      parts.push(rod([x, 0.06, 0.24], [x, 0.62, 0.22], 0.016), rod([x, 0.06, -0.2], [x, 1.02, -0.34], 0.016))
      parts.push({ g: rboxG(0.05, 0.025, 0.52, 0.01), p: [x, 0.63, -0.02] })
    }
    parts.push({ g: rboxG(0.5, 0.03, 0.46, 0.01), p: [0, 0.39, 0.01], r: [-0.06, 0, 0] })
    for (let i = 0; i < 6; i++) parts.push(rod([-0.19 + i * 0.076, 0.4, -0.22], [-0.19 + i * 0.076, 1.0, -0.325], 0.009, undefined, 7))
    parts.push({ g: rboxG(0.54, 0.09, 0.025, 0.01), p: [0, 1.03, -0.34], r: [-0.14, 0, 0] })
    return merge(parts)
  })

/** Rocking chair: curved runners, a slatted back and cushions. Wood color Item.body. */
export function RockingChair({ v }: P) {
  return (
    <group>
      <M g={rockerFrame()} m={mat(v.opts.body ?? '#dcb98c', { roughness: 0.7 })} />
      <Box size={[0.44, 0.06, 0.42]} position={[0, 0.43, 0.02]} rotation-x={-0.06} color={C.brandLight} radius={0.028} />
      <Box size={[0.4, 0.36, 0.06]} position={[0, 0.7, -0.24]} rotation-x={-0.17} color={C.brandLight} radius={0.028} />
    </group>
  )
}

/** Sideboard (against the wall): doors across its width (Item.len) swing open; things go on top and inside. */
export function Sideboard({ v }: P) {
  const W = v.opts.len ?? CATALOG.sideboard.size[0]
  const body = v.opts.body ?? '#8a5a3b'
  const door = v.opts.top ?? '#ecdcc4'
  const n = Math.max(2, Math.round(W / 0.45))
  const dw = (W - 0.03) / n
  return (
    <group>
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => <Cyl key={`${x}${z}`} r={0.014} rTop={0.02} h={0.14} position={[x * (W / 2 - 0.08), 0.07, z * 0.14]} color="#2a2c33" segments={10} />))}
      <Carcass w={W} h={0.64} d={0.4} y={0.14} color={body} />
      {Array.from({ length: n }, (_, i) => (
        <SwingDoor key={i} w={dw - 0.008} h={0.6} at={[-W / 2 + 0.015 + dw * (i + 0.5), 0.46, 0.21]} hinge={i % 2 ? 'r' : 'l'} open={v.open ?? 0} color={door} handle={0.1} />
      ))}
    </group>
  )
}

const dishes = (kind: 0 | 1) =>
  cached(`dishes-${kind}`, () =>
    merge(
      kind
        ? [
            ...[-0.28, -0.2, -0.12].map((x): Part => ({ g: cylG(0.03, 0.09, 14, 0.036), p: [x, 0.045, -0.02], c: '#cfe3f5' })),
            { g: cylG(0.05, 0.14, 18, 0.03), p: [0.06, 0.07, -0.02], c: '#4f9dff' },
            { g: cylG(0.03, 0.05, 14, 0.02), p: [0.06, 0.165, -0.02], c: '#4f9dff' },
            { g: cylG(0.09, 0.05, 22, 0.1), p: [0.25, 0.025, -0.02], c: '#ffffff' },
          ]
        : [
            ...[-0.27, 0.0, 0.27].map((x): Part => ({ g: cylG(0.09, 0.012, 26), p: [x, 0.1, -0.12], r: [Math.PI / 2 - 0.2, 0, 0], c: '#ffffff' })),
            ...[-0.27, 0.0, 0.27].map((x): Part => ({ g: cylG(0.055, 0.014, 24), p: [x, 0.101, -0.118], r: [Math.PI / 2 - 0.2, 0, 0], c: '#9fb0e8' })),
            { g: cylG(0.035, 0.06, 16), p: [-0.13, 0.03, 0.02], c: '#ff8a7a' },
            { g: cylG(0.035, 0.06, 16), p: [0.14, 0.03, 0.02], c: '#8fd8bd' },
          ],
    ),
  )

/** Display cabinet shelves: their floor above the base (m); the same as its compartments in model/containers.ts */
const CASE_SHELVES = [0.1, 0.58, 1.02, 1.46]

/**
 * Display cabinet (against the wall): glass doors, four shelves with tableware where you put nothing yourself, and a light in
 * its top that follows the bound light or plug.
 */
export function DisplayCabinet({ v }: P) {
  const body = v.opts.body ?? '#ffffff'
  const lamp = useLitMaterial('#eef0f6', v.on, v.color, v.level, 2)
  const pane = clear('#cfe2f5', 0.22, 0.05)
  return (
    <group>
      <Carcass w={0.9} h={1.86} d={0.38} y={0.08} color={body} shelves={CASE_SHELVES.slice(1).map((y) => y - 0.089)} />
      <Box size={[0.86, 0.08, 0.32]} position={[0, 0.04, -0.01]} color={body} />
      <Box size={[0.96, 0.03, 0.42]} position={[0, 1.955, 0]} color={v.opts.top ?? '#dcb98c'} radius={0.01} />
      {CASE_SHELVES.map((y, i) => (v.openParts?.includes(i) ? null : <M key={y} g={dishes(i % 2 ? 0 : 1)} m={vcMat(0.4)} position={[0, y, 0]} shadow={false} />))}
      <SwingDoor w={0.44} h={1.8} at={[-0.225, 1.01, 0.198]} hinge="l" open={v.open ?? 0} color={body} handle={0.16} pane={pane} />
      <SwingDoor w={0.44} h={1.8} at={[0.225, 1.01, 0.198]} hinge="r" open={v.open ?? 0} color={body} handle={0.16} pane={pane} />
      <Box size={[0.7, 0.012, 0.03]} position={[0, 1.915, 0.1]} material={lamp} shadow={false} />
      {v.on && <Glow position={[0, 1.55, 0.15]} color={v.color} opacity={v.level * (v.night ? 0.55 : 0.28)} size={1.4} />}
    </group>
  )
}

const DIVIDER = [
  { x: -0.5, a: 0.38 },
  { x: 0, a: -0.38 },
  { x: 0.5, a: 0.38 },
]

/** Room divider: a folding screen of three panels in a wooden frame. Frame color Item.body, panel color Item.top. */
export function RoomDivider({ v }: P) {
  const frame = mat(v.opts.body ?? '#8a5a3b', { roughness: 0.7 })
  const panel = mat(v.opts.top ?? '#efe4cf', { roughness: 0.95 })
  const g = cached('divider-panel', () => {
    const parts: Part[] = []
    for (const s of [-1, 1]) parts.push({ g: boxG(0.03, 1.7, 0.025), p: [s * 0.25, 0.85, 0] })
    for (const y of [0.1, 0.62, 1.14, 1.68]) parts.push({ g: boxG(0.5, 0.03, 0.022), p: [0, y, 0] })
    parts.push({ g: boxG(0.014, 1.56, 0.016), p: [0, 0.89, 0] })
    return merge(parts)
  })
  return (
    <group>
      {DIVIDER.map(({ x, a }) => (
        <group key={x} position={[x * 0.97, 0, 0]} rotation-y={a}>
          <M g={g} m={frame} />
          <Box size={[0.47, 1.56, 0.008]} position={[0, 0.89, 0]} material={panel} />
        </group>
      ))}
    </group>
  )
}

/* ---------- bathroom ---------- */

/** Bowl sunk into a top: an oval rim, the water line dark and a tap behind it */
function Basin({ x, y }: { x: number; y: number }) {
  return (
    <group position={[x, y, 0]}>
      <Cyl r={0.19} h={0.03} position={[0, 0.005, 0.02]} scale={[1.15, 1, 0.8]} color={C.white} segments={32} />
      <Cyl r={0.165} h={0.006} position={[0, 0.02, 0.02]} scale={[1.15, 1, 0.78]} color="#cdd4e2" segments={32} shadow={false} />
      <Cyl r={0.016} h={0.006} position={[0, 0.024, 0.02]} material={CHROME} segments={14} shadow={false} />
      <Cyl r={0.013} h={0.17} position={[0, 0.09, -0.17]} material={CHROME} segments={14} />
      <Cyl r={0.011} h={0.13} position={[0, 0.172, -0.11]} rotation-x={Math.PI / 2} material={CHROME} segments={14} />
      <Cyl r={0.011} h={0.03} position={[0, 0.158, -0.046]} material={CHROME} segments={12} />
      <Box size={[0.012, 0.01, 0.05]} position={[0, 0.187, -0.17]} material={CHROME} shadow={false} />
    </group>
  )
}

/** Double washbasin: two bowls in one top over a cabinet with drawers. Cabinet color Item.body, top color Item.top. */
export function DoubleWashbasin({ v }: P) {
  const body = v.opts.body ?? '#dcb98c'
  return (
    <group>
      <Box size={[1.28, 0.46, 0.44]} position={[0, 0.53, -0.01]} color={body} radius={0.01} />
      {[-0.32, 0.32].flatMap((x) =>
        [0.42, 0.64].map((y) => (
          <group key={`${x}${y}`}>
            <Box size={[0.62, 0.205, 0.014]} position={[x, y, 0.214]} color={body} radius={0.004} shadow={false} />
            <Box size={[0.2, 0.012, 0.016]} position={[x, y + 0.06, 0.226]} color={C.ink} shadow={false} />
          </group>
        )),
      )}
      <Box size={[1.3, 0.04, 0.48]} position={[0, 0.78, 0]} color={v.opts.top ?? C.white} radius={0.01} />
      <Basin x={-0.33} y={0.8} />
      <Basin x={0.33} y={0.8} />
    </group>
  )
}

/** Outline of the corner tub seen from above (x right, y to the front): square in the wall corner, round toward the room */
function tubShape(s: number, inset: number) {
  const a = -s / 2 + inset
  const b = s / 2 - inset
  const q = s * 0.3
  return new THREE.Shape().moveTo(a, a).lineTo(b, a).lineTo(b, a + q).bezierCurveTo(b, b - q * 0.25, b - q * 0.25, b, a + q, b).lineTo(a, b).closePath()
}
const tubG = () =>
  cached('corner-tub', () => {
    const S = 1.38
    const ring = tubShape(S, 0)
    ring.holes.push(new THREE.Path(tubShape(S, 0.11).getPoints(20)))
    const shell = new THREE.ExtrudeGeometry(ring, { depth: 0.53, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 2, curveSegments: 20 })
    return shell.rotateX(Math.PI / 2).translate(0, 0.545, 0)
  })
const tubWater = () => geo('corner-tub-water', () => new THREE.ShapeGeometry(tubShape(1.38, 0.1), 20).rotateX(Math.PI / 2))
const WATER_UP = new THREE.MeshStandardMaterial({ color: '#bfe0ff', roughness: 0.15, side: THREE.DoubleSide })

/** Corner bathtub: square in the corner behind it, round toward the room (Item.variant 'right': the corner on the right). */
export function CornerBathtub({ v }: P) {
  const s = v.opts.variant === 'right' ? -1 : 1
  return (
    <group>
      {/* mirrored by turning it a quarter: the outline is the same along both walls */}
      <group rotation-y={s < 0 ? -Math.PI / 2 : 0}>
        <M g={tubG()} m={mat(C.white, { roughness: 0.4 })} />
        <mesh geometry={tubWater()} position={[0, 0.44, 0]} material={WATER_UP} receiveShadow />
        <Cyl r={0.014} h={0.16} position={[-0.52, 0.63, -0.52]} material={CHROME} segments={14} />
        <Cyl r={0.012} h={0.2} position={[-0.45, 0.705, -0.45]} rotation={[Math.PI / 2, 0, -Math.PI / 4]} material={CHROME} segments={14} />
        {[-0.1, 0.1].map((k) => (
          <Cyl key={k} r={0.02} h={0.04} position={[-0.52 + k, 0.57, -0.52 - k]} material={CHROME} segments={14} />
        ))}
        <Cyl r={0.035} h={0.16} position={[0.5, 0.63, -0.55]} color={C.coral} segments={16} />
        <Cyl r={0.03} h={0.13} position={[0.41, 0.615, -0.57]} color="#9fb0e8" segments={16} />
      </group>
    </group>
  )
}

/** Bidet: a low bowl with a tap, next to the toilet. */
export function Bidet() {
  return (
    <group>
      <Cyl r={0.13} rTop={0.185} h={0.38} position={[0, 0.19, 0.03]} scale={[0.95, 1, 1.25]} color={C.white} segments={30} />
      <Box size={[0.34, 0.1, 0.16]} position={[0, 0.34, -0.19]} color={C.white} radius={0.03} />
      <Cyl r={0.15} h={0.008} position={[0, 0.382, 0.05]} scale={[0.95, 1, 1.2]} color="#cdd4e2" segments={30} shadow={false} />
      <Cyl r={0.145} h={0.004} position={[0, 0.386, 0.05]} scale={[0.9, 1, 1.15]} material={WATER} segments={30} shadow={false} />
      <Cyl r={0.014} h={0.08} position={[0, 0.42, -0.17]} material={CHROME} segments={12} />
      <Cyl r={0.011} h={0.09} position={[0, 0.455, -0.13]} rotation-x={Math.PI / 2 - 0.25} material={CHROME} segments={12} />
    </group>
  )
}
