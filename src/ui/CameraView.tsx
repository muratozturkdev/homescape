import { useEffect, useRef, useState } from 'react'
import { useHaAddress } from '@/ha/address'
import type { HassEntity } from '@/ha/types'
import { t } from '@/i18n'
import { personPicture } from '@/model/whereabouts'

/*
 * Pictures of a camera, from Home Assistant alone. The address of the still picture (entity_picture) carries a short-lived
 * token; the live picture is the same address on camera_proxy_stream: a stream of JPEGs an image element plays by itself,
 * which Home Assistant offers for every camera.
 */

const FRAME = 'aspect-video w-full rounded-xl bg-surface-2 object-cover'
const nameOf = (e: HassEntity) => String(e.attributes.friendly_name ?? t('Camera'))

/** Still picture, read again every 10 seconds. No image in demo mode. */
export function CameraSnapshot({ e }: { e: HassEntity }) {
  const src = personPicture(e, useHaAddress())
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => document.hidden || setTick((n) => n + 1), 10_000)
    return () => clearInterval(id)
  }, [])
  if (!src) return <p className="grid aspect-video place-items-center rounded-xl bg-surface-2 text-[12px] text-ink-3">{t('No image')}</p>
  return <img src={`${src}${src.includes('?') ? '&' : '?'}t=${tick}`} alt={nameOf(e)} className={FRAME} />
}

/** Wait before a broken stream is asked for again */
const RETRY_MS = 15_000

/**
 * Live picture on the camera's card. The still picture stays underneath: it shows until the stream starts, and alone when
 * there is none. The stream runs only while the card is open and the page is visible: it is real traffic on the network.
 */
export function LiveCamera({ e }: { e: HassEntity }) {
  const picture = personPicture(e, useHaAddress())
  const img = useRef<HTMLImageElement>(null)
  const latest = useRef(picture)
  const [live, setLive] = useState(false)
  useEffect(() => {
    latest.current = picture
  }, [picture])
  const has = Boolean(picture?.includes('/api/camera_proxy/'))
  useEffect(() => {
    const el = img.current
    if (!has || !el) return
    let retry: ReturnType<typeof setTimeout> | undefined
    const stop = () => {
      clearTimeout(retry)
      setLive(false)
      // Only an empty address ends the request; a removed image keeps it open in some browsers
      el.removeAttribute('src')
    }
    const start = () => {
      stop()
      // The token in the address changes every few minutes: a running stream stays, a new one takes the newest
      if (!document.hidden && latest.current) el.src = latest.current.replace('/api/camera_proxy/', '/api/camera_proxy_stream/')
    }
    const failed = () => {
      stop()
      retry = setTimeout(start, RETRY_MS)
    }
    // The first frame gives the image its size; not every browser reports it as loaded
    const poll = setInterval(() => el.naturalWidth > 0 && setLive(true), 300)
    el.addEventListener('error', failed)
    document.addEventListener('visibilitychange', start)
    start()
    return () => {
      clearInterval(poll)
      el.removeEventListener('error', failed)
      document.removeEventListener('visibilitychange', start)
      stop()
    }
  }, [has, e.entity_id])
  return (
    <div className="relative" data-camera={live ? 'live' : 'still'}>
      <CameraSnapshot e={e} />
      {has && <img ref={img} alt={nameOf(e)} className={`${FRAME} absolute inset-0 bg-transparent ${live ? '' : 'invisible'}`} />}
      {live && (
        <span className="absolute left-2 top-2 flex items-center gap-1.5 rounded-md bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white">
          <span className="size-1.5 rounded-full bg-miss" />
          {t('Live')}
        </span>
      )}
    </div>
  )
}
