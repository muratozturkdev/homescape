import { useMemo } from 'react'
import { useCleaning } from '@/ha/cleaning'
import { inRoom, rectsOf, roomAt } from '@/model/geometry'
import { useLayout } from '@/model/layoutStore'
import { personGrid } from '@/model/people'
import { findPath, isFree, lineFree, nearestFree } from '@/model/pets'
import type { Item, Level, Room } from '@/model/types'

/*
 * Way of a robot vacuum sent to rooms (ha/cleaning.ts): from its dock through the doors into the first room, up and down
 * the room in lanes around the furniture, then the next room. The walking grid of the people is used (the same clearance
 * and the same doors).
 */

export interface Point {
  x: number
  z: number
}
export interface RobotRoute {
  /** From the dock to the first room; driven back when it returns */
  out: Point[]
  /** The lanes, driven over and over while it cleans */
  lanes: Point[]
  /** The way back to the dock from a point on the route */
  home: (from: Point) => Point[]
}

/** Distance between two lanes (m): the width of the robot */
const LANE = 0.36

/** Lanes over the free floor of a room, starting next to `from`; a stretch blocked by furniture is driven around */
function roomLanes(level: Level, room: Room, from: Point): Point[] {
  const g = personGrid(level)
  const index = g.rooms.findIndex((r) => r.id === room.id)
  const out: Point[] = []
  let at = from
  const go = (p: Point) => {
    if (lineFree(g, at, p)) out.push(p)
    else out.push(...(findPath(g, at, p) ?? []))
    at = out[out.length - 1] ?? at
  }
  for (const r of rectsOf(room)) {
    const alongX = r.w >= r.d
    const [lo, hi, a0, a1] = alongX ? [r.z, r.z + r.d, r.x, r.x + r.w] : [r.x, r.x + r.w, r.z, r.z + r.d]
    const n = Math.max(1, Math.round((hi - lo - 0.5) / LANE))
    for (let i = 0; i <= n; i++) {
      const c = lo + 0.25 + ((hi - lo - 0.5) * i) / n
      // The free stretches of the lane, in driving order
      const spans: [number, number][] = []
      for (let a = a0 + 0.2; a <= a1 - 0.2; a += 0.12) {
        const x = alongX ? a : c
        const z = alongX ? c : a
        if (!isFree(g, x, z) || !inRoom(room, x, z)) continue
        const last = spans[spans.length - 1]
        if (last && a - last[1] < 0.13) last[1] = a
        else spans.push([a, a])
      }
      const back = i % 2 === 1
      for (const [s, e] of back ? spans.reverse() : spans) {
        if (e - s < 0.3) continue
        const ends = back ? [e, s] : [s, e]
        for (const a of ends) go(alongX ? { x: a, z: c } : { x: c, z: a })
      }
    }
  }
  if (out.length) return out
  // A room with no lane free (full of furniture): the robot stays at its door
  const p = nearestFree(g, room.x + room.w / 2, room.z + room.d / 2, { room: index })
  return p ? [p] : []
}

export function robotRoute(level: Level, item: Item, roomIds: string[]): RobotRoute | null {
  const rooms = roomIds.flatMap((id) => level.rooms.find((r) => r.id === id) ?? [])
  if (!rooms.length) return null
  const dock = { x: item.x + Math.sin(item.rot) * 0.22, z: item.z + Math.cos(item.rot) * 0.22 }
  const lanes: Point[] = []
  let at: Point = dock
  for (const room of rooms) {
    const next = roomLanes(level, room, at)
    lanes.push(...next)
    at = next[next.length - 1] ?? at
  }
  // The way in belongs to `out`: the lanes are driven again and again
  while (lanes.length > 1 && !inRoom(rooms[0], lanes[0].x, lanes[0].z)) lanes.shift()
  if (!lanes.length) return null
  const first = lanes[0]
  // Already in the room of the dock: no way out to drive
  const home = (from: Point) => [...(findPath(personGrid(level), from, dock) ?? []), dock]
  if (roomAt(level.rooms, dock.x, dock.z)?.id === rooms[0].id) return { out: [dock], lanes, home }
  return { out: [dock, ...(findPath(personGrid(level), dock, first) ?? [])], lanes, home }
}

/** The route of a placed robot vacuum while it cleans rooms sent from here; worked out once per order */
export function useRobotRoute(item: Item, level: () => Level | undefined): RobotRoute | undefined {
  const rooms = useCleaning((s) => (item.kind === 'robotVacuum' && item.entityId ? s.rooms[item.entityId] : undefined))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (rooms ? (robotRoute(level() ?? useLayout.getState().layout!.levels[0], item, rooms) ?? undefined) : undefined), [rooms, item.x, item.z, item.rot])
}
