import { useEffect, useMemo } from 'react'
import { create } from 'zustand'
import { demoEnergyPrefs } from '@/demo/energy'
import { formatNumber } from '@/i18n'
import { bindingsOf } from '@/model/bindings'
import { useLayout } from '@/model/layoutStore'
import type { Item, ItemKind, Layout, Level } from '@/model/types'
import { hasDemoExtras } from './demoSource'
import { deviceClass, isUnavailable, num } from './derive'
import { useHa } from './store'
import type { Entities, HassEntity } from './types'

/*
 * Where the home's power comes from and where it goes right now, for the energy view (scene/EnergyFlow.tsx, ui/EnergyPanel.tsx).
 * The sources come from Home Assistant's own Energy settings. What is missing there is read from the plan: a power sensor bound
 * to a solar panel, an inverter, a battery or an energy meter; every other item with a power sensor is a device that uses power.
 */

/** A signed power: the sum of some sensors minus the sum of others */
interface Meter {
  plus: string[]
  minus: string[]
}
export interface EnergyPrefs {
  solar: Meter[]
  /** Positive: taken from the grid, negative: sent back */
  grid: Meter[]
  /** Positive: the battery gives, negative: it charges */
  battery: Meter[]
  /** State of charge (%) */
  soc: string[]
  /** What the whole home uses */
  home: Meter[]
  devices: { id: string; name?: string; /** Already counted in this device */ inside?: string }[]
}

type Raw = Record<string, unknown>
const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const rows = (v: unknown) => (Array.isArray(v) ? v.filter(isRaw) : [])
// An external statistic ("domain:name") is no entity: it has no present state
const ids = (...v: unknown[]) => v.filter((x): x is string => typeof x === 'string' && /^[a-z_]+\.\w+$/.test(x))

/** The power sensors of a source: as the user picked them (power_config), else the single sensor */
function meterOf(src: Raw): Meter | null {
  const c = isRaw(src.power_config) ? src.power_config : {}
  const plus = ids(c.stat_rate, c.stat_rate_from, c.stat_rate_to_home, c.stat_rate_to_grid)
  const minus = ids(c.stat_rate_inverted, c.stat_rate_to, c.stat_rate_from_grid, c.stat_rate_from_solar)
  if (!plus.length && !minus.length) plus.push(...ids(src.stat_rate))
  return plus.length || minus.length ? { plus, minus } : null
}

/** Reads Home Assistant's Energy settings (energy/get_prefs); null when nothing in them measures power */
export function readEnergyPrefs(raw: unknown): EnergyPrefs | null {
  if (!isRaw(raw)) return null
  const out: EnergyPrefs = { solar: [], grid: [], battery: [], soc: [], home: [], devices: [] }
  for (const src of rows(raw.energy_sources)) {
    const type = String(src.type)
    if (type !== 'solar' && type !== 'grid' && type !== 'battery' && type !== 'home') continue
    // Older versions keep the grid's power sensors in a list
    const meters = [meterOf(src), ...(type === 'grid' ? rows(src.power).map(meterOf) : [])].filter((m) => m !== null)
    out[type].push(...meters)
    if (type === 'battery') out.soc.push(...ids(src.stat_soc))
  }
  const devices = rows(raw.device_consumption)
  const rateOf = (stat: unknown) => ids(devices.find((d) => d.stat_consumption === stat)?.stat_rate)[0]
  for (const d of devices) {
    const [id] = ids(d.stat_rate)
    if (id) out.devices.push({ id, name: typeof d.name === 'string' && d.name ? d.name : undefined, inside: d.included_in_stat ? rateOf(d.included_in_stat) : undefined })
  }
  return [out.solar, out.grid, out.battery, out.soc, out.home, out.devices].some((l) => l.length) ? out : null
}

const UNITS: Record<string, number> = { W: 1, kW: 1000, MW: 1e6, mW: 0.001 }
/** Power of a sensor in watts; null when it is no power sensor or has no value */
export function wattsOf(e?: HassEntity): number | null {
  const unit = UNITS[String(e?.attributes.unit_of_measurement ?? '')]
  const v = e && unit && !isUnavailable(e) ? num(e.state) : null
  return v == null ? null : v * unit
}
const isPower = (e?: HassEntity) => Boolean(e?.entity_id.startsWith('sensor.') && deviceClass(e) === 'power' && UNITS[String(e.attributes.unit_of_measurement ?? '')])

export interface EnergyDevice {
  id: string
  /** Name given in the Energy settings */
  name?: string
  w: number
  /** Already counted in another device */
  part: boolean
  item?: Item
  level?: Level
}
export interface EnergyNow {
  solar: number | null
  grid: number | null
  battery: number | null
  soc: number | null
  /** What the home uses; without a meter the sum of the devices that measure their power */
  home: number | null
  /** Only some devices are measured, so `home` is not the whole home */
  partial: boolean
  /** Devices that measure their power, the largest first */
  devices: EnergyDevice[]
}

const SUPPLY: ItemKind[] = ['solarPanel', 'solarInverter', 'homeBattery', 'powerMeter']
/** A meter on the wall reads the whole home or the grid connection: the name tells which */
const readsHome = (e: HassEntity) => /home|house|load|consumption|total/i.test(`${e.entity_id} ${e.attributes.friendly_name ?? ''}`) && !/grid|mains|import|export/i.test(e.entity_id)

const sum = (list: Meter[], entities: Entities): number | null => {
  let out: number | null = null
  for (const m of list)
    for (const [side, sign] of [[m.plus, 1], [m.minus, -1]] as const)
      for (const id of side) {
        const w = wattsOf(entities[id])
        if (w != null) out = (out ?? 0) + w * sign
      }
  return out
}

export function energyNow(entities: Entities, prefs: EnergyPrefs | null, layout: Layout | null): EnergyNow {
  const placed = (layout?.levels ?? []).flatMap((level) => level.items.map((item) => ({ level, item, bound: bindingsOf(item) })))
  const supply = (...kinds: ItemKind[]) => [...new Set(placed.filter((p) => kinds.includes(p.item.kind)).flatMap((p) => p.bound))]
  const one = (id: string): Meter => ({ plus: [id], minus: [] })
  const power = (...kinds: ItemKind[]) => supply(...kinds).filter((id) => isPower(entities[id]))

  const wall = power('powerMeter')
  // The panels and their inverter measure the same power: the inverter only counts when the panels have no sensor
  const panels = power('solarPanel')
  const solar = sum(prefs?.solar.length ? prefs.solar : (panels.length ? panels : power('solarInverter')).map(one), entities)
  const battery = sum(prefs?.battery.length ? prefs.battery : power('homeBattery').map(one), entities)
  const meters = prefs?.home.length ? prefs.home : wall.filter((id) => readsHome(entities[id])).map(one)
  let grid = sum(prefs?.grid.length ? prefs.grid : wall.filter((id) => !readsHome(entities[id])).map(one), entities)
  let home = sum(meters, entities)

  const levels = (prefs?.soc.length ? prefs.soc : supply('homeBattery').filter((id) => entities[id]?.attributes.unit_of_measurement === '%')).map((id) => num(entities[id]?.state)).filter((n) => n != null)
  const soc = levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length : null

  const used = new Set([...(prefs ? [...prefs.solar, ...prefs.grid, ...prefs.battery, ...prefs.home].flatMap((m) => [...m.plus, ...m.minus]) : []), ...power(...SUPPLY)])
  const devices: EnergyDevice[] = []
  const seen = new Set(used)
  const add = (id: string, name?: string, inside?: string) => {
    const w = wattsOf(entities[id])
    if (w == null || seen.has(id)) return
    seen.add(id)
    const at = placed.find((p) => p.bound.includes(id))
    devices.push({ id, name, w: Math.max(0, w), part: Boolean(inside), item: at?.item, level: at?.level })
  }
  for (const d of prefs?.devices ?? []) add(d.id, d.name, d.inside)
  for (const p of placed) if (!SUPPLY.includes(p.item.kind)) for (const id of p.bound) if (isPower(entities[id])) add(id)
  devices.sort((a, b) => b.w - a.w)

  // One of the two is missing: the other follows from it. A battery that only reports its charge leaves the sum open.
  const open = soc != null && battery == null
  if (home == null && grid != null && !open) home = Math.max(0, grid + (solar ?? 0) + (battery ?? 0))
  else if (grid == null && home != null && !open) grid = home - (solar ?? 0) - (battery ?? 0)
  const partial = home == null && devices.length > 0
  if (partial) home = devices.reduce((a, d) => a + (d.part ? 0 : d.w), 0)
  return { solar: solar == null ? null : Math.max(0, solar), grid, battery, soc, home, partial, devices }
}

const usePrefs = create<{ prefs: EnergyPrefs | null }>()(() => ({ prefs: null }))

/** What the Energy settings say, for the test hook */
export const energyPrefs = () => usePrefs.getState().prefs

/** Reads the Energy settings while something shows them (asked once per source) */
let asked: unknown = null
function loadPrefs() {
  const { source } = useHa.getState()
  // The sample home has its own, also while a real home is connected
  const key = hasDemoExtras() ? 'sample' : source
  if (key === asked) return
  asked = key
  usePrefs.setState({ prefs: key === 'sample' ? readEnergyPrefs(demoEnergyPrefs) : null })
  if (key === 'sample') return
  source?.energyPrefs?.().then(
    (raw) => asked === key && usePrefs.setState({ prefs: readEnergyPrefs(raw) }),
    // No Energy settings yet: the plan's own sensors are enough
    () => {},
  )
}

const NOTHING: EnergyNow = { solar: null, grid: null, battery: null, soc: null, home: null, partial: false, devices: [] }

/** The present flows; `on`: false while nothing shows them */
export function useEnergy(on = true): EnergyNow {
  const entities = useHa((s) => s.entities)
  const source = useHa((s) => s.source)
  const layout = useLayout((s) => s.layout)
  const prefs = usePrefs((s) => s.prefs)
  // The sample home's entities come and go with that home
  useEffect(() => {
    if (on) loadPrefs()
  }, [on, source, entities])
  return useMemo(() => (on ? energyNow(entities, prefs, layout) : NOTHING), [on, entities, prefs, layout])
}

/** "412 W", "3.95 kW" */
export const powerText = (w: number | null) => (w == null ? '-' : Math.abs(w) >= 1000 ? `${formatNumber(Math.abs(w) / 1000, 2)} kW` : `${formatNumber(Math.abs(w), 0)} W`)
/** Below this nothing flows: standby noise of a meter */
export const FLOW_MIN = 5
