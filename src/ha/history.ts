import { useEffect, useState } from 'react'
import { deviceClass, domainOf, isUnavailable, num } from './derive'
import { isSimulated, sourceOf, useHa } from './store'
import type { HassEntity, HistoryPoint } from './types'

/*
 * Last 24 hours of an entity, for the graph on its card (ui/HistoryGraph.tsx). Read from Home Assistant's recorder when the
 * card opens; what changes while it is open is added from the live states. The demo source makes up a plausible day.
 */

export const HISTORY_MS = 24 * 3600_000
/** Everything is read again this often: short changes between two state updates are only in the recorder */
const RELOAD_MS = 5 * 60_000

const ON_OFF = [
  'light', 'switch', 'fan', 'humidifier', 'input_boolean', 'binary_sensor', 'media_player', 'cover', 'lock', 'valve', 'vacuum', 'lawn_mower', 'siren', 'person',
  'device_tracker', 'alarm_control_panel',
]

/** The attribute a graph is drawn from; the other numbers are the state itself */
export const historyAttribute = (e: HassEntity) => (['climate', 'water_heater'].includes(domainOf(e.entity_id)) && num(e.attributes.current_temperature) != null ? 'current_temperature' : undefined)

/** How an entity's day is drawn: numbers as a line, states as a strip; null when it has nothing to show */
export function historyKind(e: HassEntity): 'line' | 'strip' | null {
  const d = domainOf(e.entity_id)
  if (historyAttribute(e)) return 'line'
  if (d === 'climate' || d === 'water_heater') return 'strip'
  if (d === 'sensor') return e.attributes.unit_of_measurement != null || e.attributes.state_class != null ? 'line' : null
  return ON_OFF.includes(d) && deviceClass(e) !== 'update' ? 'strip' : null
}

const pointOf = (e: HassEntity, at: number): HistoryPoint => {
  const key = historyAttribute(e)
  return { t: at, s: e.state, v: isUnavailable(e) ? null : num(key ? e.attributes[key] : e.state) }
}

export interface EntityHistory {
  points: HistoryPoint[]
  from: number
  to: number
  /** Made up by the demo source, not measured */
  sample: boolean
}

/** null while it loads; 'none' when Home Assistant keeps no history for it */
export function useHistory(e: HassEntity): EntityHistory | 'none' | null {
  const id = e.entity_id
  const source = useHa((s) => s.source)
  const [data, setData] = useState<{ id: string; points: HistoryPoint[]; to: number } | { id: string; none: true } | null>(null)
  const key = historyAttribute(e)
  useEffect(() => {
    let alive = true
    const load = async () => {
      const to = Date.now()
      try {
        const points = await sourceOf(id)?.history?.(id, new Date(to - HISTORY_MS), key)
        if (!alive) return
        // The recorder writes with a delay: the present state closes the day
        const e = useHa.getState().entities[id]
        setData(points ? { id, points: e ? [...points, pointOf(e, to)] : points, to } : { id, none: true })
      } catch {
        // A read that fails later keeps what is drawn already
        if (alive) setData((d) => (d?.id === id ? d : { id, none: true }))
      }
    }
    void load()
    const timer = setInterval(() => void (document.hidden || load()), RELOAD_MS)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [id, key, source])
  useEffect(
    () =>
      useHa.subscribe((s, prev) => {
        const e = s.entities[id]
        if (!e || e === prev.entities[id]) return
        const p = pointOf(e, Date.now())
        setData((d) => {
          if (!d || !('points' in d) || d.id !== id) return d
          const last = d.points[d.points.length - 1]
          return last && last.s === p.s && last.v === p.v ? d : { ...d, points: [...d.points, p], to: p.t }
        })
      }),
    [id],
  )
  if (data?.id !== id) return null
  if ('none' in data) return 'none'
  return { points: data.points, from: data.to - HISTORY_MS, to: data.to, sample: useHa.getState().source?.kind === 'demo' || isSimulated(id) }
}

/**
 * Points of a line for a graph `columns` wide. A sensor reports only changes, so a value holds until shortly before the
 * next one (a slow slope over hours would be made up). With more points than columns the lowest and the highest of each
 * column are kept: a short peak of a kettle stays visible. null breaks the line (unavailable).
 */
export function linePoints(h: Pick<EntityHistory, 'points' | 'from' | 'to'>, columns = 240): { t: number; v: number | null }[] {
  const HOLD_MS = 5 * 60_000
  const out: { t: number; v: number | null }[] = []
  const step = (h.to - h.from) / columns
  let bucket: { t: number; v: number }[] = []
  let col = -1
  const flush = () => {
    if (!bucket.length) return
    let lo = bucket[0]
    let hi = bucket[0]
    for (const p of bucket) {
      if (p.v < lo.v) lo = p
      if (p.v > hi.v) hi = p
    }
    const keep = new Set([bucket[0], lo, hi, bucket[bucket.length - 1]])
    out.push(...bucket.filter((p) => keep.has(p)))
    bucket = []
  }
  let last: { t: number; v: number } | null = null
  for (const p of h.points) {
    const t = Math.min(h.to, Math.max(h.from, p.t))
    if (p.v == null) {
      flush()
      if (last) out.push({ t, v: last.v }, { t, v: null })
      last = null
      continue
    }
    const c = Math.floor((t - h.from) / step)
    if (c !== col) flush()
    col = c
    if (last && t - last.t > HOLD_MS) bucket.push({ t: t - HOLD_MS, v: last.v })
    last = { t, v: p.v }
    bucket.push(last)
  }
  flush()
  if (last && last.t < h.to) out.push({ t: h.to, v: last.v })
  return out
}

/** Stretches of the same state, in order */
export function stateSpans(h: Pick<EntityHistory, 'points' | 'from' | 'to'>): { s: string; from: number; to: number }[] {
  const out: { s: string; from: number; to: number }[] = []
  for (const p of h.points) {
    const t = Math.min(h.to, Math.max(h.from, p.t))
    const last = out[out.length - 1]
    if (last?.s === p.s) continue
    if (last) last.to = t
    out.push({ s: p.s, from: t, to: h.to })
  }
  return out.filter((x) => x.to > x.from)
}
