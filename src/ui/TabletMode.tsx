import { Tablet } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useHa } from '@/ha/store'
import { t, tn } from '@/i18n'
import { floorPlanWorkspaceActive } from '@/model/floorPlanActive'
import { useLayout } from '@/model/layoutStore'
import { usePlacement } from '@/model/placement'
import { useView } from '@/scene/camera'
import { setResting } from '@/scene/frame'
import { TABLET_MINUTES, useTablet } from './tabletState'
import { useDangers } from './Warnings'

/** Leaves whatever is open and shows the home view: the floor, the whole house (or the Dashboard), no card */
function goHome() {
  // Open menus, dialogs and a placement in progress close on Escape
  ;(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  usePlacement.getState().cancel()
  const { home, level } = useTablet.getState()
  const L = useLayout.getState()
  const V = useView.getState()
  L.setMode('view')
  if (level && level !== L.levelId && L.layout?.levels.some((l) => l.id === level)) L.setLevel(level)
  L.select(null)
  if (V.fps) V.setFps(false)
  if (V.plan) V.setPlan(false)
  V.setEnergy(false)
  V.setDashboard(home === 'dashboard')
  V.request({ kind: 'house' })
}

/** Without Home Assistant's sun */
const lateHour = () => {
  const h = new Date().getHours()
  return h >= 22 || h < 7
}

const TOUCHES = ['pointerdown', 'pointermove', 'wheel', 'keydown'] as const

/** Watches for touches while the mode is on, keeps the screen awake, and draws the night dimming */
export function TabletMode() {
  const on = useTablet((s) => s.on)
  const idle = useTablet((s) => s.idle)
  const dim = useTablet((s) => s.dim)
  const theme = useLayout((s) => s.theme)
  const sun = useHa((s) => s.entities['sun.sun']?.state)
  const alarm = useHa((s) => Object.values(s.entities).some((e) => e.entity_id.startsWith('alarm_control_panel.') && e.state === 'triggered'))
  const danger = useDangers().length > 0

  useEffect(() => {
    if (!on) return
    let last = Date.now()
    const touched = (e: Event) => {
      if (!e.isTrusted) return
      last = Date.now()
      if (useTablet.getState().idle) useTablet.setState({ idle: false })
    }
    for (const k of TOUCHES) window.addEventListener(k, touched, { capture: true, passive: true })
    const timer = setInterval(() => {
      const s = useTablet.getState()
      // A floor plan being traced is work in progress: it waits
      if (s.idle || Date.now() - last < s.minutes * 60_000 || floorPlanWorkspaceActive()) return
      goHome()
      useTablet.setState({ idle: true })
    }, 1000)
    return () => {
      clearInterval(timer)
      for (const k of TOUCHES) window.removeEventListener(k, touched, { capture: true })
    }
  }, [on])

  // The screen stays on (where the browser allows it: only on a secure address)
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let alive = true
    const ask = () => {
      if (document.hidden) return
      navigator.wakeLock.request('screen').then(
        (l) => (alive ? (lock = l) : void l.release()),
        () => {},
      )
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', ask)
      void lock?.release()
    }
  }, [on])

  const dark = theme === 'night' || (sun ? sun === 'below_horizon' : lateHour())
  const dimmed = on && idle && dim && dark && !alarm && !danger
  // A dimmed home stands still: no walking people or airflow to draw all night
  useEffect(() => {
    setResting(dimmed)
    return () => setResting(false)
  }, [dimmed])
  return <Dim on={dimmed} />
}

/**
 * The dark layer. The touch that wakes the screen does nothing else: the layer fades at once but takes the pointer until
 * the finger is lifted, or that finger would switch the lamp below it.
 */
function Dim({ on }: { on: boolean }) {
  const [held, setHeld] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const release = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setHeld(false), 400)
  }
  return (
    <div
      id="tablet-dim"
      data-on={on ? '1' : '0'}
      aria-hidden
      onPointerDown={() => setHeld(true)}
      onPointerUp={release}
      onPointerCancel={release}
      className={`absolute inset-0 z-[60] touch-none bg-black transition-opacity ${on ? 'opacity-70 duration-1000' : 'opacity-0 duration-200'} ${on || held ? '' : 'pointer-events-none'}`}
    />
  )
}

const seg = (on: boolean) => `min-h-9 flex-1 rounded-lg px-2 text-[12px] font-semibold transition-transform duration-150 active:scale-[0.97] ${on ? 'bg-brand text-white' : 'bg-surface-2 text-ink-2 hover:text-ink'}`

/** The options: in the popover of the top bar and in the "More" menu on narrow screens */
export function TabletOptions() {
  const { on, minutes, home, dim, set } = useTablet()
  return (
    <div className="grid gap-3" data-tablet-options>
      <label className="flex cursor-pointer items-center justify-between gap-3">
        <span className="text-[13px] font-semibold text-ink">{t('Wall tablet mode')}</span>
        <input type="checkbox" id="tablet-on" checked={on} onChange={(e) => set({ on: e.target.checked })} className="size-5" />
      </label>
      <p className="text-[11.5px] leading-relaxed text-ink-3">{t('For a tablet on the wall: when nobody touches it, it goes back to the home view and to the floor that is open now.')}</p>
      <div className={`grid gap-3 border-t border-line pt-3 ${on ? '' : 'opacity-50'}`}>
        <div className="grid gap-1.5">
          <span className="text-[12px] font-semibold text-ink-2">{t('Go back after')}</span>
          <select
            id="tablet-minutes"
            value={minutes}
            disabled={!on}
            onChange={(e) => set({ minutes: Number(e.target.value) })}
            className="h-9 w-full rounded-lg border border-line bg-surface px-2 text-[13px]"
          >
            {[...new Set([...TABLET_MINUTES, minutes])]
              .sort((a, b) => a - b)
              .map((m) => (
                <option key={m} value={m}>
                  {tn(m, '{count} minute', '{count} minutes')}
                </option>
              ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <span className="text-[12px] font-semibold text-ink-2">{t('Home view')}</span>
          <div className="flex gap-1.5">
            <button type="button" disabled={!on} aria-pressed={home === 'view'} onClick={() => set({ home: 'view' })} className={seg(home === 'view')}>
              {t('3D home')}
            </button>
            <button type="button" id="tablet-home-dashboard" disabled={!on} aria-pressed={home === 'dashboard'} onClick={() => set({ home: 'dashboard' })} className={seg(home === 'dashboard')}>
              {t('Dashboard')}
            </button>
          </div>
        </div>
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span className="text-[12.5px] text-ink">{t('Dim the screen at night')}</span>
          <input type="checkbox" id="tablet-dim-on" checked={dim} disabled={!on} onChange={(e) => set({ dim: e.target.checked })} className="size-5" />
        </label>
      </div>
    </div>
  )
}

/** Top bar button on wide screens */
export function TabletButton() {
  const on = useTablet((s) => s.on)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', outside, true)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('keydown', key)
    }
  }, [open])
  return (
    <div ref={ref} className="relative hidden lg:block">
      <button
        type="button"
        id="tablet-toggle"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`grid size-9 place-items-center rounded-xl border ${on ? 'border-brand bg-brand-50 text-brand' : 'border-line bg-surface text-ink-2 hover:text-ink'}`}
        title={on ? t('Wall tablet mode is on') : t('Wall tablet mode')}
      >
        <Tablet size={16} />
      </button>
      {open && (
        <div id="tablet-menu" className="glass absolute right-0 top-[calc(100%+8px)] z-50 w-72 rounded-2xl p-3.5">
          <TabletOptions />
        </div>
      )}
    </div>
  )
}
