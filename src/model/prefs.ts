/*
 * The user's settings that are not part of the plan (roof, people, room names, sound...). What is chosen in a browser stays
 * in it (local storage) and always wins there. On a live connection the latest choices are also kept in Home Assistant
 * (ha/settingsSync.ts) as the defaults of browsers without a choice of their own: a new computer, a cleared cache
 * (GitHub issue #33). A device with its own choice is never changed from outside, so a tablet that was muted stays muted.
 *
 * The defaults are cached here, so the next start has them before the connection is up.
 */

const CACHE_KEY = 'homescape-settings'

/** Settings kept in Home Assistant. The others belong to the device: lite mode, panel size, language, connection. */
export const SHARED_PREFS = [
  'homescape-roof-v2',
  'homescape-roof-style',
  'homescape-inner-walls',
  'homescape-lower-floors',
  'homescape-labels',
  'homescape-people',
  'homescape-residents',
  'homescape-street',
  'homescape-left-drag-v2',
  'homescape-sound',
  'homescape-units',
  'homescape-weather-entity',
]
const shared = new Set(SHARED_PREFS)

export type PrefValues = Record<string, string>
interface Cache {
  /** Defaults last read from Home Assistant */
  values: PrefValues
  /** Changed here and not in Home Assistant yet */
  pending: string[]
}

/** Only the known settings with a text value */
export const sharedOnly = (v: unknown): PrefValues =>
  Object.fromEntries(Object.entries(typeof v === 'object' && v ? v : {}).filter((x): x is [string, string] => shared.has(x[0]) && typeof x[1] === 'string'))

function readCache(): Cache {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as Partial<Cache> | null
    if (c) return { values: sharedOnly(c.values), pending: Array.isArray(c.pending) ? c.pending.filter((k) => shared.has(k)) : [] }
  } catch {
    /* storage unavailable or corrupt */
  }
  return { values: {}, pending: [] }
}
let cache = readCache()
function saveCache(patch: Partial<Cache>) {
  cache = { ...cache, ...patch }
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
  } catch {
    /* storage unavailable: valid for this session */
  }
}

/** Choices that could not be stored: valid for this session */
const session = new Map<string, string>()

/** What was chosen in this browser (null: nothing) */
export function readOwnPref(key: string): string | null {
  try {
    return session.get(key) ?? localStorage.getItem(key)
  } catch {
    return session.get(key) ?? null
  }
}
/** The default from Home Assistant (null: none) */
export const prefDefault = (key: string): string | null => cache.values[key] ?? null
/** The choice made in this browser, else the default */
export const readPref = (key: string): string | null => readOwnPref(key) ?? prefDefault(key)

const writeListeners = new Set<() => void>()
/** Runs when a setting that Home Assistant keeps is changed here */
export function onPrefWrite(fn: () => void) {
  writeListeners.add(fn)
  return () => void writeListeners.delete(fn)
}
export function writePref(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
    session.delete(key)
  } catch {
    session.set(key, value)
  }
  if (!shared.has(key)) return
  if (!cache.pending.includes(key)) saveCache({ pending: [...cache.pending, key] })
  for (const fn of writeListeners) fn()
}

const defaultListeners = new Set<() => void>()
/** Runs when other defaults arrived: read the settings again with readPref */
export const onPrefDefaults = (fn: () => void) => void defaultListeners.add(fn)

export const pendingPrefs = () => cache.pending
/** Takes over what Home Assistant holds now; `written`: the changes made here that it has */
export function setPrefDefaults(values: PrefValues, written: PrefValues = {}) {
  const changed = SHARED_PREFS.some((k) => values[k] !== cache.values[k])
  // A setting changed again while it was being written is still pending
  saveCache({ values, pending: cache.pending.filter((k) => (written[k] ?? null) !== readOwnPref(k)) })
  if (changed) for (const fn of defaultListeners) fn()
}
