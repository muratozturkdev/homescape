import { deviceClass, domainOf, num } from '@/ha/derive'
import type { HassEntity, HistoryPoint } from '@/ha/types'

/* A made up but plausible last day for an entity of the demo source, ending at its present state. The same every time. */

const STEP = 5 * 60_000

function seeded(text: string) {
  let h = 2166136261
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

/** Share of the day's heat at an hour: coolest at 5, warmest at 17 */
const warmth = (t: number) => {
  const d = new Date(t)
  return Math.sin(((d.getHours() + d.getMinutes() / 60 - 11) / 24) * Math.PI * 2)
}
const daylight = (t: number) => Math.max(0, Math.sin(((new Date(t).getHours() + new Date(t).getMinutes() / 60 - 6) / 12) * Math.PI))

function numbers(e: HassEntity, now: number, from: number, to: number): HistoryPoint[] {
  const rnd = seeded(e.entity_id)
  const dc = deviceClass(e)
  const outdoor = /outdoor|outside|garden|porch|patio/.test(e.entity_id)
  const solar = /solar|pv/.test(e.entity_id)
  const decimals = (String(now).split('.')[1] ?? '').length
  const grows = dc === 'energy' || e.attributes.state_class === 'total_increasing'
  let noise = 0
  let busy = 0
  const raw: number[] = []
  const times: number[] = []
  for (let t = from; t < to; t += STEP) {
    noise = noise * 0.9 + (rnd() - 0.5) * 0.3
    if (busy > 0) busy--
    else if (rnd() < 0.02) busy = 4 + Math.floor(rnd() * 16)
    times.push(t)
    if (grows) raw.push((raw[raw.length - 1] ?? 0) + rnd() * 0.02 * Math.max(1, now * 0.05))
    else if (dc === 'temperature') raw.push(warmth(t) * (outdoor ? 4.5 : 1.1) + noise)
    else if (dc === 'humidity') raw.push(-warmth(t) * (outdoor ? 12 : 3.5) + noise * 4)
    else if (dc === 'battery') raw.push((to - t) / (to - from))
    else if (dc === 'illuminance' || solar) raw.push(daylight(t))
    else if (dc === 'power' || dc === 'current') raw.push(busy > 0 ? 1 : 0.06 + Math.abs(noise) * 0.1)
    else raw.push(noise)
  }
  const last = raw[raw.length - 1]
  const peak = Math.max(now, dc === 'current' ? 2 : 120)
  const value = (v: number) => {
    if (dc === 'illuminance' || solar) return v * Math.max(now, 400)
    if (dc === 'power' || dc === 'current') return v * peak
    const moved = now + (v - last) * (dc === 'temperature' || dc === 'humidity' || dc === 'battery' || grows ? 1 : Math.abs(now) * 0.08)
    return dc === 'humidity' || dc === 'battery' ? Math.min(100, Math.max(0, moved)) : moved
  }
  return raw.map((v, i) => {
    const n = Number(value(v).toFixed(decimals))
    return { t: times[i], s: String(n), v: n }
  })
}

/** [at rest, in use] of a domain, and about how often it is in use on a day */
const STATES: Record<string, [string, string, number]> = {
  light: ['off', 'on', 3],
  media_player: ['off', 'playing', 3],
  cover: ['closed', 'open', 2],
  lock: ['locked', 'unlocked', 5],
  valve: ['closed', 'open', 1],
  vacuum: ['docked', 'cleaning', 1],
  lawn_mower: ['docked', 'mowing', 1],
  climate: ['off', 'heat', 3],
  water_heater: ['off', 'eco', 2],
  person: ['home', 'not_home', 2],
  device_tracker: ['home', 'not_home', 2],
  alarm_control_panel: ['disarmed', 'armed_away', 1],
}
/** Short ones: a door is open for a minute, motion is seen for a few */
const MINUTES: Record<string, number> = { motion: 6, occupancy: 25, presence: 40, door: 3, opening: 3, garage_door: 6, window: 50, lock: 4 }
const NEVER = ['smoke', 'gas', 'carbon_monoxide', 'moisture', 'problem', 'safety', 'tamper']

function states(e: HassEntity, from: number, to: number): HistoryPoint[] {
  const rnd = seeded(e.entity_id)
  const d = domainOf(e.entity_id)
  const dc = deviceClass(e)
  const [rest, use, times] = STATES[d] ?? ['off', 'on', ['motion', 'occupancy', 'presence'].includes(dc) ? 16 : ['door', 'opening'].includes(dc) ? 9 : 3]
  const since = e.last_changed ? Math.max(from, Date.parse(e.last_changed)) : to - 30 * 60_000
  const out: HistoryPoint[] = [{ t: from, s: rest, v: null }]
  if (!NEVER.includes(dc)) {
    const starts = Array.from({ length: times }, () => from + rnd() * (since - from)).sort((a, b) => a - b)
    for (const t of starts) {
      const end = t + (MINUTES[dc] ?? MINUTES[d] ?? 90) * (0.5 + rnd()) * 60_000
      if (t <= out[out.length - 1].t || end >= since) continue
      out.push({ t, s: use, v: null }, { t: end, s: rest, v: null })
    }
  }
  if (since > from) out.push({ t: since, s: e.state, v: null })
  else out[0] = { t: from, s: e.state, v: null }
  return out
}

export function demoHistory(e: HassEntity, from: Date, attribute?: string): HistoryPoint[] {
  const to = Date.now()
  const now = num(attribute ? e.attributes[attribute] : domainOf(e.entity_id) === 'sensor' ? e.state : null)
  if (now == null) return states(e, from.getTime(), to)
  const own = attribute ? { ...e, entity_id: `${e.entity_id}.${attribute}`, attributes: { device_class: 'temperature' } } : e
  return numbers(own, now, from.getTime(), to)
}
