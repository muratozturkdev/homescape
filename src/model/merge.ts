import { isStreetSurface, rectsOf, rectsTouch } from './geometry'
import type { Level, Rect, Room } from './types'
import { roomWalls, wallItems, withLists, type WallState } from './walls'

/*
 * Merging rooms into one (GitHub issue #29): an odd floor plan drawn as several rooms becomes a single room with parts.
 * The first room gives the name, floor, type and Home Assistant area (another room's area when it has none). The walls
 * between the rooms go with the doors, windows and items on them; everything standing in the rooms stays where it is.
 */

/** Why the rooms cannot become one: 'types' (a room and a garden, a road and a sidewalk), 'apart' (they do not touch) */
export type MergeProblem = 'types' | 'apart'

export function mergeProblem(rooms: Room[]): MergeProblem | null {
  const [first, ...rest] = rooms
  const type = (r: Room) => r.type ?? 'room'
  const street = (r: Room) => (isStreetSurface(r) ? r.floor : null)
  if (rest.some((r) => type(r) !== type(first) || street(r) !== street(first))) return 'types'
  // Every room must be reached from the first one over shared edges
  const reached = [first]
  let left = rest
  for (let i = 0; i < reached.length; i++) {
    const near = left.filter((r) => rectsOf(r).some((a) => rectsOf(reached[i]).some((b) => rectsTouch(a, b))))
    reached.push(...near)
    left = left.filter((r) => !near.includes(r))
  }
  return left.length ? 'apart' : null
}

const same = (a: number, b: number) => Math.abs(a - b) < 1e-3

/** One rectangle when the two make one (the same span side by side), else null */
function joined(a: Rect, b: Rect): Rect | null {
  if (same(a.z, b.z) && same(a.d, b.d) && (same(a.x + a.w, b.x) || same(b.x + b.w, a.x))) return { x: Math.min(a.x, b.x), z: a.z, w: a.w + b.w, d: a.d }
  if (same(a.x, b.x) && same(a.w, b.w) && (same(a.z + a.d, b.z) || same(b.z + b.d, a.z))) return { x: a.x, z: Math.min(a.z, b.z), w: a.w, d: a.d + b.d }
  return null
}

/** The rectangles with neighbors that make a bigger rectangle joined, so the room keeps as few parts as it can */
function joinRects(rects: Rect[]): Rect[] {
  const out = [...rects]
  for (let i = 0; i < out.length; i++)
    for (let j = i + 1; j < out.length; j++) {
      const r = joined(out[i], out[j])
      if (!r) continue
      out[i] = r
      out.splice(j, 1)
      // The bigger rectangle may now fit one that was passed already
      i = -1
      break
    }
  return out
}

/** Ids of the doors, windows and items on the walls between the rooms: they go when the rooms are merged */
export function mergeLosses(level: Level, rooms: Room[]): Set<string> {
  return new Set(rooms.flatMap((a) => rooms.flatMap((b) => (a === b ? [] : wallItems(level, a, b.id).map((it) => it.id)))))
}

/** The rooms with these ids, in the order of the ids */
export const roomsOf = (level: Level, ids: string[]) => ids.flatMap((id) => level.rooms.find((r) => r.id === id) ?? [])

/** The level with the rooms merged into the first one; unchanged when they cannot be merged */
export function mergeRooms(level: Level, ids: string[]): Level {
  const rooms = roomsOf(level, ids)
  if (rooms.length < 2 || mergeProblem(rooms)) return level
  const [first] = rooms
  const inside = new Set(rooms.map((r) => r.id))
  // A wall of the new room toward a neighbor or a side can come from several rooms. It stays left out (or half) only when
  // all of them had it so: a standing wall keeps its doors and windows.
  const states = new Map<string, WallState[]>()
  for (const r of rooms) for (const w of roomWalls(r, level.rooms)) if (!inside.has(w.key)) states.set(w.key, [...(states.get(w.key) ?? []), w.state])
  const keys = (state: WallState) => [...states].flatMap(([key, all]) => ((all.includes('wall') ? 'wall' : all.includes('half') ? 'half' : 'open') === state ? [key] : []))
  const [main, ...parts] = joinRects(rooms.flatMap(rectsOf))
  const { parts: _parts, ...base } = first
  const room = withLists({ ...base, ...main, ...(parts.length ? { parts } : {}), areaId: rooms.find((r) => r.areaId)?.areaId ?? null }, keys('open'), keys('half'))
  const gone = mergeLosses(level, rooms)
  const outside = (list?: string[]) => (list ?? []).filter((k) => !inside.has(k))
  return {
    ...level,
    rooms: level.rooms.flatMap((r) => {
      if (r.id === first.id) return [room]
      if (inside.has(r.id)) return []
      // The neighbors' entries for these rooms are in the new room's lists now
      return [r.open?.some((k) => inside.has(k)) || r.half?.some((k) => inside.has(k)) ? withLists(r, outside(r.open), outside(r.half)) : r]
    }),
    items: gone.size ? level.items.filter((it) => !gone.has(it.id)) : level.items,
  }
}
