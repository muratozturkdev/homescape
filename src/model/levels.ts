import { isOutdoor, rectsOf, roomAt, WALL_H } from './geometry'
import { CEILING } from './rules'
import type { Item, Level, Rect, Room } from './types'

/*
 * Floor heights. A level's `elevation` is its floor number (0 ground, 1 first floor, ...), which also decides how high it
 * is drawn when no height is given: FLOOR_H (2.8 m) per floor number. `Level.height` (optional, metres) overrides the
 * distance from this level's floor to the floor of the level above, so floors can have their own storey height (3.2 m,
 * 2.5 m, ...). An elevation between two floor numbers (0.86) is a split level. Plans without `height` and with whole floor
 * numbers keep exactly their old heights. Everything that depends on them asks here: floors, walls, ceilings and what
 * hangs from them, roofs, stairs, the walk, a flat's street.
 */

/** Default height between levels (wall 2.6 + slab 0.2): lower levels are drawn this far down in the scene. */
export const FLOOR_H = 2.8
/** Thickness of a floor slab: walls stop this far below the floor above */
const SLAB_H = FLOOR_H - WALL_H
/** Storey heights the floor menu takes: the lowest still has walls as high as a door */
export const MIN_STOREY_H = 2.4
export const MAX_STOREY_H = 8
/** Less than a storey: a floor closer than this above a room is no ceiling for it, one this much higher leaves an empty storey */
const SPLIT = 1.5

/** Storey height of a level (distance from its floor to the floor above): Level.height when set, else 2.8 m. */
export function levelHeight(level: Pick<Level, 'height'>): number {
  const h = level.height
  return typeof h === 'number' && Number.isFinite(h) && h > 0 ? h : FLOOR_H
}

/** Wall height of a level on its own: its storey height without the slab (2.6 m by default) */
export function storeyWallHeight(level: Pick<Level, 'height'> | null | undefined): number {
  const h = level ? levelHeight(level) : FLOOR_H
  // A split level can be closer to the next floor than a wall is high (a plan file): its own walls stay the usual ones
  return h === FLOOR_H || h < SPLIT ? WALL_H : h - SLAB_H
}

/** Levels ordered from the lowest floor up (same elevation keeps the plan order). */
export function levelsUp(levels: Level[]): Level[] {
  return levels
    .map((l, i) => ({ l, i }))
    .sort((a, b) => (a.l.elevation ?? 0) - (b.l.elevation ?? 0) || a.i - b.i)
    .map((x) => x.l)
}

// Selectors ask for these on every store change; the plan's level list is a new one whenever anything in it changed
const heights = new WeakMap<Level[], Map<string, number>>()
const walls = new WeakMap<Level[], Map<Room, number>>()

/**
 * Floor height (world y) of every level. A level sits one storey height over the one below: the lower level's `height` when
 * set, else (elevation difference) * FLOOR_H. The lowest level from the ground up sits at elevation * FLOOR_H, so a deep
 * basement goes further down instead of lifting the house.
 */
export function levelYMap(levels: Level[]): Map<string, number> {
  const known = heights.get(levels)
  if (known) return known
  const up = levelsUp(levels)
  const ys: number[] = []
  up.forEach((l, i) => {
    const below = up[i - 1]
    const steps = below ? (l.elevation ?? 0) - (below.elevation ?? 0) : 0
    ys.push(below ? ys[i - 1] + (steps > 0 ? (below.height ? levelHeight(below) : steps * FLOOR_H) : 0) : 0)
  })
  const ground = Math.max(0, up.findIndex((l) => (l.elevation ?? 0) >= 0))
  const shift = up.length ? (up[ground].elevation ?? 0) * FLOOR_H - ys[ground] : 0
  const out = new Map(up.map((l, i) => [l.id, ys[i] + shift]))
  heights.set(levels, out)
  return out
}

/** Floor height (world y) of one level; falls back to elevation * FLOOR_H when the level is not in the plan. */
export function levelY(levels: Level[], level: Pick<Level, 'id' | 'elevation'> | null | undefined): number {
  if (!level) return 0
  return levelYMap(levels).get(level.id) ?? (level.elevation ?? 0) * FLOOR_H
}

/** The next level above (by elevation order), or null for the top floor. */
export function levelAbove(levels: Level[], level: Pick<Level, 'id'>): Level | null {
  const up = levelsUp(levels)
  const i = up.findIndex((l) => l.id === level.id)
  return i >= 0 && i + 1 < up.length ? up[i + 1] : null
}

/** The next level below (by elevation order), or null for the lowest floor. */
export function levelBelow(levels: Level[], level: Pick<Level, 'id'>): Level | null {
  const up = levelsUp(levels)
  const i = up.findIndex((l) => l.id === level.id)
  return i > 0 ? up[i - 1] : null
}

/**
 * Height a flight of stairs on this level rises: from its floor to the floor of the level above (this level's storey
 * height when no level stands above).
 */
export function stairsRise(levels: Level[], level: Level): number {
  const above = levelAbove(levels, level)
  if (!above) return levelHeight(level)
  const rise = levelY(levels, above) - levelY(levels, level)
  return rise > 0.2 ? rise : levelHeight(level)
}

/** Storey height of a level without a height of its own: 2.8 m for every floor number up to the next level */
export function usualHeight(levels: Level[], level: Level): number {
  const above = levelAbove(levels, level)
  const steps = above ? (above.elevation ?? 0) - (level.elevation ?? 0) : 1
  return (steps > 0 ? steps : 1) * FLOOR_H
}

const overlapArea = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z))
const sharedArea = (a: Room, b: Room) => rectsOf(a).reduce((s, q) => s + rectsOf(b).reduce((n, r) => n + overlapArea(q, r), 0), 0)
/** A room sits over another when at least 30% of its area is above it (ignores a wall-thin or corner overlap) */
const covers = (upper: Room, lower: Room) => {
  const area = rectsOf(lower).reduce((s, r) => s + r.w * r.d, 0)
  return area > 0 && sharedArea(upper, lower) / area >= 0.3
}

/**
 * Height of a room's walls and ceiling above its level's floor: the storey's own (2.6 m by default), or up to the floor
 * that lies over the room when that is less than a storey off (a split level). A floor further up leaves an empty storey in
 * between (often only a room that was not drawn): the walls stay as high as the others.
 */
export function roomWallHeight(levels: Level[], level: Level, room: Room): number {
  let known = walls.get(levels)
  if (!known) walls.set(levels, (known = new Map()))
  const before = known.get(room)
  if (before !== undefined) return before
  const own = storeyWallHeight(level)
  const y0 = levelY(levels, level)
  let over = Infinity
  for (const o of levels) {
    const up = levelY(levels, o) - y0
    if (o.id !== level.id && up >= SPLIT && up < over && o.rooms.some((r) => covers(r, room))) over = up
  }
  const h = over - SLAB_H - own < SPLIT && Math.abs(over - SLAB_H - own) > 0.001 ? over - SLAB_H : own
  known.set(room, h)
  return h
}

/**
 * Wall height of one wall run (room side): the room's own height, raised to its neighbor's on a shared interior wall so
 * both halves of the wall end at the same height.
 */
export function runWallHeight(levels: Level[], level: Level, room: Room, neighborId?: string | null): number {
  const other = neighborId ? level.rooms.find((r) => r.id === neighborId) : null
  const own = roomWallHeight(levels, level, room)
  return other ? Math.max(own, roomWallHeight(levels, level, other)) : own
}

/**
 * Height of the band under a room's exterior walls that closes the slab between them and the walls of the floor below (0:
 * nothing is drawn below). Usually the slab; more over a split level whose walls end lower, and down to the ground when
 * this level is itself only a few steps up.
 */
export function slabBand(levels: Level[], level: Level, room: Room): number {
  const below = levelBelow(levels, level)
  if ((level.elevation ?? 0) <= 0 || !below || (below.elevation ?? 0) < 0) return 0
  const y = levelY(levels, level)
  const step = y - levelY(levels, below)
  let gap = step < SPLIT ? Math.max(SLAB_H, step) : SLAB_H
  for (const o of levels) {
    const yo = levelY(levels, o)
    if ((o.elevation ?? 0) < 0 || yo >= y) continue
    for (const r of o.rooms) {
      if (isOutdoor(r) || sharedArea(r, room) < 0.5) continue
      const g = y - yo - roomWallHeight(levels, o, r)
      if (g < SPLIT) gap = Math.max(gap, g)
    }
  }
  return gap + 0.01
}

/**
 * How much higher (or lower) than the models are built an item is drawn: what hangs from the ceiling follows it. The
 * models hang at WALL_H; a pergola stands on the ground and outdoors there is no ceiling.
 */
export function ceilingLift(levels: Level[], level: Level, it: Pick<Item, 'kind' | 'x' | 'z'>): number {
  if (it.kind === 'pergola' || !CEILING.includes(it.kind)) return 0
  const room = roomAt(level.rooms, it.x, it.z)
  return room && !isOutdoor(room) ? roomWallHeight(levels, level, room) - WALL_H : 0
}
