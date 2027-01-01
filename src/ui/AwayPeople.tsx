import { MapPin } from 'lucide-react'
import { friendlyName, stateLabel } from '@/ha/derive'
import { useHa } from '@/ha/store'
import { t } from '@/i18n'
import { useLayout } from '@/model/layoutStore'
import { formatDistance, useUnits } from '@/model/units'
import { awayPersons } from '@/model/whereabouts'
import { PersonPicture } from './PersonPicture'

/** Who is away: the zone they are in and how far it is (model/whereabouts.ts). Nothing while everyone is at home. */
export function AwayPeople() {
  const entities = useHa((s) => s.entities)
  const registry = useHa((s) => s.registry)
  const leftOut = useLayout((s) => s.layout?.dashboard?.leftOut)
  const units = useUnits()
  const away = awayPersons(entities, registry, leftOut)
  if (!away.length) return null
  return (
    <ul className="grid gap-2 rounded-xl bg-surface-2 px-3 py-2.5" id="away-people" aria-label={t('Away')}>
      {away.map(({ e, distance }) => (
        <li key={e.entity_id} data-away={e.entity_id} className="flex min-w-0 items-center gap-2.5">
          <PersonPicture
            e={e}
            fallback={
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface text-brand">
                <MapPin size={15} />
              </span>
            }
          />
          <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{friendlyName(e)}</span>
          <span className="min-w-0 max-w-[45%] truncate text-[12px] text-ink-3">{stateLabel(e)}</span>
          {distance != null && <span className="shrink-0 font-mono text-[12px] tabular-nums text-ink-2">{formatDistance(distance, units)}</span>}
        </li>
      ))}
    </ul>
  )
}
