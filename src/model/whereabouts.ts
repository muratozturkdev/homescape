import { num } from '@/ha/derive'
import type { Entities, HaRegistry, HassEntity } from '@/ha/types'

/*
 * Where the people of the home are (GitHub issue #33), from Home Assistant alone: a person's state is "home", the name of
 * a zone ("Work") or "not_home", and with a phone that reports its location the person also has coordinates. No map and no
 * address lookup: nothing about a person leaves the home network.
 */

/** People whose place Home Assistant knows, without the ones hidden there or left out of the Dashboard */
export function knownPersons(entities: Entities, hidden: string[] = [], leftOut: string[] = []): HassEntity[] {
  return Object.values(entities).filter(
    (e) => e.entity_id.startsWith('person.') && !['unknown', 'unavailable'].includes(e.state) && !hidden.includes(e.entity_id) && !leftOut.includes(e.entity_id),
  )
}

const EARTH_M = 6_371_000
const rad = (deg: number) => (deg * Math.PI) / 180

/** Position of an entity; null without one, or with one that is no place on Earth */
function position(e: HassEntity | undefined) {
  const lat = num(e?.attributes.latitude)
  const lon = num(e?.attributes.longitude)
  return lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat: rad(lat), lon: rad(lon) } : null
}

/** Distance as the crow flies between the home and a person who is away (m); null at home or without a position */
export function awayDistance(person: HassEntity, entities: Entities): number | null {
  if (person.state === 'home') return null
  const a = position(entities['zone.home'])
  const b = position(person)
  if (!a || !b) return null
  const h = Math.sin((b.lat - a.lat) / 2) ** 2 + Math.cos(a.lat) * Math.cos(b.lat) * Math.sin((b.lon - a.lon) / 2) ** 2
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** People who are away, the nearest first; the ones without a position last */
export function awayPersons(entities: Entities, registry: HaRegistry | null | undefined, leftOut?: string[]): { e: HassEntity; distance: number | null }[] {
  return knownPersons(entities, registry?.hidden, leftOut)
    .filter((e) => e.state !== 'home')
    .map((e) => ({ e, distance: awayDistance(e, entities) }))
    .sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity) || a.e.entity_id.localeCompare(b.e.entity_id))
}
