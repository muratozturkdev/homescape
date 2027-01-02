import { deviceClass, domainOf, isActive, isUnavailable, lightColor, lightLevel, num } from '@/ha/derive'
import type { HassEntity } from '@/ha/types'

/*
 * State of household items, pure so the checks can call it (the models are in scene/kit/household.tsx): wall clock hands,
 * the voice assistant's LED ring, the garage parking sensor's bar, a phone on its charger; a range hood, a standing desk, a
 * heat pump, underfloor heating, a breaker panel and a water or gas meter (scene/kit/rooms.tsx).
 */

/** Hand angles of a clock at a time: radians clockwise from 12 o'clock, seen from the front. */
export function clockHands(d: Date) {
  const m = d.getMinutes() + d.getSeconds() / 60
  const h = (d.getHours() % 12) + m / 60
  return { hour: (h / 12) * Math.PI * 2, minute: (m / 60) * Math.PI * 2 }
}

/** Time as HH:MM (24 h) for the small displays */
export const clockText = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

/**
 * LED ring of a voice assistant from its assist_satellite state: dark when idle, steady while listening, spinning while
 * processing, pulsing while responding. A media player that plays pulses too.
 */
export type AssistRing = 'off' | 'listen' | 'spin' | 'pulse'
export function assistRing(domain: string, state: string): AssistRing {
  if (domain === 'assist_satellite') return state === 'listening' ? 'listen' : state === 'processing' ? 'spin' : state === 'responding' ? 'pulse' : 'off'
  if (domain === 'media_player') return state === 'playing' ? 'pulse' : 'off'
  return 'off'
}

/** Distance in meters from a sensor with a length unit (cm, mm, m, in, ft); null when it is not a number. */
export function distanceM(e?: Pick<HassEntity, 'state' | 'attributes'>) {
  const n = num(e?.state)
  if (n == null) return null
  const unit = String(e?.attributes.unit_of_measurement ?? 'cm')
  const k = unit === 'mm' ? 0.001 : unit === 'm' ? 1 : unit === 'in' ? 0.0254 : unit === 'ft' ? 0.3048 : 0.01
  return n * k
}

/**
 * Garage parking sensor bar: how many of its five segments light and their color, from the distance to the car (m).
 * Dark while the bay is empty; green far away, amber when close, red when it is time to stop.
 */
export function parkingBar(distance: number | null, occupied: boolean): { lit: number; color: string } {
  if (!occupied || distance == null) return { lit: 0, color: '#3a3d47' }
  const lit = Math.max(1, Math.min(5, Math.round((2.2 - distance) / 0.4) + 1))
  return { lit, color: distance > 1.2 ? '#2fbf71' : distance > 0.5 ? '#f0a63a' : '#e2564b' }
}

/**
 * Phone on its charger, from its companion app entities: away when a device tracker is not home (drawn see-through, like
 * a car that left), charging from a battery charging sensor or a battery state, the battery level in percent.
 */
export function phoneState(entities: Pick<HassEntity, 'entity_id' | 'state' | 'attributes'>[]) {
  const tracker = entities.find((e) => domainOf(e.entity_id) === 'device_tracker')
  const away = Boolean(tracker && tracker.state !== 'home')
  const charging = entities.some(
    (e) =>
      (domainOf(e.entity_id) === 'binary_sensor' && deviceClass(e as HassEntity) === 'battery_charging' && isActive(e as HassEntity)) ||
      (domainOf(e.entity_id) === 'sensor' && /^(charging|full)$/i.test(e.state)),
  )
  const level = entities.find((e) => domainOf(e.entity_id) === 'sensor' && deviceClass(e as HassEntity) === 'battery')
  const battery = level ? num(level.state) : null
  return { away, charging, battery: battery == null ? null : Math.round(battery) }
}

type Bound = Pick<HassEntity, 'entity_id' | 'state' | 'attributes'>
const inDomain = (e: Bound, ...domains: string[]) => domains.includes(domainOf(e.entity_id))

/** Range hood: its lamp is the bound light; it extracts while the bound fan or switch runs (speed 0-1, 0.6 without one). */
export function hoodState(entities: Bound[]) {
  const lamp = entities.find((e) => inDomain(e, 'light')) as HassEntity | undefined
  const motor = entities.find((e) => inDomain(e, 'fan')) ?? entities.find((e) => inDomain(e, 'switch'))
  const lit = Boolean(lamp && isActive(lamp))
  const pct = num(motor?.attributes.percentage)
  return {
    lamp: lit ? { color: lightColor(lamp), level: Math.max(0.35, lightLevel(lamp)) } : null,
    speed: motor && isActive(motor as HassEntity) ? (pct == null ? 0.6 : Math.max(0.15, pct / 100)) : 0,
  }
}

/**
 * Standing desk: how low and high its top goes, where it stands without a height (m) and how fast it moves there; what stands
 * on it rides along at the same pace (scene/ItemNode.tsx)
 */
export const DESK_H = { min: 0.62, def: 0.75, max: 1.28, up: 1.1, speed: 2.2 }
/** Units of a height; a number without one (an input_number) is in cm */
const LENGTH = ['mm', 'cm', 'm', 'in', 'ft']

/**
 * Height of a standing desk's top (m) from its entities: a number or a distance sensor tells the height itself, a cover its
 * position between the lowest and the highest, a switch or an open and closed cover only sitting or standing.
 */
export function deskHeight(entities: Bound[]) {
  const clamp = (h: number) => Math.min(DESK_H.max, Math.max(DESK_H.min, h))
  for (const e of entities) {
    if (!inDomain(e, 'number', 'input_number', 'sensor')) continue
    const unit = e.attributes.unit_of_measurement
    if (unit == null || unit === '' ? inDomain(e, 'sensor') : !LENGTH.includes(String(unit))) continue
    const h = distanceM(e)
    // A desk's own height, not its distance to a wall or its travel
    if (h != null && h > 0.4 && h < 1.6) return clamp(h)
  }
  const cover = entities.find((e) => inDomain(e, 'cover'))
  if (cover && !isUnavailable(cover as HassEntity)) {
    const at = num(cover.attributes.current_position)
    if (at != null) return clamp(DESK_H.min + (at / 100) * (DESK_H.max - DESK_H.min))
    return isActive(cover as HassEntity) ? DESK_H.up : DESK_H.def
  }
  const sw = entities.find((e) => inDomain(e, 'switch', 'input_boolean', 'binary_sensor'))
  return sw && isActive(sw as HassEntity) ? DESK_H.up : DESK_H.def
}

/** The light of an item with several entities: the first light that is on, else a plug that is on (a warm lamp); null when dark */
export function lampOf(entities: Bound[]): { color: string; level: number } | null {
  const lamp = entities.find((e) => inDomain(e, 'light') && isActive(e as HassEntity)) as HassEntity | undefined
  if (lamp) return { color: lightColor(lamp), level: Math.max(0.35, lightLevel(lamp)) }
  return entities.some((e) => inDomain(e, 'switch', 'input_boolean') && isActive(e as HassEntity)) ? { color: '#ffd9a0', level: 1 } : null
}

export type HeatMode = 'off' | 'idle' | 'heat' | 'cool'
/**
 * What a heat pump or a heating circuit does: from hvac_action when the climate entity tells it, else from its mode; a water
 * heater and a switch heat while they are on, a power sensor means work above 50 W.
 */
export function heatMode(entities: Bound[]): HeatMode {
  const climate = entities.find((e) => inDomain(e, 'climate'))
  if (climate) {
    const action = climate.attributes.hvac_action
    if (typeof action === 'string') return action === 'cooling' ? 'cool' : ['heating', 'preheating', 'defrosting'].includes(action) ? 'heat' : climate.state === 'off' || action === 'off' ? 'off' : 'idle'
    return climate.state === 'cool' ? 'cool' : ['heat', 'heat_cool', 'auto'].includes(climate.state) ? 'heat' : 'off'
  }
  const on = entities.find((e) => inDomain(e, 'water_heater', 'switch', 'input_boolean', 'binary_sensor'))
  if (on) return isActive(on as HassEntity) ? 'heat' : 'off'
  const power = entities.find((e) => inDomain(e, 'sensor') && deviceClass(e as HassEntity) === 'power')
  const w = num(power?.state)
  return w == null ? 'off' : w * (power?.attributes.unit_of_measurement === 'kW' ? 1000 : 1) > 50 ? 'heat' : 'idle'
}

/** Breakers in a breaker panel (two rows) */
export const BREAKERS = 16
/** Each breaker: up or down as its switch or sensor says, in the order they are bound; the ones with nothing bound are up */
export function breakers(entities: Bound[]): { on: boolean; bound: boolean }[] {
  const own = entities.filter((e) => inDomain(e, 'switch', 'input_boolean', 'binary_sensor', 'light'))
  return Array.from({ length: BREAKERS }, (_, i) => {
    const e = own[i] as HassEntity | undefined
    return e && !isUnavailable(e) ? { on: isActive(e), bound: true } : { on: true, bound: false }
  })
}

/** A water or gas meter: its reading (the total, else the first number) and whether something flows through it now */
export function meterState(entities: Bound[]) {
  const sensors = entities.filter((e) => inDomain(e, 'sensor') && num(e.state) != null)
  const rate = (e: Bound) => /\/(min|h|s)\b|gpm/i.test(String(e.attributes.unit_of_measurement ?? '')) || deviceClass(e as HassEntity) === 'volume_flow_rate'
  const total = sensors.find((e) => !rate(e))
  const flow = sensors.find(rate)
  const shown = total ?? flow
  return { value: shown ? num(shown.state) : null, unit: String(shown?.attributes.unit_of_measurement ?? ''), flowing: (num(flow?.state) ?? 0) > 0 }
}

/** Soil moisture of a garden bed from its sensor (percent), or null without one */
export function soilMoisture(entities: Bound[]) {
  const e = entities.find((x) => inDomain(x, 'sensor') && ['moisture', 'humidity'].includes(deviceClass(x as HassEntity)))
  return e ? num(e.state) : null
}
