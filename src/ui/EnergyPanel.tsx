import { X } from 'lucide-react'
import { type EnergyDevice, FLOW_MIN, powerText, useEnergy } from '@/ha/energy'
import { useHa } from '@/ha/store'
import { friendlyName } from '@/ha/derive'
import { formatNumber, t } from '@/i18n'
import { useView } from '@/scene/camera'
import type { EnergyKind } from '@/scene/energyMap'
import { itemName } from './Bindings'
import { ENERGY_ICON, useEnergyColor } from './EnergyTags'
import { KIND_ICON } from './kindIcons'
import { showInHome } from './showItem'

function Row({ kind, label, hint, value }: { kind: 'solar' | 'battery' | 'grid' | 'home'; label: string; hint?: string; value: number | null }) {
  const color = useEnergyColor()
  const Icon = ENERGY_ICON[kind]
  return (
    <div data-energy-row={kind} className="flex items-center gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={color(kind)}>
        <Icon size={17} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold text-ink">{label}</span>
        {hint && <span className="block truncate text-[11.5px] text-ink-3">{hint}</span>}
      </span>
      <span className="font-mono text-[14px] font-semibold tabular-nums text-ink">{powerText(value)}</span>
    </div>
  )
}

function DeviceRow({ d, max }: { d: EnergyDevice; max: number }) {
  const color = useEnergyColor()
  const entity = useHa((s) => s.entities[d.id])
  const main = useHa((s) => (d.item?.entityId ? s.entities[d.item.entityId] : undefined))
  const Icon = d.item ? KIND_ICON[d.item.kind] : null
  const name = d.name ?? (d.item ? itemName(d.item, main) : friendlyName(entity))
  const inner = (
    <>
      <span className="grid size-7 shrink-0 place-items-center text-ink-3">{Icon && <Icon size={16} />}</span>
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[12.5px] text-ink">{name}</span>
          <span className="shrink-0 font-mono text-[12px] tabular-nums text-ink-2">{powerText(d.w)}</span>
        </span>
        <span className="h-1 overflow-hidden rounded-full bg-surface-2">
          <span className="block h-full origin-left rounded-full transition-transform duration-300 ease-out" style={{ background: color('device').background, transform: `scaleX(${max ? d.w / max : 0})` }} />
        </span>
      </span>
    </>
  )
  const cls = 'flex min-h-11 w-full items-center gap-2 rounded-xl px-1.5 text-left'
  return d.item && d.level ? (
    <button type="button" data-energy-device={d.id} className={`${cls} hover:bg-surface-2`} onClick={() => showInHome(d.level!, d.item)}>
      {inner}
    </button>
  ) : (
    <div data-energy-device={d.id} className={cls}>
      {inner}
    </div>
  )
}

/** Panel of the energy view: sources, where the home's power comes from, and the devices by how much they use */
export function EnergyPanel() {
  const e = useEnergy()
  const color = useEnergyColor()
  const live = useHa((s) => s.source?.kind === 'live')
  const grid = Math.max(0, e.grid ?? 0)
  const battery = Math.max(0, e.battery ?? 0)
  const home = e.home ?? 0
  // Solar power the home uses itself: what is left after charging and sending back
  const solar = Math.max(0, Math.min(e.solar ?? 0, home - grid - battery))
  const shares = ([['solar', solar], ['battery', battery], ['grid', grid]] as [EnergyKind, number][]).filter(([, w]) => w >= FLOW_MIN)
  const total = shares.reduce((a, [, w]) => a + w, 0)
  const running = e.devices.filter((d) => d.w >= FLOW_MIN)
  const rest = e.partial || e.home == null ? 0 : home - e.devices.reduce((a, d) => a + (d.part ? 0 : d.w), 0)
  const empty = e.home == null && e.solar == null && e.battery == null
  const own = total > 0 ? Math.round((1 - grid / total) * 100) : null
  return (
    <div id="energy-panel" className="glass pointer-events-auto flex max-h-full flex-col overflow-hidden rounded-2xl">
      <div className="flex items-start gap-3 border-b border-line px-5 pb-3 pt-4">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-brand">{live ? t('Live') : t('Demo')}</p>
          <h2 className="truncate text-[16px] font-semibold">{t('Energy right now')}</h2>
        </div>
        <button type="button" id="energy-close" onClick={() => useView.getState().setEnergy(false)} className="grid size-8 shrink-0 place-items-center rounded-lg border border-line text-ink-2 hover:bg-surface-2" title={t('Close')}>
          <X size={16} />
        </button>
      </div>
      <div className="panel-body grid gap-4 overflow-y-auto px-5 py-4">
        {empty ? (
          <p className="text-[13px] leading-relaxed text-ink-2">
            {t('No device here measures its power yet. Set up Energy in Home Assistant (Settings > Dashboards > Energy), or bind a power sensor to a device in your plan.')}
          </p>
        ) : (
          <>
            <div className="grid gap-3">
              {e.home != null && <Row kind="home" label={t('The home uses')} hint={e.partial ? t('Only the devices that measure their power') : own != null && e.solar != null ? t('{percent}% from your own solar and battery', { percent: own }) : undefined} value={e.home} />}
              {shares.length > 1 && (
                <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" id="energy-share" role="img" aria-label={t('Where the power comes from')}>
                  {shares.map(([kind, w]) => (
                    <span key={kind} data-share={kind} className="rounded-[2px]" style={{ background: color(kind).background, flexGrow: w, flexBasis: 0 }} />
                  ))}
                </div>
              )}
              {e.solar != null && <Row kind="solar" label={t('Solar')} hint={e.solar >= FLOW_MIN ? t('Producing') : t('Not producing now')} value={e.solar} />}
              {(e.battery != null || e.soc != null) && (
                <Row
                  kind="battery"
                  label={e.soc != null ? t('Battery {percent}%', { percent: formatNumber(e.soc, 0) }) : t('Battery')}
                  hint={e.battery == null ? undefined : e.battery >= FLOW_MIN ? t('Powering the home') : e.battery <= -FLOW_MIN ? t('Charging') : t('Resting')}
                  value={e.battery}
                />
              )}
              {e.grid != null && <Row kind="grid" label={t('Grid')} hint={e.grid >= FLOW_MIN ? t('Taken from the grid') : e.grid <= -FLOW_MIN ? t('Sent back to the grid') : t('Nothing taken from the grid')} value={e.grid} />}
            </div>
            {(running.length > 0 || rest >= FLOW_MIN) && (
              <div className="grid gap-1 border-t border-line pt-3">
                <p className="mb-1 text-[12px] font-semibold text-ink-2">{t('What uses it')}</p>
                {running.map((d) => (
                  <DeviceRow key={d.id} d={d} max={running[0].w} />
                ))}
                {rest >= FLOW_MIN && (
                  <p data-energy-rest className="flex justify-between gap-2 px-1.5 pt-1 text-[12px] text-ink-3">
                    <span>{t('Everything else')}</span>
                    <span className="font-mono tabular-nums">{powerText(rest)}</span>
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
