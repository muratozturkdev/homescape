import { create } from 'zustand'
import { useLayout } from '@/model/layoutStore'
import { readPref, writePref } from '@/model/prefs'

/*
 * Wall tablet mode: on a tablet that hangs on the wall the home goes back to its home view when nobody touches it, and the
 * screen dims at night (ui/TabletMode.tsx). A choice of this device only, so it is not one of the shared settings.
 */

const KEY = 'homescape-tablet'
export const TABLET_MINUTES = [1, 2, 5, 10, 30]

interface Prefs {
  on: boolean
  /** Goes back after this long without a touch */
  minutes: number
  /** What it goes back to */
  home: 'view' | 'dashboard'
  dim: boolean
  /** The floor that was open when it was switched on */
  level: string | null
}
interface TabletState extends Prefs {
  /** Nobody has touched it for that long */
  idle: boolean
  set: (patch: Partial<Prefs>) => void
}

function read(): Prefs {
  const d: Prefs = { on: false, minutes: 2, home: 'view', dim: true, level: null }
  try {
    const v = JSON.parse(readPref(KEY) ?? 'null') as Partial<Prefs> | null
    if (!v || typeof v !== 'object') return d
    return {
      on: v.on === true,
      minutes: typeof v.minutes === 'number' && v.minutes > 0 ? v.minutes : d.minutes,
      home: v.home === 'dashboard' ? 'dashboard' : 'view',
      dim: v.dim !== false,
      level: typeof v.level === 'string' ? v.level : null,
    }
  } catch {
    return d
  }
}

export const useTablet = create<TabletState>()((set, get) => ({
  ...read(),
  idle: false,
  set: (patch) => {
    const turnedOn = patch.on && !get().on
    set({ ...patch, ...(turnedOn ? { level: useLayout.getState().levelId } : {}), ...(patch.on === false ? { idle: false } : {}) })
    const { on, minutes, home, dim, level } = get()
    writePref(KEY, JSON.stringify({ on, minutes, home, dim, level }))
  },
}))
