import { Bot, House } from 'lucide-react'
import { useMemo, useState } from 'react'
import { vacuumCommand } from '@/ha/actions'
import { cleanRooms, cleansRooms, cleanTarget, roomVacuums, useCleaning } from '@/ha/cleaning'
import { friendlyName } from '@/ha/derive'
import { useHa } from '@/ha/store'
import type { HassEntity } from '@/ha/types'
import { t, tn } from '@/i18n'
import { isOutdoor } from '@/model/geometry'
import { activeLevel, useLayout } from '@/model/layoutStore'
import type { Room } from '@/model/types'

/*
 * Robot vacuum and rooms (ha/cleaning.ts): "Vacuum this room" on the room card, and the choice of rooms on the vacuum's
 * own card. Shown only for a vacuum that can clean areas.
 */

/** On the room card: one button per vacuum of the floor (usually one) */
export function RoomClean({ room }: { room: Room }) {
  const layout = useLayout((s) => s.layout)
  const level = useLayout((s) => activeLevel(s))
  const entities = useHa((s) => s.entities)
  const hidden = useHa((s) => s.registry?.hidden)
  const sent = useCleaning((s) => s.rooms)
  const vacuums = useMemo(() => (layout && level ? roomVacuums(layout.levels, level, entities, hidden) : []), [layout, level, entities, hidden])
  if (!vacuums.length || isOutdoor(room)) return null
  return (
    <div className="grid gap-1.5" data-room-clean>
      {vacuums.map((e) => {
        const here = e.state === 'cleaning' && sent[e.entity_id]?.includes(room.id)
        const linked = cleanTarget(room, e) != null
        const name = friendlyName(e)
        return here ? (
          <div key={e.entity_id} data-vacuum={e.entity_id} className="flex items-center gap-2 rounded-xl bg-ok-50 py-1.5 pl-3 pr-1.5">
            <Bot size={16} className="shrink-0 text-ok" />
            <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ok">{t('{name} is cleaning here', { name })}</span>
            <button type="button" onClick={() => void vacuumCommand(e, 'return_to_base')} className="flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg bg-surface px-2.5 text-[12px] font-semibold text-ink-2 transition-transform duration-150 hover:text-ink active:scale-[0.97]">
              <House size={13} />
              {t('To dock')}
            </button>
          </div>
        ) : (
          <button
            key={e.entity_id}
            type="button"
            data-vacuum={e.entity_id}
            disabled={!linked}
            onClick={() => void cleanRooms(e, [room])}
            className="flex min-h-9 items-center justify-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-[13px] font-semibold text-ink-2 transition-transform duration-150 enabled:hover:text-brand enabled:active:scale-[0.98] disabled:opacity-60"
          >
            <Bot size={15} className="shrink-0" />
            <span className="truncate">{vacuums.length > 1 ? t('Vacuum this room with {name}', { name }) : t('Vacuum this room')}</span>
          </button>
        )
      })}
      {vacuums.every((e) => cleanTarget(room, e) == null) && <p className="text-[11.5px] leading-relaxed text-ink-3">{t('Link this room to its Home Assistant area in Edit, then the vacuum can be sent here.')}</p>}
    </div>
  )
}

/** On the vacuum's card: pick rooms of its floor, then start */
export function VacuumRooms({ e }: { e: HassEntity }) {
  const layout = useLayout((s) => s.layout)
  const sent = useCleaning((s) => s.rooms[e.entity_id])
  const [picked, setPicked] = useState<string[]>([])
  const level = layout?.levels.find((l) => l.items.some((it) => it.entityId === e.entity_id || it.extras?.includes(e.entity_id)))
  if (!cleansRooms(e) || !level) return null
  const rooms = level.rooms.filter((r) => !isOutdoor(r) && cleanTarget(r, e) != null)
  if (!rooms.length) return null
  const chosen = rooms.filter((r) => picked.includes(r.id))
  const busy = e.state === 'cleaning' ? rooms.filter((r) => sent?.includes(r.id)) : []
  return (
    <div className="grid gap-2" data-vacuum-rooms>
      <span className="text-[12px] font-semibold text-ink-2">{t('Clean rooms')}</span>
      <div className="flex flex-wrap gap-1.5">
        {rooms.map((r) => {
          const on = picked.includes(r.id)
          return (
            <button
              key={r.id}
              type="button"
              aria-pressed={on}
              data-clean-room={r.id}
              onClick={() => setPicked((p) => (on ? p.filter((id) => id !== r.id) : [...p, r.id]))}
              className={`flex min-h-9 min-w-0 max-w-full items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold transition-transform duration-150 active:scale-[0.97] ${on ? 'bg-brand text-white' : 'bg-surface-2 text-ink-2 hover:text-ink'}`}
            >
              {busy.includes(r) && <span className="size-1.5 shrink-0 rounded-full bg-ok" />}
              <span className="truncate">{r.name}</span>
            </button>
          )
        })}
      </div>
      {chosen.length > 0 && (
        <button
          type="button"
          id="clean-start"
          onClick={() => void cleanRooms(e, chosen).then((ok) => ok && setPicked([]))}
          className="flex min-h-10 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-[13px] font-semibold text-white transition-transform duration-150 hover:bg-brand-600 active:scale-[0.98]"
        >
          <Bot size={15} />
          {tn(chosen.length, 'Clean {count} room', 'Clean {count} rooms')}
        </button>
      )}
      {busy.length > 0 && !chosen.length && <p className="text-[12px] text-ink-3">{t('Cleaning now: {rooms}', { rooms: busy.map((r) => r.name).join(', ') })}</p>}
    </div>
  )
}
