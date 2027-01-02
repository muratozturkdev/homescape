import { create } from 'zustand'
import { bindingsOf } from '@/model/bindings'
import { inRoom, isOutdoor } from '@/model/geometry'
import type { Item, Layout, Level, Room } from '@/model/types'
import { deviceClass, domainOf, friendlyName, num } from './derive'
import type { Entities, HaRegistry, HassEntity } from './types'

/*
 * What needs attention in the home, worked out from the states alone: smoke, gas, carbon monoxide and water are dangers
 * (a red strip, ui/Warnings.tsx), windows open in the rain and low batteries are notes. Each has an id that stays the
 * same while it lasts: one put away stays away until it is over, and shows again the next time.
 */

export type WarningKind = 'smoke' | 'gas' | 'co' | 'water' | 'rain' | 'battery'

export interface Warning {
  id: string
  kind: WarningKind
  danger: boolean
  list: { e: HassEntity; item?: Item; level?: Level; room?: Room }[]
}

const DANGERS: Record<string, WarningKind> = { smoke: 'smoke', gas: 'gas', carbon_monoxide: 'co', moisture: 'water' }
/** Batteries at or below this percentage are low */
export const LOW_BATTERY = 15
/** A rain sensor has the device class of a leak sensor: told apart by its name, or by standing outdoors */
const RAIN = /rain|regen|pluie|lluvia|chuva|pioggia|deszcz|ya[gğ]mur|дожд|hujan|雨/i
/** Charged every day or so: their battery is their owner's business */
const RECHARGED = /phone|ipad|tablet|watch|laptop|macbook|telefon|pixel|galaxy|(^|\W)sm-|vacuum|roomba|roborock|mower/i
const RECHARGED_KINDS: Item['kind'][] = ['phone', 'robotVacuum', 'stickVacuum', 'lawnMower', 'car', 'motorcycle', 'bicycle', 'homeBattery', 'ups', 'solarInverter', 'wallPanel']

/** Where the entities of the plan stand */
function places(layout: Layout | null) {
  const out = new Map<string, { item: Item; level: Level; room?: Room }>()
  for (const level of layout?.levels ?? [])
    for (const item of level.items)
      for (const id of bindingsOf(item)) if (!out.has(id)) out.set(id, { item, level, room: level.rooms.find((r) => inRoom(r, item.x, item.z)) })
  return out
}

export function homeWarnings(entities: Entities, registry: HaRegistry | null, layout: Layout | null, raining: boolean): Warning[] {
  const at = places(layout)
  const out: Warning[] = []
  const windows: Warning['list'] = []
  const batteries: Warning['list'] = []
  const silent = new Set([...(registry?.hidden ?? []), ...(layout?.dashboard?.leftOut ?? [])])
  const roomOf = (id: string) => {
    const area = registry?.entityArea[id]
    return area ? layout?.levels.flatMap((l) => l.rooms.map((room) => ({ level: l, room }))).find((x) => x.room.areaId === area) : undefined
  }
  for (const e of Object.values(entities)) {
    if (silent.has(e.entity_id)) continue
    const d = domainOf(e.entity_id)
    const dc = deviceClass(e)
    const place: Warning['list'][number] = { e, ...(at.get(e.entity_id) ?? roomOf(e.entity_id)) }
    if (d === 'binary_sensor' && e.state === 'on') {
      const kind = DANGERS[dc]
      const outside = place.room && isOutdoor(place.room)
      if (kind && !(kind === 'water' && (outside || RAIN.test(`${e.entity_id} ${friendlyName(e)}`)))) out.push({ id: `${kind}:${e.entity_id}`, kind, danger: true, list: [place] })
      else if (dc === 'window' || (['opening', 'door'].includes(dc) && place.item?.kind === 'window')) windows.push(place)
      else if (dc === 'battery') batteries.push(place)
    } else if (d === 'cover' && dc === 'window' && e.state === 'open') windows.push(place)
    else if (d === 'sensor' && dc === 'battery' && e.attributes.unit_of_measurement === '%') {
      const left = num(e.state)
      if (left == null || left > LOW_BATTERY) continue
      if (RECHARGED.test(`${e.entity_id} ${friendlyName(e)} ${registry?.entityModel?.[e.entity_id] ?? ''}`) || (place.item && RECHARGED_KINDS.includes(place.item.kind))) continue
      batteries.push(place)
    }
  }
  if (raining && windows.length) out.push({ id: 'rain', kind: 'rain', danger: false, list: windows })
  batteries.sort((a, b) => (num(a.e.state) ?? 0) - (num(b.e.state) ?? 0))
  if (batteries.length) out.push({ id: 'battery', kind: 'battery', danger: false, list: batteries })
  return out
}

/* ---------- put away ---------- */

const KEY = 'homescape-warnings-seen'
/** Entity ids put away, by warning id: a window or battery that joins later shows the note again */
type Seen = Record<string, string[]>

function read(): Seen {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Seen
    return v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, ids]) => Array.isArray(ids))) : {}
  } catch {
    return {}
  }
}
const write = (seen: Seen) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(seen))
  } catch {
    /* storage unavailable: valid for this session */
  }
}

interface SeenState {
  seen: Seen
  putAway: (w: Warning) => void
  /** Forgets what is over, so it is shown the next time */
  settle: (now: Warning[], entities: Entities) => void
}
export const useSeenWarnings = create<SeenState>()((set, get) => ({
  seen: read(),
  putAway: (w) => {
    const seen = { ...get().seen, [w.id]: w.list.map((x) => x.e.entity_id) }
    write(seen)
    set({ seen })
  },
  settle: (now, entities) => {
    const { seen } = get()
    const next: Seen = {}
    for (const [id, ids] of Object.entries(seen)) {
      const w = now.find((x) => x.id === id)
      // An entity that is not there (still connecting, another home) says nothing; a battery sensor that dropped out neither
      const kept = ids.filter((x) => !entities[x] || ['unavailable', 'unknown'].includes(entities[x].state) || w?.list.some((l) => l.e.entity_id === x))
      if (kept.length) next[id] = kept
    }
    if (JSON.stringify(next) === JSON.stringify(seen)) return
    write(next)
    set({ seen: next })
  },
}))

export const isPutAway = (w: Warning, seen: Seen) => w.list.every((x) => seen[w.id]?.includes(x.e.entity_id))
