import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { domainOf } from '@/ha/derive'
import type { HassEntity } from '@/ha/types'
import { markShadows } from '../frame'
import { useAmbient } from './effects'
import { mat } from './primitives'
import type { Visual } from './visual'

/*
 * What the household kits share (household.tsx, rooms.tsx, leisure.tsx): state helpers, geometries and transparent materials
 * cached at module level, small display textures, and the hooks that ease, pulse and blink a part.
 */

export type P = { v: Visual }

export const TAU = Math.PI * 2

export const MONO = '"JetBrains Mono", ui-monospace, monospace'

/** Effect meshes (halo, cone, steam) must not catch clicks. */
export const noHit = () => null

/** Body color: pale gray when unavailable, otherwise the color picked on the card (Item.body) or the default. */
export const bodyOf = (v: Visual, def: string) => (v.unavailable ? '#9aa0b8' : (v.opts.body ?? def))

/** Glowing part: emissive in its own color while lit, plain otherwise (cached by value). */
export const glowing = (color: string, lit: boolean, k = 1.6) => (lit ? mat(color, { emissive: color, emissiveIntensity: Math.round(k * 10) / 10 }) : mat('#4a4e5a'))

/** The bound entities as records: the main one first, then the extras (for items whose state comes from several) */
export const entitiesOf = (v: Visual): HassEntity[] => [...(v.bound ? [{ entity_id: `${v.domain}.main`, state: v.state, attributes: v.attrs } as unknown as HassEntity] : []), ...v.related]

export const relatedOf = (v: Visual, domain: string) => (v.domain === domain ? { state: v.state, attributes: v.attrs } : v.related.find((e) => domainOf(e.entity_id) === domain))

const geos = new Map<string, THREE.BufferGeometry>()

export function geo<T extends THREE.BufferGeometry>(key: string, make: () => T) {
  let g = geos.get(key) as T | undefined
  if (!g) {
    g = make()
    geos.set(key, g)
  }
  return g
}

export const torus = (r: number, tube: number, seg = 32) => geo(`t${r},${tube},${seg}`, () => new THREE.TorusGeometry(r, tube, 8, seg))

export const disc = (r: number, seg = 32) => geo(`d${r},${seg}`, () => new THREE.CircleGeometry(r, seg))

export const plane = (w: number, h: number) => geo(`p${w},${h}`, () => new THREE.PlaneGeometry(w, h))

/** Open ended cone: apex at +y (h/2), base at -y. */
export const cone = (r: number, h: number, seg = 16) => geo(`k${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg, 1, true))

/** Transparent surface (glass, water): one material per color and opacity; no depth write, the contents stay visible. */
const clears = new Map<string, THREE.MeshStandardMaterial>()

export function clear(color: string, opacity: number, roughness = 0.08) {
  const key = `${color},${opacity},${roughness}`
  let m = clears.get(key)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, transparent: true, opacity, roughness, metalness: 0.1, depthWrite: false })
    clears.set(key, m)
  }
  return m
}

/** Small display textures with text (clock, scale, inverter): cached by key, the least recently used disposed. */
const texts = new Map<string, THREE.CanvasTexture>()

export function textTexture(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  let t = texts.get(key)
  if (t) {
    texts.delete(key)
    texts.set(key, t)
    return t
  }
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  texts.set(key, t)
  if (texts.size > 48) {
    const [oldKey, old] = texts.entries().next().value!
    texts.delete(oldKey)
    old.dispose()
  }
  return t
}

/** Display with one line of text, centered: green LCD, white screen or dim when off */
export function lcdTexture(text: string, style: 'lcd' | 'screen' | 'off') {
  return textTexture(`lcd-${style}-${text}`, 256, 96, (g) => {
    g.fillStyle = style === 'lcd' ? '#0e2a1e' : style === 'screen' ? '#202a4a' : '#1b2036'
    g.fillRect(0, 0, 256, 96)
    g.fillStyle = style === 'lcd' ? '#7dffb2' : style === 'screen' ? '#ffffff' : 'rgba(255, 255, 255, 0.35)'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `600 52px ${MONO}`
    const w = g.measureText(text).width
    if (w > 236) g.font = `600 ${Math.floor((52 * 236) / w)}px ${MONO}`
    g.fillText(text, 128, 52)
  })
}

/** A display material on a text texture (disposed with its component; the texture stays in the cache) */
export function useDisplay(text: string, style: 'lcd' | 'screen' | 'off') {
  const tex = lcdTexture(text, style)
  const m = useMemo(() => new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), [tex])
  useEffect(() => () => m.dispose(), [m])
  return m
}

/** The current time, refreshed every half minute (clocks); requests a frame when it changes. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => new Date())
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date())
      invalidate()
    }, ms)
    return () => clearInterval(id)
  }, [ms, invalidate])
  return now
}

/** Eases a value toward target and applies it each frame until it arrives (a flap, a lid, a door). */
export function useEase(target: number, apply: (v: number) => void, speed = 6) {
  const cur = useRef<number | null>(null)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => invalidate(), [target, invalidate])
  useFrame((state, dt) => {
    if (cur.current === null) {
      cur.current = target
      apply(target)
      return
    }
    const d = target - cur.current
    if (Math.abs(d) < 0.0005) return
    cur.current = Math.abs(d) < 0.002 ? target : cur.current + d * Math.min(1, dt * speed)
    apply(cur.current)
    markShadows(1)
    state.invalidate()
  })
}

/** Pulses the scale of a mesh while active (a ring, a status light). */
export function usePulse(active: boolean, speed = 6, amount = 0.12) {
  const ref = useRef<THREE.Mesh>(null)
  useAmbient(active)
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    const s = active ? 1 + amount * Math.sin(clock.elapsedTime * speed) : 1
    m.scale.set(s, s, s)
  })
  return ref
}

/** Shows and hides a part at a rate while active (a blinking light); always shown while inactive. */
export function useBlink(active: boolean, hz = 1.5) {
  const ref = useRef<THREE.Mesh>(null)
  useAmbient(active, true)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.visible = !active || Math.sin(clock.elapsedTime * hz * TAU) > 0
  })
  return ref
}

/** Whether a timestamp state (an event entity) is less than ms old; re-renders when it gets old. */
export function useRecent(stamp: string, ms: number) {
  const at = Date.parse(stamp)
  const [, tick] = useState(0)
  const fresh = Number.isFinite(at) && Date.now() - at < ms
  useEffect(() => {
    if (!fresh) return
    const id = setTimeout(() => tick((n) => n + 1), ms - (Date.now() - at) + 50)
    return () => clearTimeout(id)
  }, [fresh, at, ms])
  return fresh
}
