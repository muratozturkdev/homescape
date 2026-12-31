import { onPrefWrite, pendingPrefs, readOwnPref, setPrefDefaults, SHARED_PREFS, sharedOnly, type PrefValues } from '@/model/prefs'
import { useHa } from './store'
import type { HaSource } from './types'

/*
 * Keeps the user's settings (model/prefs.ts) in Home Assistant's per-user storage next to the plan (ha/planSync.ts), as the
 * defaults of browsers without a choice of their own. Nothing is written on the demo connection, nor unless what is there
 * was read first; a value this version cannot read is left alone.
 *
 * Written: a setting changed in this browser, and one Home Assistant does not have yet. Everything else in the stored value
 * stays as it is, settings of a newer version included.
 */

const KEY = 'homescape-settings'
const WRITE_MS = 800
const RETRY_MS = 30_000
/** Settings that hold one value per home: choices for different homes are put together */
const PER_HOME = new Set(['homescape-roof-style'])

const parse = (s: string | undefined): Record<string, unknown> => {
  try {
    const v = JSON.parse(s ?? '{}') as unknown
    return typeof v === 'object' && v && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function merge(key: string, stored: string | undefined, own: string, changed: boolean) {
  if (stored === undefined) return own
  if (PER_HOME.has(key)) return JSON.stringify(changed ? { ...parse(stored), ...parse(own) } : { ...parse(own), ...parse(stored) })
  return changed ? own : stored
}

let src: HaSource | null = null
let timer: ReturnType<typeof setTimeout> | undefined
/** One round at a time: each one reads before it writes */
let queue: Promise<void> = Promise.resolve()

async function round(at: HaSource) {
  const data = at.userData
  if (!data || at !== src) return
  const raw = await data.get(KEY)
  if (at !== src) return
  const old = (raw ?? { v: 1, values: {} }) as { v?: unknown; values?: unknown }
  if (typeof old !== 'object' || old.v !== 1 || typeof old.values !== 'object' || !old.values) return
  const stored = sharedOnly(old.values)
  const pending = pendingPrefs()
  const values: PrefValues = { ...stored }
  const written: PrefValues = {}
  for (const key of SHARED_PREFS) {
    const own = readOwnPref(key)
    if (own === null) continue
    values[key] = merge(key, stored[key], own, pending.includes(key))
    written[key] = own
  }
  if (SHARED_PREFS.some((k) => values[k] !== stored[k])) await data.set(KEY, { ...old, values: { ...old.values, ...values } })
  if (at === src) setPrefDefaults(values, written)
}

function sync(delay = 0) {
  clearTimeout(timer)
  const at = src
  if (!at) return
  timer = setTimeout(() => {
    queue = queue.then(() => round(at)).catch(() => {
      // Connection lost: the choices stay in this browser and are written later
      if (at === src) sync(RETRY_MS)
    })
  }, delay)
}

function start(source: HaSource | null) {
  clearTimeout(timer)
  src = source?.kind === 'live' && source.userData ? source : null
  sync()
}

export function startSettingsSync() {
  const offHa = useHa.subscribe((s, p) => {
    if (s.source !== p.source) start(s.source)
  })
  const offWrite = onPrefWrite(() => sync(WRITE_MS))
  start(useHa.getState().source)
  return () => {
    offHa()
    offWrite()
    start(null)
  }
}
