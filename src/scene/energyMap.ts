import { useMemo } from 'react'
import { energyNow, type EnergyNow, energyPrefs, FLOW_MIN, useEnergy } from '@/ha/energy'
import { useHa } from '@/ha/store'
import { dropDepth } from '@/model/apartment'
import { labelYOf } from '@/model/catalog'
import { bounds, isOutdoor, isStreetSurface, labelPoint } from '@/model/geometry'
import { activeLevel, useLayout } from '@/model/layoutStore'
import { ceilingLift, levelY } from '@/model/levels'
import { DEFAULT_MOUNT_Y } from '@/model/rules'
import type { Item, Layout, Level, Room } from '@/model/types'
import { useView } from './camera'

/*
 * Energy view: where its nodes (solar, battery, grid, home, devices) stand in the scene and which power flows between them.
 * Everything meets at the energy meter on the wall; a home without one gets a point above its middle. Used by the 3D lines
 * (scene/EnergyFlow.tsx) and by the labels (ui/EnergyTags.tsx), so this file does not import three.
 */

export type Spot = readonly [number, number, number]
export type EnergyKind = 'solar' | 'battery' | 'grid' | 'home' | 'device'
export interface EnergyNode {
  id: string
  kind: EnergyKind
  at: Spot
  w: number
  item?: Item
  /** Key of the device in EnergyNow.devices */
  device?: string
}
export interface EnergyLink {
  id: string
  kind: EnergyKind
  from: Spot
  to: Spot
  w: number
}

/** More devices than this would only be noise; the panel lists them all */
const MAX_DEVICES = 14

/** The same colors in the lines, the labels and the panel (day, night) */
export const ENERGY_COLOR: Record<EnergyKind, [string, string]> = {
  grid: ['#3f56e0', '#7886ff'],
  solar: ['#d98a00', '#ffc94d'],
  battery: ['#b83a94', '#e06ab8'],
  device: ['#1f9d63', '#43c07f'],
  home: ['#1f9d63', '#43c07f'],
}

const EMPTY: { nodes: EnergyNode[]; links: EnergyLink[] } = { nodes: [], links: [] }

export function energyMap(layout: Layout, active: Level, now: EnergyNow) {
  const y0 = levelY(layout.levels, active)
  const top = (level: Level, it: Item): Spot => {
    const ly = labelYOf(it.kind, it.len)
    const y = it.y != null ? it.y + ly - (DEFAULT_MOUNT_Y[it.kind] ?? 0) : ly
    return [it.x, y - dropDepth(layout, level, it) + ceilingLift(layout.levels, level, it) + levelY(layout.levels, level) - y0, it.z]
  }
  const all = layout.levels.flatMap((level) => level.items.map((item) => ({ item, at: top(level, item) })))
  const find = (kind: Item['kind']) => all.filter((p) => p.item.kind === kind)
  const meter = find('powerMeter')[0]
  const inverter = find('solarInverter')[0]
  const panels = find('solarPanel')
  const indoor = active.rooms.filter((r) => !isOutdoor(r))
  const b = bounds(indoor.length ? indoor : active.rooms)
  const hub: Spot = meter?.at ?? [(b.minX + b.maxX) / 2, 4.6, (b.minZ + b.maxZ) / 2]

  const nodes: EnergyNode[] = []
  const links: EnergyLink[] = []
  const link = (id: string, kind: EnergyKind, from: Spot, to: Spot, w: number) => {
    if (w >= FLOW_MIN) links.push({ id, kind, from, to, w })
  }

  if (now.solar != null && (panels.length || inverter)) {
    const first = panels[0] ?? inverter
    nodes.push({ id: 'solar', kind: 'solar', at: first.at, w: now.solar, item: first.item })
    const via = panels.length && inverter ? inverter.at : hub
    panels.forEach((p, i) => link(`solar-${i}`, 'solar', p.at, via, now.solar! / panels.length))
    if (inverter) link('solar', 'solar', inverter.at, hub, now.solar)
  }
  const box = find('homeBattery')[0]
  if (box && (now.battery != null || now.soc != null)) {
    nodes.push({ id: 'battery', kind: 'battery', at: box.at, w: now.battery ?? 0, item: box.item })
    if (now.battery != null) link('battery', 'battery', now.battery > 0 ? box.at : hub, now.battery > 0 ? hub : box.at, Math.abs(now.battery))
  }
  if (now.grid != null) {
    // The grid comes from the utility pole, else from the street, else from the nearest side. A pole far from the home would
    // make everything small, so the line starts a few steps outside the walls on the way there.
    const pole = find('utilityPole')[0]
    const ground = layout.levels.find((l) => (l.elevation ?? 0) === 0) ?? active
    const road = ground.rooms.filter(isStreetSurface).map((r) => ({ p: labelPoint(r), drop: dropDepth(layout, ground, r) })).sort((a, c) => Math.hypot(a.p.x - hub[0], a.p.z - hub[2]) - Math.hypot(c.p.x - hub[0], c.p.z - hub[2]))[0]
    const edge = [
      [b.minX - 2, hub[2]], [b.maxX + 2, hub[2]], [hub[0], b.minZ - 2], [hub[0], b.maxZ + 2],
    ].sort((a, c) => Math.hypot(a[0] - hub[0], a[1] - hub[2]) - Math.hypot(c[0] - hub[0], c[1] - hub[2]))[0]
    const goal: Spot = pole?.at ?? (road ? [road.p.x, 0.4 - road.drop - y0, road.p.z] : [edge[0], 0.4, edge[1]])
    const part = Math.min(1, ...([[0, b.minX, b.maxX], [2, b.minZ, b.maxZ]] as const).map(([i, min, max]) => {
      const d = goal[i] - hub[i]
      return Math.abs(d) < 0.01 ? 1 : Math.max(0.2, ((d > 0 ? max : min) + Math.sign(d) * 4 - hub[i]) / d)
    }))
    const at: Spot = [hub[0] + (goal[0] - hub[0]) * part, part < 1 ? 0.5 : goal[1], hub[2] + (goal[2] - hub[2]) * part]
    nodes.push({ id: 'grid', kind: 'grid', at, w: now.grid })
    link('grid', 'grid', now.grid > 0 ? at : hub, now.grid > 0 ? hub : at, Math.abs(now.grid))
  }
  if (now.home != null) nodes.push({ id: 'home', kind: 'home', at: hub, w: now.home, item: meter?.item })
  // Devices on the open floor: those on other floors are hidden under it or above it
  for (const d of now.devices.filter((d) => d.item && d.level?.id === active.id && d.w >= FLOW_MIN).slice(0, MAX_DEVICES)) {
    const at = top(active, d.item!)
    nodes.push({ id: d.id, kind: 'device', at, w: d.w, item: d.item, device: d.id })
    link(d.id, 'device', hub, at, d.w)
  }
  return { nodes, links }
}

const LABEL_ROOM = 2.2

/** What the camera frames in the energy view: the home with everything that gives or takes power, without the street */
export function energyFrame(layout: Layout, active: Level): Room[] {
  const { nodes } = energyMap(layout, active, energyNow(useHa.getState().entities, energyPrefs(), layout))
  const rooms = active.rooms.filter((r) => !isOutdoor(r))
  const b = rooms.length ? bounds(rooms) : null
  // Room around the nodes: a label near the edge would slip under the bars
  const around = (i: 0 | 2) => nodes.flatMap((n) => [n.at[i] - LABEL_ROOM, n.at[i] + LABEL_ROOM])
  const xs = [...around(0), ...(b ? [b.minX, b.maxX] : [])]
  const zs = [...around(2), ...(b ? [b.minZ, b.maxZ] : [])]
  if (!xs.length) return active.rooms
  const [x, z] = [Math.min(...xs), Math.min(...zs)]
  return [{ id: 'energy', name: '', floor: 'wood', x, z, w: Math.max(...xs) - x, d: Math.max(...zs) - z }]
}

/** Spots of the labels, for LabelProjector: id → 3D point */
export const energySpots = new Map<string, Spot>()

/** The map while the energy view is open, else nothing */
export function useEnergyMap() {
  const on = useView((s) => s.energy)
  const mode = useLayout((s) => s.mode)
  const layout = useLayout((s) => s.layout)
  const level = useLayout((s) => activeLevel(s))
  const now = useEnergy(on)
  return useMemo(() => (on && mode === 'view' && layout && level ? energyMap(layout, level, now) : EMPTY), [on, mode, layout, level, now])
}
