import { create } from 'zustand'
import type { Level, Room } from '@/model/types'
import { domainOf, isUnavailable, num } from './derive'
import { isSimulated, useHa } from './store'
import type { Entities, HassEntity } from './types'

/*
 * Sending a robot vacuum to rooms (Home Assistant's vacuum.clean_area, since 2026.3). Home Assistant cleans areas: the
 * room's area (Room.areaId) goes with the command, and Home Assistant turns it into the vacuum's own map with the match the
 * user made in the vacuum's settings there. Home Assistant does not report which room is being cleaned, so the rooms sent
 * from here are remembered until the vacuum stops: the card names them and the robot in the scene drives there
 * (scene/robotRoute.ts).
 */

/** VacuumEntityFeature.CLEAN_AREA */
const CLEAN_AREA = 16384

export const cleansRooms = (e: HassEntity) => domainOf(e.entity_id) === 'vacuum' && !isUnavailable(e) && Boolean((num(e.attributes.supported_features) ?? 0) & CLEAN_AREA)

/** The area id sent for a room; the sample home's rooms have none and its vacuum is local, so the room's own id does */
export const cleanTarget = (room: Room, e: HassEntity) => room.areaId ?? (isSimulated(e.entity_id) ? room.id : null)

/** Vacuums that can be sent to rooms of a floor: the ones standing on it, else those not placed in the plan at all */
export function roomVacuums(levels: Level[], level: Level, entities: Entities, hidden: string[] = []): HassEntity[] {
  const able = Object.values(entities).filter((e) => cleansRooms(e) && !hidden.includes(e.entity_id))
  const on = (l: Level, e: HassEntity) => l.items.some((it) => it.entityId === e.entity_id || it.extras?.includes(e.entity_id))
  const here = able.filter((e) => on(level, e))
  return here.length ? here : able.filter((e) => !levels.some((l) => on(l, e)))
}

interface CleaningState {
  /** Vacuum entity id -> ids of the plan's rooms it was sent to from here */
  rooms: Record<string, string[]>
}
export const useCleaning = create<CleaningState>()(() => ({ rooms: {} }))

const AT_WORK = ['cleaning', 'paused']
const drop = (id: string) => useCleaning.setState((s) => ({ rooms: Object.fromEntries(Object.entries(s.rooms).filter(([k]) => k !== id)) }))

// The rooms are forgotten when the vacuum stops: it goes back, docks, or fails
useHa.subscribe((s, prev) => {
  if (s.entities === prev.entities) return
  for (const id of Object.keys(useCleaning.getState().rooms)) {
    const was = prev.entities[id]?.state
    const now = s.entities[id]?.state
    if (was !== now && AT_WORK.includes(was ?? '') && !AT_WORK.includes(now ?? '')) drop(id)
  }
})

/** Sends the vacuum to the rooms. False when Home Assistant refused (the store shows why) */
export async function cleanRooms(e: HassEntity, rooms: Room[]) {
  const areas = [...new Set(rooms.flatMap((r) => cleanTarget(r, e) ?? []))]
  if (!areas.length) return false
  const ok = await useHa.getState().call('vacuum', 'clean_area', { entity_id: e.entity_id, cleaning_area_id: areas })
  if (ok) useCleaning.setState((s) => ({ rooms: { ...s.rooms, [e.entity_id]: rooms.map((r) => r.id) } }))
  return ok
}
