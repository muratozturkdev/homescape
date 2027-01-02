import { BatteryLow, ChevronDown, CloudRain, Droplets, Flame, Wind, X, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { friendlyName, num } from '@/ha/derive'
import { useHa } from '@/ha/store'
import { homeWarnings, isPutAway, useSeenWarnings, type Warning, type WarningKind } from '@/ha/warnings'
import { useWeather } from '@/ha/weather'
import { formatNumber, t, tn } from '@/i18n'
import { useLayout } from '@/model/layoutStore'
import { showInHome } from './showItem'

/*
 * Warnings (ha/warnings.ts). A danger is a red strip under the alarm's one, over everything (ui/AlarmBanner.tsx holds both);
 * a note is a small card at the edge of the 3D view, and a row on top of the Dashboard.
 */

const ICON: Record<WarningKind, LucideIcon> = { smoke: Flame, gas: Wind, co: Wind, water: Droplets, rain: CloudRain, battery: BatteryLow }

/** All warnings that were not put away */
function useWarnings(): Warning[] {
  const entities = useHa((s) => s.entities)
  const registry = useHa((s) => s.registry)
  const live = useHa((s) => s.source?.kind === 'live')
  const layout = useLayout((s) => s.layout)
  const weather = useWeather()
  const seen = useSeenWarnings((s) => s.seen)
  // A weather previewed in the scene is no rain on a real home
  const raining = weather.fx.rain > 0 && !(weather.preview && live)
  const all = useMemo(() => homeWarnings(entities, registry, layout, raining), [entities, registry, layout, raining])
  useEffect(() => useSeenWarnings.getState().settle(all, entities), [all, entities])
  return useMemo(() => all.filter((w) => !isPutAway(w, seen)), [all, seen])
}

const dangerTitle = (k: WarningKind) => (k === 'smoke' ? t('Smoke detected') : k === 'gas' ? t('Gas detected') : k === 'co' ? t('CO detected') : t('Water detected'))

export function useDangers() {
  return useWarnings().filter((w) => w.danger)
}

export function DangerStrip({ w }: { w: Warning }) {
  const Icon = ICON[w.kind]
  const { e, item, level, room } = w.list[0]
  return (
    <div role="alert" data-warning={w.id} className="pointer-events-auto flex max-w-full items-center gap-3 rounded-2xl bg-miss py-2 pl-4 pr-2 text-white shadow-lg">
      <Icon size={20} className="shrink-0 animate-pulse" />
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-semibold">{dangerTitle(w.kind)}</span>
        <span className="block truncate text-[12px] opacity-90">{[room?.name, friendlyName(e)].filter(Boolean).join(' · ')}</span>
      </span>
      {level && (
        <button type="button" data-warning-show onClick={() => showInHome(level, item, room)} className="min-h-9 shrink-0 rounded-xl bg-white px-3 text-[13px] font-semibold text-miss transition-transform duration-150 hover:bg-white/90 active:scale-[0.97]">
          {t('Show')}
        </button>
      )}
      <button type="button" data-warning-close aria-label={t('Dismiss')} title={t('Dismiss')} onClick={() => useSeenWarnings.getState().putAway(w)} className="grid size-9 shrink-0 place-items-center rounded-xl hover:bg-white/15">
        <X size={17} />
      </button>
    </div>
  )
}

function Note({ w, wide }: { w: Warning; wide: boolean }) {
  const [open, setOpen] = useState(false)
  const Icon = ICON[w.kind]
  const n = w.list.length
  const title = w.kind === 'rain' ? tn(n, 'Rain: {count} window is open', 'Rain: {count} windows are open') : tn(n, '{count} low battery', '{count} low batteries')
  const value = (e: Warning['list'][number]['e']) => (w.kind === 'battery' && num(e.state) != null ? t('{value}%', { value: formatNumber(num(e.state), 0) }) : '')
  return (
    <div data-warning={w.id} className={`glass pointer-events-auto rounded-2xl ${wide ? 'w-full' : 'w-[min(300px,100%)]'}`}>
      <div className="flex items-center gap-2.5 py-1.5 pl-2 pr-1.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-warn-50 text-warn">
          <Icon size={18} />
        </span>
        <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex min-h-10 min-w-0 flex-1 items-center gap-1.5 text-left">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold">{title}</span>
            {!open && <span className="block truncate text-[11.5px] text-ink-2">{w.list.map((x) => friendlyName(x.e)).join(', ')}</span>}
          </span>
          <ChevronDown size={15} className={`shrink-0 text-ink-3 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
        </button>
        <button type="button" data-warning-close aria-label={t('Dismiss')} title={t('Dismiss')} onClick={() => useSeenWarnings.getState().putAway(w)} className="grid size-9 shrink-0 place-items-center rounded-xl text-ink-3 hover:bg-surface-2 hover:text-ink">
          <X size={16} />
        </button>
      </div>
      {open && (
        <ul className="grid max-h-[40vh] gap-0.5 overflow-y-auto px-1.5 pb-1.5">
          {w.list.map(({ e, item, level, room }) => (
            <li key={e.entity_id}>
              <button
                type="button"
                disabled={!level}
                data-warning-row={e.entity_id}
                onClick={() => level && showInHome(level, item, room)}
                className="flex min-h-10 w-full items-center gap-2 rounded-xl px-2.5 text-left text-[13px] enabled:hover:bg-surface-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{friendlyName(e)}</span>
                  {room && <span className="block truncate text-[11.5px] text-ink-3">{room.name}</span>}
                </span>
                <span className="shrink-0 font-mono text-[13px] font-semibold tabular-nums text-warn">{value(e)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Notes at the edge of the 3D view: bottom left above the room bar; under the top bar on narrow screens */
export function WarningNotes() {
  const all = useWarnings()
  const notes = all.filter((w) => !w.danger)
  if (!notes.length) return null
  return (
    // On a narrow screen the strip of a danger takes this place
    <div id="warning-notes" className={`pointer-events-none absolute left-3 right-16 top-3 z-20 flex-col items-start gap-2 ${notes.length < all.length ? 'hidden lg:flex' : 'flex'} lg:bottom-24 lg:left-4 lg:right-auto lg:top-auto`}>
      {notes.map((w) => (
        <Note key={w.id} w={w} wide={false} />
      ))}
    </div>
  )
}

/** The same notes as rows on the Dashboard */
export function DashboardNotes() {
  const notes = useWarnings().filter((w) => !w.danger)
  if (!notes.length) return null
  return (
    <div id="dash-notes" className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
      {notes.map((w) => (
        <Note key={w.id} w={w} wide />
      ))}
    </div>
  )
}
