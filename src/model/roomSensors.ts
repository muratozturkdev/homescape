import { num } from '@/ha/derive'
import type { Entities, HaRegistry, HassEntity } from '@/ha/types'
import { bindingsOf } from './bindings'
import { ownsItem, roomAt } from './geometry'
import type { ItemKind, Level, Room } from './types'

/*
 * Which sensors speak for a room (GitHub issue #33): its temperature and humidity (ui/useHome.ts, ui/Dashboard.tsx) and the
 * motion that brings people there (model/people.ts). A room's sensors are the ones in its Home Assistant area and the ones
 * bound to its items. Until the user picks some (Room.sensors, ui/RoomSensors.tsx):
 * - the sensor set for the area in Home Assistant is the only one for temperature or humidity;
 * - without one, all of them count, except what does not measure the room: entities Home Assistant hides or marks as
 *   diagnostic (the inside of a smart plug) and sensors bound to an item with a climate of its own (a fridge).
 */

export type SensorKind = 'temperature' | 'humidity' | 'presence'
export const SENSOR_KINDS: SensorKind[] = ['temperature', 'humidity', 'presence']
const PRESENCE = ['motion', 'occupancy', 'presence']

/** Items whose temperature and humidity are their own, not the room's */
const OWN_CLIMATE = new Set<ItemKind>([
  'fridge', 'freezer', 'wineFridge', 'stove', 'oven', 'microwave', 'airFryer', 'toaster', 'multicooker', 'kettle', 'coffeeMachine', 'waterDispenser',
  'dishwasher', 'washer', 'dryer', 'waterHeater', 'waterValve', 'pool', 'hotTub', 'sauna', 'aquarium', 'fishbowl', 'grill', 'woodStove', 'firePit',
  'computer', 'nas', 'router', 'serverRack', 'ups', 'printer', 'phone', 'plug', 'powerStrip', 'powerMeter', 'solarInverter', 'solarPanel', 'homeBattery', 'evCharger', 'generator', 'car', 'acOutdoor', 'weatherStation',
  'rainBarrel', 'greenhouse', 'chickenCoop', 'petCage', 'robotVacuum', 'lawnMower',
  'heatPump', 'underfloorHeating', 'waterMeter', 'gasMeter', 'breakerPanel', 'vegetableBed', 'pizzaOven', 'caravan',
])

export function sensorKind(e: HassEntity): SensorKind | null {
  const dc = String(e.attributes.device_class)
  if (e.entity_id.startsWith('sensor.')) return dc === 'temperature' || dc === 'humidity' ? dc : null
  return e.entity_id.startsWith('binary_sensor.') && PRESENCE.includes(dc) ? 'presence' : null
}

/** Room of an entity: the room of the item it is bound to, else the room linked to its Home Assistant area */
export function sensorRoom(level: Level, registry: HaRegistry | null | undefined, id: string) {
  const it = level.items.find((i) => bindingsOf(i).includes(id))
  if (it) return roomAt(level.rooms, it.x, it.z)?.id
  const area = registry?.entityArea[id]
  return area ? level.rooms.find((r) => r.areaId === area)?.id : undefined
}

const byArea = new WeakMap<HaRegistry, Map<string, string[]>>()
function idsInArea(registry: HaRegistry | null | undefined, areaId: string | null | undefined): string[] {
  if (!registry || !areaId) return []
  let index = byArea.get(registry)
  if (!index) {
    index = new Map()
    for (const [id, area] of Object.entries(registry.entityArea)) {
      if (!area) continue
      if (!index.has(area)) index.set(area, [])
      index.get(area)!.push(id)
    }
    byArea.set(registry, index)
  }
  return index.get(areaId) ?? []
}

export interface RoomSensor {
  e: HassEntity
  kind: SensorKind
  /** Counts for the room now */
  used: boolean
  /** Counts when nothing is picked by hand */
  auto: boolean
  /** Set for the area in Home Assistant */
  official: boolean
}

/** All sensors of the room, the ones that do not count too */
export function roomSensors(level: Level, room: Room, entities: Entities, registry: HaRegistry | null | undefined, kinds: SensorKind[] = SENSOR_KINDS): RoomSensor[] {
  const ids = new Set(idsInArea(registry, room.areaId))
  const placed = new Set<string>()
  const own = new Set<string>()
  for (const it of level.items) {
    const bound = bindingsOf(it)
    if (!bound.length) continue
    const here = ownsItem(room, it, level.rooms)
    for (const id of bound) {
      if (here) ids.add(id)
      if (OWN_CLIMATE.has(it.kind)) own.add(id)
      else if (here) placed.add(id)
    }
  }
  const area = room.areaId ? registry?.areas.find((a) => a.area_id === room.areaId) : undefined
  const set = { temperature: area?.temperature_entity_id, humidity: area?.humidity_entity_id, presence: null }
  const skip = new Set(registry?.skip)
  return kinds.flatMap((kind) => {
    const official = set[kind] && entities[set[kind]] && sensorKind(entities[set[kind]]) === kind ? set[kind] : null
    const list = [...(official ? new Set([official, ...ids]) : ids)]
      .map((id) => entities[id])
      .filter((e): e is HassEntity => Boolean(e) && sensorKind(e) === kind)
      // Motion counts in one room only: a sensor bound to an item in another room is that room's
      .filter((e) => kind !== 'presence' || sensorRoom(level, registry, e.entity_id) === room.id)
    const auto = (id: string) => (official ? id === official : placed.has(id) || (!skip.has(id) && (kind === 'presence' || !own.has(id))))
    const chosen = room.sensors?.[kind]
    // Picked sensors that are all gone from the room (renamed, another area linked): automatic again. An empty list means none
    const picked = Array.isArray(chosen) && (!chosen.length || list.some((e) => chosen.includes(e.entity_id))) ? chosen : null
    return list.map((e) => ({ e, kind, used: picked ? picked.includes(e.entity_id) : auto(e.entity_id), auto: auto(e.entity_id), official: e.entity_id === official }))
  })
}

/** Average of the room's temperature or humidity sensors that count; null without a reading */
export function roomReading(level: Level, room: Room, entities: Entities, registry: HaRegistry | null | undefined, kind: 'temperature' | 'humidity'): number | null {
  const xs = roomSensors(level, room, entities, registry, [kind])
    .filter((s) => s.used)
    .map((s) => num(s.e.state))
    .filter((n): n is number => n != null)
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null
}

/** Room.sensors after switching one sensor on or off; undefined when that leaves everything automatic */
export function toggleSensor(room: Room, list: RoomSensor[], id: string): Room['sensors'] {
  const kind = list.find((s) => s.e.entity_id === id)?.kind
  if (!kind) return room.sensors
  const same = list.filter((s) => s.kind === kind)
  const on = same.filter((s) => (s.e.entity_id === id ? !s.used : s.used)).map((s) => s.e.entity_id)
  const { [kind]: _old, ...rest } = room.sensors ?? {}
  const next = same.every((s) => s.auto === on.includes(s.e.entity_id)) ? rest : { ...rest, [kind]: on }
  return Object.keys(next).length ? next : undefined
}
