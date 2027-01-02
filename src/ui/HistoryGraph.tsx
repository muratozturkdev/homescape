import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { deviceClass, friendlyName, isActive, roleLabel, stateLabel } from '@/ha/derive'
import { historyAttribute, historyKind, linePoints, stateSpans, useHistory, type EntityHistory } from '@/ha/history'
import { useHa } from '@/ha/store'
import type { HassEntity } from '@/ha/types'
import { currentLang, formatNumber, t } from '@/i18n'
import { bindingsOf } from '@/model/bindings'
import type { Item } from '@/model/types'

/*
 * The last 24 hours on an item's card (ha/history.ts): numbers as a line, states as a strip with the time spent in each.
 * One entity at a time; an item with more of them (a plug with a power sensor) has a choice above the graph.
 */

const HOUR = 3600_000
/** Measures that start at zero: their line is drawn from it and filled */
const FROM_ZERO = ['power', 'current', 'illuminance', 'apparent_power', 'reactive_power', 'wind_speed', 'precipitation', 'precipitation_intensity', 'data_rate', 'pm25', 'pm10', 'pm1']

const clock = (at: number) => new Date(at).toLocaleTimeString(currentLang(), { hour: 'numeric', minute: '2-digit' })

function duration(ms: number) {
  const m = Math.max(1, Math.round(ms / 60_000))
  const h = Math.floor(m / 60)
  if (!h) return t('{m} min', { m })
  return m % 60 ? t('{h} h {m} min', { h, m: m % 60 }) : t('{h} h', { h })
}

const unitOf = (e: HassEntity) => {
  if (historyAttribute(e)) return '°'
  const u = e.attributes.unit_of_measurement
  return typeof u === 'string' ? (u === '%' ? u : ` ${u}`) : ''
}

/** Round numbers around a range, three or four of them */
function scale(lo: number, hi: number, zero: boolean) {
  if (zero) lo = Math.min(0, lo)
  if (hi - lo < 1e-9) {
    const pad = Math.max(Math.abs(hi) * 0.05, 0.5)
    hi += pad
    if (!zero) lo -= pad
  }
  const rough = (hi - lo) / 2
  const pow = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((k) => k * pow).find((s) => s >= rough) ?? 10 * pow
  const from = Math.floor(lo / step + 1e-9) * step
  const to = Math.ceil(hi / step - 1e-9) * step
  const ticks: number[] = []
  for (let v = from; v <= to + step / 1000; v += step) ticks.push(v)
  return { from, to, ticks, digits: Math.max(0, -Math.floor(Math.log10(step) + 1e-9)) }
}

/** Round hours under the graph (every six hours); none so close to an edge that it would be cut */
function hourTicks(from: number, to: number) {
  const d = new Date(from)
  d.setMinutes(0, 0, 0)
  const out: { at: number; x: number }[] = []
  for (let at = d.getTime(); at <= to; at += HOUR) {
    const x = (at - from) / (to - from)
    if (new Date(at).getHours() % 6 === 0 && x > 0.06 && x < 0.94) out.push({ at, x })
  }
  return out
}

const GUTTER = 40
const HEIGHT = 92

/** Pointer and arrow keys over the graph: the share of its width (0-1) that is read, null when none is */
function useReading() {
  const [x, setX] = useState<number | null>(null)
  const clamp = (v: number) => Math.min(1, Math.max(0, v))
  const read = (ev: PointerEvent<HTMLDivElement>) => {
    const r = ev.currentTarget.getBoundingClientRect()
    setX(clamp((ev.clientX - r.left) / r.width))
  }
  return {
    x,
    handlers: {
      onPointerDown: read,
      onPointerMove: read,
      onPointerLeave: () => setX(null),
      onBlur: () => setX(null),
      onKeyDown: (ev: KeyboardEvent) => {
        const by = ev.key === 'ArrowLeft' ? -1 : ev.key === 'ArrowRight' ? 1 : 0
        if (!by) return
        ev.preventDefault()
        ev.stopPropagation()
        // A quarter of an hour
        setX((v) => clamp((v ?? 1) + by / 96))
      },
    },
  }
}

function Tip({ x, time, text }: { x: number; time: string; text: string }) {
  return (
    <div aria-live="polite" data-history-tip className="pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-[11px] leading-tight text-surface" style={{ left: `${x * 100}%`, transform: `translateX(-${x * 100}%)` }}>
      <span className="font-mono font-semibold tabular-nums">{text}</span>
      <span className="ml-1.5 opacity-70">{time}</span>
    </div>
  )
}

function Hours({ from, to, gutter }: { from: number; to: number; gutter: number }) {
  return (
    <div className="relative h-4" style={{ marginLeft: gutter }}>
      {hourTicks(from, to).map(({ at, x }) => (
        <span key={at} className="absolute top-1 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] tabular-nums text-ink-3" style={{ left: `${x * 100}%` }}>
          {clock(at)}
        </span>
      ))}
    </div>
  )
}

function Line({ e, h }: { e: HassEntity; h: EntityHistory }) {
  const { x, handlers } = useReading()
  const unit = unitOf(e)
  const zero = FROM_ZERO.includes(deviceClass(e))
  const g = useMemo(() => {
    const pts = linePoints(h)
    const values = pts.flatMap((p) => p.v ?? [])
    if (!values.length) return null
    const lo = Math.min(...values)
    const hi = Math.max(...values)
    const s = scale(lo, hi, zero)
    const px = (at: number) => ((at - h.from) / (h.to - h.from)) * 1000
    const py = (v: number) => 100 - ((v - s.from) / (s.to - s.from)) * 100
    // One run for each stretch without a break
    const runs: { t: number; v: number }[][] = [[]]
    for (const p of pts) {
      if (p.v == null) runs.push([])
      else runs[runs.length - 1].push({ t: p.t, v: p.v })
    }
    const drawn = runs.filter((r) => r.length)
    const line = drawn.map((r) => r.map((p, i) => `${i ? 'L' : 'M'}${px(p.t).toFixed(1)} ${py(p.v).toFixed(2)}`).join('')).join('')
    const fill = zero ? drawn.map((r) => `M${px(r[0].t).toFixed(1)} ${py(0)}${r.map((p) => `L${px(p.t).toFixed(1)} ${py(p.v).toFixed(2)}`).join('')}L${px(r[r.length - 1].t).toFixed(1)} ${py(0)}Z`).join('') : ''
    return { pts, lo, hi, s, py, line, fill }
  }, [h, zero])
  if (!g) return <Empty />
  const show = (v: number) => `${formatNumber(v, 1)}${unit}`
  const at = x == null ? null : h.from + x * (h.to - h.from)
  // The value in force at that moment
  let read: number | null = null
  if (at != null) for (const p of h.points) {
    if (p.t > at) break
    read = p.v
  }
  return (
    <div data-history="line">
      <div className="relative" style={{ height: HEIGHT }}>
        {g.s.ticks.map((v) => (
          <div key={v} className="pointer-events-none absolute inset-x-0 flex -translate-y-1/2 items-center" style={{ top: `${g.py(v)}%` }}>
            <span className="shrink-0 pr-1.5 text-right font-mono text-[10px] tabular-nums text-ink-3" style={{ width: GUTTER }}>
              {formatNumber(v, g.s.digits)}
            </span>
            <span className="h-px flex-1 bg-line" />
          </div>
        ))}
        <div
          role="img"
          tabIndex={0}
          aria-label={t('{name}, last 24 hours: between {min} and {max}', { name: friendlyName(e), min: show(g.lo), max: show(g.hi) })}
          className="absolute inset-y-0 right-0 cursor-crosshair touch-pan-y rounded"
          style={{ left: GUTTER }}
          {...handlers}
        >
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
            {g.fill && <path d={g.fill} fill="var(--brand)" opacity={0.12} />}
            <path d={g.line} fill="none" stroke="var(--brand)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {x != null && at != null && (
            <>
              <span className="pointer-events-none absolute inset-y-0 w-px bg-ink-3" style={{ left: `${x * 100}%` }} />
              {read != null && <span className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand ring-2 ring-surface" style={{ left: `${x * 100}%`, top: `${g.py(read)}%` }} />}
              <Tip x={x} time={clock(at)} text={read == null ? t('Unavailable') : show(read)} />
            </>
          )}
        </div>
      </div>
      <Hours from={h.from} to={h.to} gutter={GUTTER} />
    </div>
  )
}

function Strip({ e, h }: { e: HassEntity; h: EntityHistory }) {
  const { x, handlers } = useReading()
  const spans = useMemo(() => stateSpans(h), [h])
  const view = (s: string): HassEntity => ({ ...e, state: s })
  const gone = (s: string) => s === 'unavailable' || s === 'unknown'
  if (!spans.length) return <Empty />
  const totals = new Map<string, number>()
  for (const s of spans) if (!gone(s.s)) totals.set(s.s, (totals.get(s.s) ?? 0) + s.to - s.from)
  // The states it is not resting in, the longest first; when it rested all day, that one
  const used = [...totals].sort((a, b) => b[1] - a[1])
  const busy = used.filter(([s]) => isActive(view(s)))
  const shown = (busy.length ? busy : used).slice(0, 3)
  const at = x == null ? null : h.from + x * (h.to - h.from)
  const read = at == null ? null : (spans.find((s) => at >= s.from && at <= s.to) ?? spans[0])
  const pct = (ms: number) => `${(ms / (h.to - h.from)) * 100}%`
  const text = shown.map(([s, ms]) => `${stateLabel(view(s))}: ${duration(ms)}`).join(', ')
  return (
    <div data-history="strip">
      <div role="img" tabIndex={0} aria-label={t('{name}, last 24 hours: {text}', { name: friendlyName(e), text })} className="relative h-7 cursor-crosshair touch-pan-y rounded-lg" {...handlers}>
        <div className="absolute inset-0 overflow-hidden rounded-lg bg-surface-2">
          {spans.map((s) =>
            gone(s.s) ? null : (
              <span
                key={s.from}
                className={`absolute inset-y-0 ${isActive(view(s.s)) ? 'bg-sun' : 'bg-line'}`}
                // A door that was open for a few seconds still shows
                style={{ left: pct(s.from - h.from), width: isActive(view(s.s)) ? `max(2px, ${pct(s.to - s.from)})` : pct(s.to - s.from), zIndex: isActive(view(s.s)) ? 1 : 0 }}
              />
            ),
          )}
        </div>
        {x != null && at != null && read && (
          <>
            <span className="pointer-events-none absolute inset-y-0 z-10 w-px bg-ink" style={{ left: `${x * 100}%` }} />
            <Tip x={x} time={`${clock(read.from)} - ${clock(read.to)}`} text={stateLabel(view(read.s))} />
          </>
        )}
      </div>
      <Hours from={h.from} to={h.to} gutter={0} />
      <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-ink-2" data-history-totals>
        {shown.map(([s, ms]) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${isActive(view(s)) ? 'bg-sun' : 'bg-line'}`} />
            {stateLabel(view(s))}
            <span className="font-mono tabular-nums">{duration(ms)}</span>
          </span>
        ))}
      </p>
    </div>
  )
}

const Empty = () => <p className="text-[12px] text-ink-3">{t('Nothing was recorded in this time.')}</p>

function Graph({ e }: { e: HassEntity }) {
  const h = useHistory(e)
  const kind = historyKind(e)
  if (h === 'none') return <p className="text-[12px] text-ink-3">{t('Home Assistant keeps no history for this device.')}</p>
  // The space is kept while it loads, so the card does not jump
  if (!h) return <div aria-busy className="rounded-lg bg-surface-2/60" style={{ height: kind === 'line' ? HEIGHT + 16 : 64 }} />
  return (
    <>
      {kind === 'line' ? <Line e={e} h={h} /> : <Strip e={e} h={h} />}
      {h.sample && <p className="text-[11px] text-ink-3">{t('Example data: this home is a demo.')}</p>}
    </>
  )
}

/** Graph of the last day of an item's devices; nothing when none of them has one */
export function ItemHistory({ item }: { item: Item }) {
  const entities = useHa((s) => s.entities)
  const [picked, setPicked] = useState<string | null>(null)
  const list = bindingsOf(item).flatMap((id) => (entities[id] && historyKind(entities[id]) ? [entities[id]] : []))
  if (!list.length) return null
  const e = list.find((x) => x.entity_id === picked) ?? list[0]
  // Two devices of the same kind are told apart by their names
  const label = (x: HassEntity) => (list.some((y) => y !== x && roleLabel(y) === roleLabel(x)) ? friendlyName(x) : roleLabel(x))
  return (
    <section className="grid gap-2" data-history-of={e.entity_id}>
      <h3 className="text-[12px] font-semibold text-ink-2">{t('Last 24 hours')}</h3>
      {list.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {list.map((x) => (
            <button
              key={x.entity_id}
              type="button"
              aria-pressed={x === e}
              data-history-pick={x.entity_id}
              onClick={() => setPicked(x.entity_id)}
              className={`min-h-8 min-w-0 max-w-full truncate rounded-lg px-2.5 text-[12px] font-semibold transition-transform duration-150 active:scale-[0.97] ${x === e ? 'bg-brand text-white' : 'bg-surface-2 text-ink-2 hover:text-ink'}`}
            >
              {label(x)}
            </button>
          ))}
        </div>
      )}
      <Graph key={e.entity_id} e={e} />
    </section>
  )
}
