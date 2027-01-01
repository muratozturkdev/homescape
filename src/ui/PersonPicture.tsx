import { useState, type ReactNode } from 'react'
import { servedByHomeAssistant } from '@/ha/embed'
import { useHa } from '@/ha/store'
import type { HassEntity } from '@/ha/types'
import { personPicture } from '@/model/whereabouts'

/** The picture a person has in Home Assistant, in a circle; `fallback` without one or when it does not load */
export function PersonPicture({ e, fallback }: { e: HassEntity; fallback: ReactNode }) {
  const home = useHa((s) => (s.embedded || servedByHomeAssistant() ? location.origin : s.settings.hassUrl || location.origin))
  const src = personPicture(e, home)
  const [failed, setFailed] = useState<string | null>(null)
  if (!src || failed === src) return fallback
  return (
    <img
      src={src}
      alt=""
      decoding="async"
      draggable={false}
      onError={() => setFailed(src)}
      data-person-picture={e.entity_id}
      className="size-8 shrink-0 rounded-full bg-line object-cover outline-1 -outline-offset-1 outline-ink/10"
    />
  )
}
