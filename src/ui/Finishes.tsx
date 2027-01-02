import { Pipette } from 'lucide-react'
import { useRef, useState } from 'react'
import { msg, t } from '@/i18n'
import { INDOOR_FLOORS, OUTDOOR_FLOORS } from '@/model/floors'
import { isOutdoor } from '@/model/geometry'
import { useLayout } from '@/model/layoutStore'
import type { FloorMaterial, Room } from '@/model/types'
import { useThumbs } from './thumbStore'

/*
 * Flooring and wall color of a room (Inspector > RoomEdit). The flooring buttons show the floor drawing itself
 * (scene/Thumbs.tsx > floorSwatch); a room shows the indoor floors first, the ground outside the outdoor ones, and the
 * other group is one click away.
 */

const FLOOR_LABEL: Record<FloorMaterial, string> = {
  wood: msg('Wood'),
  walnut: msg('Walnut'),
  herringbone: msg('Herringbone'),
  tile: msg('Tile'),
  marble: msg('Marble'),
  terrazzo: msg('Terrazzo'),
  checker: msg('Checkered'),
  terracotta: msg('Terracotta'),
  slate: msg('Slate'),
  carpet: msg('Carpet'),
  concrete: msg('Concrete'),
  paving: msg('Stone'),
  deck: msg('Deck'),
  grass: msg('Grass'),
  // Front of the house and the street: road and parking lines run along the long side of the area
  road: msg('Road'),
  sidewalk: msg('Sidewalk'),
  crosswalk: msg('Crosswalk'),
  parking: msg('Parking'),
  gravel: msg('Gravel'),
  water: msg('Water'),
}

export function FloorPicker({ room }: { room: Room }) {
  const urls = useThumbs((s) => s.urls)
  const outdoor = isOutdoor(room)
  // Opens with the group the room's floor is in; concrete is used outside too, so it opens the group of the room
  const [other, setOther] = useState(() => !(outdoor ? [...OUTDOOR_FLOORS, 'concrete'] : INDOOR_FLOORS).includes(room.floor))
  const outside = outdoor !== other
  const list: FloorMaterial[] = outside ? [...OUTDOOR_FLOORS, 'concrete'] : INDOOR_FLOORS
  return (
    <div className="grid gap-1.5" data-floor-picker>
      <div className="flex min-w-0 items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-ink-2">{t('Flooring')}</span>
        <button type="button" id="floor-group" onClick={() => setOther((v) => !v)} className="shrink-0 rounded-md px-1 text-[11.5px] font-semibold text-brand hover:underline">
          {outside ? t('Indoor floors') : t('Outdoor floors')}
        </button>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {list.map((f) => {
          const on = room.floor === f
          const img = urls[`swatch:${f}`]
          return (
            <button
              key={f}
              type="button"
              data-floor={f}
              aria-pressed={on}
              onClick={() => !on && useLayout.getState().updateRoom(room.id, { floor: f })}
              className={`grid min-w-0 gap-1 rounded-xl p-1 text-center transition-transform duration-150 active:scale-[0.97] ${on ? 'bg-brand-50 ring-2 ring-brand' : 'bg-surface-2 ring-1 ring-line hover:ring-ink-3'}`}
            >
              <span className="block h-9 rounded-lg bg-line bg-cover bg-center" style={img ? { backgroundImage: `url(${img})` } : undefined} />
              <span className={`truncate pb-0.5 text-[11px] font-semibold ${on ? 'text-brand' : 'text-ink-2'}`}>{t(FLOOR_LABEL[f])}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Wall colors that suit the soft light of the scene; white is the wall without a color */
const WALL_COLORS: [string, string | undefined][] = [
  [msg('White'), undefined],
  [msg('Cream'), '#f4e7cf'],
  [msg('Sand'), '#e2cdae'],
  [msg('Butter'), '#f3dc94'],
  [msg('Clay'), '#d79d80'],
  [msg('Blush'), '#efc6c1'],
  [msg('Lavender'), '#cbc3ea'],
  [msg('Sky'), '#b5d3ec'],
  [msg('Denim'), '#7893bd'],
  [msg('Mint'), '#b7dfcd'],
  [msg('Sage'), '#a9bd9f'],
  [msg('Graphite'), '#565c70'],
]

export function WallPaint({ room }: { room: Room }) {
  const { updateRoom, checkpoint } = useLayout.getState()
  const picking = useRef(false)
  const preset = WALL_COLORS.some(([, hex]) => hex === room.wallColor)
  const ring = (on: boolean) => `ring-offset-2 ring-offset-[var(--surface-solid)] transition-shadow ${on ? 'ring-2 ring-brand' : 'ring-1 ring-line hover:ring-ink-3'}`
  return (
    <div className="grid gap-2" data-wall-paint>
      <span className="text-[12px] font-semibold text-ink-2">{t('Wall color')}</span>
      <div className="flex flex-wrap gap-2.5">
        {WALL_COLORS.map(([name, hex]) => {
          const on = hex === room.wallColor
          return (
            <button
              key={name}
              type="button"
              title={t(name)}
              aria-label={t(name)}
              aria-pressed={on}
              data-wall-color={hex ?? 'white'}
              onClick={() => !on && updateRoom(room.id, { wallColor: hex })}
              className={`size-8 rounded-full ${ring(on)}`}
              style={{ background: hex ?? '#ffffff' }}
            />
          )
        })}
        {/* Any other color: the browser's own picker. One undo step per opening, however many colors are tried in it */}
        <label title={t('Custom color')} className={`relative grid size-8 cursor-pointer place-items-center rounded-full focus-within:ring-2 focus-within:ring-brand ${ring(!preset)}`} style={{ background: preset ? 'var(--surface-2)' : room.wallColor }}>
          <Pipette size={14} className={preset ? 'text-ink-2' : 'rounded-full bg-white/85 p-0.5 text-[#1b2042]'} />
          <input
            type="color"
            id="wall-color-own"
            aria-label={t('Custom color')}
            value={room.wallColor ?? '#ffffff'}
            onFocus={() => (picking.current = false)}
            onChange={(e) => {
              if (!picking.current) checkpoint()
              picking.current = true
              updateRoom(room.id, { wallColor: e.target.value }, false)
            }}
            onBlur={() => (picking.current = false)}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </label>
      </div>
      <span className="text-[11px] text-ink-3">{t('Paints the walls of this room from the inside; the outside of the house stays white.')}</span>
    </div>
  )
}
