import { canToggle } from '@/ha/actions'
import { isReading } from '@/ha/derive'
import type { Entities, HassEntity } from '@/ha/types'
import { bindingsOf, itemLightIds } from './bindings'
import { isLightKind } from './catalog'
import { isRowHidden, roomKey } from './dashboardLayout'
import { ownsItem } from './geometry'
import type { DashboardLayout, Item, Level, Room } from './types'

/*
 * The devices of a room as lists: the room's card on the Dashboard and the room panel in view mode. A device shows once
 * in both, however many items it is bound to (one light placed as four spots), and a row hidden on the card is hidden in
 * the panel too (GitHub issue #33).
 */

export interface DeviceRow {
  e: HassEntity
  item: Item
}

/** Key of a device row on the room's card (DashboardLayout.rows) */
export const deviceRowKey = (r: DeviceRow) => `${r.item.id}|${r.e.entity_id}`

/** Main entities of the room's items (controllable ones first) and the room's lights. */
export function roomDevices(room: Room, level: Level, entities: Entities) {
  const items = level.items.filter((it) => ownsItem(room, it, level.rooms))
  const seen = new Set<string>()
  const rows: DeviceRow[] = []
  for (const it of items) {
    for (const id of bindingsOf(it)) {
      const e = entities[id]
      if (!e || seen.has(id)) continue
      // Sensors among the extras (temperature, humidity, battery...) go to the room header; rows only for main or controllable entities
      if (id !== it.entityId && !canToggle(e)) continue
      seen.add(id)
      rows.push({ e, item: it })
    }
  }
  rows.sort((a, b) => Number(isReading(a.e)) - Number(isReading(b.e)))
  const lights = [...new Set(items.flatMap(itemLightIds))].map((id) => entities[id]).filter((e): e is HassEntity => Boolean(e))
  return { rows, lights }
}

/**
 * Rows of the room panel: one per item with its first known entity and the one its button switches. Items that would show
 * the same entity and button share a row, under the name of a lamp if there is one among them (not of the picture that
 * follows the same light).
 */
export function roomPanelRows(room: Room, level: Level, entities: Entities, dash?: DashboardLayout): (DeviceRow & { tog?: HassEntity })[] {
  const card = roomKey(room.id)
  const hidden = new Set(roomDevices(room, level, entities).rows.filter((r) => isRowHidden(dash, card, deviceRowKey(r))).map((r) => r.e.entity_id))
  const rows = new Map<string, DeviceRow & { tog?: HassEntity }>()
  for (const item of level.items) {
    if (!ownsItem(room, item, level.rooms)) continue
    const known = bindingsOf(item).map((id) => entities[id]).filter((e): e is HassEntity => Boolean(e))
    const e = known[0]
    if (!e || hidden.has(e.entity_id)) continue
    const tog = known.find((x) => canToggle(x))
    const key = `${e.entity_id}|${tog?.entity_id ?? ''}`
    const row = rows.get(key)
    if (!row) rows.set(key, { e, item, tog })
    else if (isLightKind(item.kind) && !isLightKind(row.item.kind)) row.item = item
  }
  return [...rows.values()]
}
