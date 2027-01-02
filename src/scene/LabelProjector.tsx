import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { labelYOf } from '@/model/catalog'
import { labelPoint, rectBounds } from '@/model/geometry'
import { activeLevel, useLayout } from '@/model/layoutStore'
import { dropDepth } from '@/model/apartment'
import { ceilingLift } from '@/model/levels'
import { presetRects, usePlacement } from '@/model/placement'
import { DEFAULT_Y } from './kit/registry'
import { energySpots } from './energyMap'
import { labelEntries } from './labels'

/**
 * Label id → 3D point; read from the current plan every frame (the label follows a moved room or item). On a flat's street
 * the point is as far down as the room or item is drawn (model/apartment.ts > dropDepth), and as high as the ceiling an
 * item hangs from (model/levels.ts > ceilingLift).
 */
function anchorFor(id: string, out: THREE.Vector3) {
  const s = useLayout.getState()
  const level = activeLevel(s)
  const drop = (what: Parameters<typeof dropDepth>[2]) => dropDepth(s.layout, level, what) - ('kind' in what && level && s.layout ? ceilingLift(s.layout.levels, level, what) : 0)
  if (id === 'ghost') {
    const { target, result } = usePlacement.getState()
    if (!target || !result) return false
    if (target.type === 'room') {
      const b = rectBounds(presetRects(target.preset, result.rot))
      out.set(result.x + b.maxX / 2, 0.8 - drop(target.preset), result.z + b.maxZ / 2)
    }
    else {
      const base = DEFAULT_Y[target.kind] ?? 0
      const ly = labelYOf(target.kind, target.extra?.len)
      out.set(result.x, (result.y != null ? result.y + ly - base : ly) - drop({ kind: target.kind, x: result.x, z: result.z }), result.z)
    }
    return true
  }
  const spot = energySpots.get(id)
  if (spot) {
    out.set(...spot)
    return true
  }
  if (!level) return false
  if (id.startsWith('room-')) {
    const r = level.rooms.find((x) => `room-${x.id}` === id)
    if (!r) return false
    const lp = labelPoint(r)
    out.set(lp.x, 0.15 - drop(r), lp.z)
    return true
  }
  if (id === 'selected-item' && s.selection?.type === 'item') {
    const selId = s.selection.id
    const it = level.items.find((x) => x.id === selId)
    if (!it) return false
    // labelY in the catalog is relative to the default height; shift it when the item is raised (e.g. on a table).
    const base = DEFAULT_Y[it.kind] ?? 0
    const ly = labelYOf(it.kind, it.len)
    out.set(it.x, (it.y != null ? it.y + ly - base : ly) - drop(it), it.z)
    return true
  }
  return false
}

/** Where each energy label was moved to last time (px), so it stays put while the camera turns */
const moved = new Map<string, number>()
/** Steps a crowded energy label tries: on its spot, above, below... */
const STEPS = [0, -1, 1, -2, 2, -3, 3, -4, 4]

interface Tag {
  id: string
  x: number
  y: number
  w: number
  h: number
  el: HTMLElement
}
/** Keeps the labels of the energy view apart: devices stand closer together than their labels are wide. One without room hides. */
function spread(tags: Tag[]) {
  const placed: Tag[] = []
  const free = (q: Tag, y: number, gap: number) => placed.every((p) => Math.abs(p.x - q.x) * 2 >= p.w + q.w + gap || Math.abs(p.y - y) * 2 >= p.h + q.h + gap)
  // The sources and the home first (the larger labels): they keep their place
  for (const q of tags.sort((a, b) => b.h - a.h || b.w - a.w)) {
    const was = moved.get(q.id) ?? 0
    const step = free(q, q.y, was ? 14 : 4) ? 0 : was && free(q, q.y + was * 30, 2) ? was : STEPS.find((n) => free(q, q.y + n * 30, 4))
    const vis = step == null ? 'hidden' : 'visible'
    if (q.el.style.visibility !== vis) q.el.style.visibility = vis
    if (step == null) continue
    moved.set(q.id, step)
    q.y += step * 30
    placed.push(q)
  }
}

export function LabelProjector() {
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, size }) => {
    const write = (el: HTMLElement, x: number, y: number) => {
      // Leave unchanged labels alone: needless style writes strain the browser.
      const tf = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`
      if (el.dataset.tf !== tf) {
        el.dataset.tf = tf
        el.style.transform = tf
      }
    }
    const crowd: Tag[] = []
    for (const [id, el] of labelEntries()) {
      if (!anchorFor(id, v)) {
        if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden'
        continue
      }
      v.project(camera)
      const off = v.z > 1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.15
      const x = (v.x * 0.5 + 0.5) * size.width
      const y = (-v.y * 0.5 + 0.5) * size.height
      if (!off && energySpots.has(id)) {
        crowd.push({ id, x, y, w: el.offsetWidth, h: el.offsetHeight, el })
        continue
      }
      write(el, x, y)
      const vis = off ? 'hidden' : 'visible'
      if (el.style.visibility !== vis) el.style.visibility = vis
    }
    if (crowd.length) {
      spread(crowd)
      for (const q of crowd) write(q.el, q.x, q.y)
    }
  })
  return null
}
