import { isAperture, roomAt } from './geometry'
import { FLOOR_H, levelY } from './levels'
import type { Item, Layout, Level, Room } from './types'

/*
 * Apartment mode (Layout.apartment): many homes are a flat in a building, not a house. The flat has no roof, it sits at
 * its height in the building (the street is drawn that many floors below its lowest level: scene/Apartment.tsx, Scene >
 * Contents, Weather), and its entrance door opens onto the stairwell, not the street: nobody waits outside it when the
 * home is empty, people coming home appear just inside it (model/people.ts), outdoor visitors do not pass by
 * (scene/Pets.tsx) and walk mode cannot leave the flat through it (scene/fps.ts > buildColliders). The plan's ground
 * outdoor rooms (gardens, roads, sidewalks, parking) are that street: they and what stands on them are drawn down there
 * (dropDepth); balconies and terraces stay with the flat.
 */

/** Highest building floor the card offers */
export const MAX_BUILDING_FLOOR = 80
/** Building floor a flat starts on when apartment mode is switched on */
export const DEFAULT_BUILDING_FLOOR = 3

export const isApartment = (layout: Pick<Layout, 'apartment'> | null | undefined) => Boolean(layout?.apartment)

/** Building floor of the plan's ground level (elevation 0); 0 for a house */
export const buildingBase = (layout: Pick<Layout, 'apartment'> | null | undefined) => layout?.apartment?.floor ?? 0

/**
 * How many floors the street is below this level: its building floor in a flat (never below the ground), 0 in a house
 * (there the ground is the level's own ground).
 */
export function streetFloors(layout: Pick<Layout, 'apartment'> | null | undefined, level: Pick<Level, 'elevation'> | null | undefined) {
  if (!layout?.apartment) return 0
  return Math.max(0, buildingBase(layout) + (level?.elevation ?? 0))
}

/**
 * How far the street is below this level (m): the building's floors under the home are 2.8 m each, the home's own floors as
 * high as they are (model/levels.ts); 0 in a house.
 */
export function streetDepth(layout: Pick<Layout, 'apartment' | 'levels'> | null | undefined, level: Pick<Level, 'id' | 'elevation'> | null | undefined) {
  if (!layout?.apartment) return 0
  return Math.max(0, buildingBase(layout) * FLOOR_H + levelY(layout.levels, level))
}

/** A valid building floor (whole number, 0 to MAX_BUILDING_FLOOR) */
export const clampFloor = (n: number) => Math.max(0, Math.min(MAX_BUILDING_FLOOR, Math.round(Number.isFinite(n) ? n : 0)))

/**
 * Rooms of the street: ground outdoor rooms (garden, road, sidewalk, crosswalk, parking: Room.type 'garden'). Under a flat
 * they lie at street level; balconies and terraces belong to the flat.
 */
export const isStreetRoom = (room: Pick<Room, 'type'>) => room.type === 'garden'

/**
 * Whether an item stands on the street: the room under it (roomAt) is a street room. Doors and windows stay in the home's
 * walls (one snapped from the garden side has its center in the garden).
 */
export function onStreet(rooms: Room[], item: Pick<Item, 'kind' | 'x' | 'z'>) {
  if (isAperture(item.kind)) return false
  const room = roomAt(rooms, item.x, item.z)
  return Boolean(room && isStreetRoom(room))
}

/**
 * How far below its level a room or an item of that level is drawn (m): in a flat its street rooms and what stands on them
 * are at street level, streetDepth below; the rest stays at the level, and everything does in a house. Drawing, labels, room
 * lights, drag planes and camera framing all go through it.
 */
export function dropDepth(layout: Pick<Layout, 'apartment' | 'levels'> | null | undefined, level: Level | null | undefined, what: Pick<Room, 'type'> | Pick<Item, 'kind' | 'x' | 'z'>) {
  const n = streetDepth(layout, level)
  if (!n || !level) return 0
  return ('kind' in what ? onStreet(level.rooms, what) : isStreetRoom(what)) ? n : 0
}

/** The flat's own part of a level: without the street rooms and what stands on them (pets and the walk stay up there) */
export function homePart(level: Level): Level {
  if (!level.rooms.some(isStreetRoom)) return level
  return { ...level, rooms: level.rooms.filter((r) => !isStreetRoom(r)), items: level.items.filter((it) => !onStreet(level.rooms, it)) }
}

/** The street part of a level: its street rooms and what stands on them (street life under a flat) */
export function streetPart(level: Level): Level {
  return { ...level, rooms: level.rooms.filter(isStreetRoom), items: level.items.filter((it) => onStreet(level.rooms, it)) }
}
