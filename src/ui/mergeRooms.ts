import { useHa } from '@/ha/store'
import { t, tn } from '@/i18n'
import { activeLevel, useLayout } from '@/model/layoutStore'
import { mergeLosses, mergeProblem, roomsOf } from '@/model/merge'

/** Merges the rooms into the first one (the selection bar, the card of the wall between two rooms) and says what went with the walls */
export function mergeSelected(ids: string[]) {
  const level = activeLevel(useLayout.getState())
  const rooms = level ? roomsOf(level, ids) : []
  if (!level || rooms.length < 2) return
  const problem = mergeProblem(rooms)
  if (problem) {
    useHa.setState({ notice: problem === 'types' ? t('Only rooms of the same type can be merged.') : t('Only rooms that touch each other can be merged. Move them side by side first.') })
    return
  }
  const n = mergeLosses(level, rooms).size
  useLayout.getState().mergeRooms(ids)
  const vars = { room: rooms[0].name }
  useHa.setState({
    notice: n
      ? tn(n, 'The rooms are now one: {room}. The {count} door, window or item on the walls between them is gone. ⌘Z undoes it.', 'The rooms are now one: {room}. The {count} doors, windows and items on the walls between them are gone. ⌘Z undoes it.', vars)
      : t('The rooms are now one: {room}. ⌘Z undoes it.', vars),
  })
}
