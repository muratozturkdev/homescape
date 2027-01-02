import { inRoom } from '@/model/geometry'
import { useLayout } from '@/model/layoutStore'
import type { Item, Level, Room } from '@/model/types'
import { useView } from '@/scene/camera'

/** Leaves the dashboard for the 3D view, selects the item (or the room) on its floor and flies to its room */
export function showInHome(level: Level, item?: Item, room: Room | undefined = item && level.rooms.find((r) => inRoom(r, item.x, item.z))) {
  const L = useLayout.getState()
  useView.getState().setDashboard(false)
  if (L.levelId !== level.id) L.setLevel(level.id)
  if (item) L.select({ type: 'item', id: item.id })
  else if (room) L.select({ type: 'room', id: room.id })
  if (room) useView.getState().request({ kind: 'room', id: room.id })
}
