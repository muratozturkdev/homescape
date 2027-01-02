import { BatteryMedium, House, Sun, UtilityPole } from 'lucide-react'
import { useEffect } from 'react'
import { powerText, useEnergy } from '@/ha/energy'
import { formatNumber, t } from '@/i18n'
import { useLayout } from '@/model/layoutStore'
import { ENERGY_COLOR, type EnergyKind, energySpots, useEnergyMap } from '@/scene/energyMap'
import { kick } from '@/scene/frame'
import { useNight } from '@/scene/useNight'
import { Anchor } from './Anchor'
import { KIND_ICON } from './kindIcons'

export const ENERGY_ICON = { solar: Sun, battery: BatteryMedium, grid: UtilityPole, home: House }
/** Tile of a kind: its color and the icon on it */
export const useEnergyColor = () => {
  const night = useNight()
  return (kind: EnergyKind) => ({ background: ENERGY_COLOR[kind][night ? 1 : 0], color: night ? '#10142b' : '#ffffff' })
}

/** Energy view: the power above every node of the scene; a click opens the device */
export function EnergyTags() {
  const { nodes } = useEnergyMap()
  const { soc } = useEnergy()
  const color = useEnergyColor()
  // The selected device has its own tag there
  const selected = useLayout((s) => (s.selection?.type === 'item' ? s.selection.id : null))
  useEffect(() => {
    energySpots.clear()
    for (const n of nodes) energySpots.set(`energy-${n.id}`, [n.at[0], n.at[1] + 0.25, n.at[2]])
    kick()
  }, [nodes])
  // A phone has room for the largest devices only
  const small = new Set(nodes.filter((n) => n.kind === 'device').slice(5).map((n) => n.id))
  return nodes.filter((n) => !n.item || n.item.id !== selected).map((n) => {
    const Icon = n.kind === 'device' ? KIND_ICON[n.item!.kind] : ENERGY_ICON[n.kind]
    const big = n.kind !== 'device'
    return (
      <Anchor key={n.id} id={`energy-${n.id}`}>
        <button
          type="button"
          data-energy-tag={n.id}
          data-watts={Math.round(n.w)}
          disabled={!n.item}
          onClick={() => n.item && useLayout.getState().select({ type: 'item', id: n.item.id })}
          className={`pointer-events-auto flex items-center gap-1.5 whitespace-nowrap rounded-full border bg-[var(--surface-solid)] shadow-md ${big ? 'py-1 pl-1 pr-2.5' : 'py-0.5 pl-0.5 pr-2'} ${small.has(n.id) ? 'max-sm:hidden' : ''}`}
          style={{ borderColor: color(n.kind).background }}
        >
          <span className={`grid place-items-center rounded-full ${big ? 'size-6' : 'size-5'}`} style={color(n.kind)}>
            <Icon size={big ? 14 : 12} />
          </span>
          <span className={`font-mono font-semibold tabular-nums text-ink ${big ? 'text-[12.5px]' : 'text-[11px]'}`}>{powerText(n.w)}</span>
          {n.kind === 'battery' && soc != null && <span className="font-mono text-[11px] tabular-nums text-ink-2">{t('{percent}%', { percent: formatNumber(soc, 0) })}</span>}
        </button>
      </Anchor>
    )
  })
}
