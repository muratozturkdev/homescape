import { Droplets, PersonStanding, RotateCcw, Thermometer, type LucideIcon } from 'lucide-react'
import { useMemo } from 'react'
import { friendlyName, stateLabel } from '@/ha/derive'
import { useHa } from '@/ha/store'
import { currentLang, t } from '@/i18n'
import { activeLevel, useLayout } from '@/model/layoutStore'
import { roomSensors, SENSOR_KINDS, toggleSensor, type SensorKind } from '@/model/roomSensors'
import type { Room } from '@/model/types'

const ICON: Record<SensorKind, LucideIcon> = { temperature: Thermometer, humidity: Droplets, presence: PersonStanding }

/** Which sensors count for the room (model/roomSensors.ts): each one can be switched off or on. Nothing when it has none. */
export function RoomSensors({ room }: { room: Room }) {
  const level = useLayout((s) => activeLevel(s))
  const entities = useHa((s) => s.entities)
  const registry = useHa((s) => s.registry)
  const list = useMemo(
    () =>
      (level ? roomSensors(level, room, entities, registry) : []).sort(
        (a, b) => SENSOR_KINDS.indexOf(a.kind) - SENSOR_KINDS.indexOf(b.kind) || friendlyName(a.e).localeCompare(friendlyName(b.e), currentLang()),
      ),
    [level, room, entities, registry],
  )
  if (!list.length) return null
  const { updateRoom } = useLayout.getState()
  return (
    <div className="grid gap-1.5" data-room-sensors>
      <div className="flex min-h-7 items-center justify-between gap-2">
        <span className="text-[12px] font-semibold text-ink-2">{t('Sensors')}</span>
        {room.sensors && (
          <button type="button" id="sensors-auto" onClick={() => updateRoom(room.id, { sensors: undefined })} className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11.5px] font-semibold text-brand hover:bg-brand-50">
            <RotateCcw size={12} />
            {t('Back to automatic')}
          </button>
        )}
      </div>
      <div className="grid gap-1">
        {list.map(({ e, kind, used }) => {
          const Icon = ICON[kind]
          return (
            <button
              key={e.entity_id}
              type="button"
              role="switch"
              aria-checked={used}
              data-sensor={e.entity_id}
              title={e.entity_id}
              onClick={() => updateRoom(room.id, { sensors: toggleSensor(room, list, e.entity_id) })}
              className="flex min-h-10 min-w-0 items-center gap-2.5 rounded-xl bg-surface-2 px-3 text-left"
            >
              <Icon size={14} className={`shrink-0 ${used ? 'text-brand' : 'text-ink-3'}`} />
              <span className={`min-w-0 flex-1 truncate text-[12.5px] font-medium ${used ? 'text-ink' : 'text-ink-3'}`}>{friendlyName(e)}</span>
              <span className={`shrink-0 font-mono text-[12px] tabular-nums ${used ? 'text-ink-2' : 'text-ink-3'}`}>{stateLabel(e)}</span>
              <span className={`relative h-5 w-8.5 shrink-0 rounded-full transition-colors duration-150 ${used ? 'bg-brand' : 'bg-line'}`}>
                <span className={`absolute left-0.5 top-0.5 size-4 rounded-full bg-white shadow transition-transform duration-150 ease-out ${used ? 'translate-x-3.5' : ''}`} />
              </span>
            </button>
          )
        })}
      </div>
      <span className="text-[11px] leading-relaxed text-ink-3">
        {list.some((s) => s.official && s.auto) && !room.sensors
          ? t('Home Assistant has a sensor set for this area, so the room uses that one until you change it here.')
          : t('Switch off the ones that do not measure the room, like the temperature of a smart plug.')}
      </span>
    </div>
  )
}
