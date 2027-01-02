// Regression test of the everyday helpers: sending a robot vacuum to a room (ha/cleaning.ts, ui/RoomClean.tsx), the last 24
// hours on a card (ha/history.ts, ui/HistoryGraph.tsx), the live camera picture (ui/CameraView.tsx), warnings
// (ha/warnings.ts, ui/Warnings.tsx), wall tablet mode (ui/TabletMode.tsx), wall colors and floors (ui/Finishes.tsx).
// Run with the dev server open: `npm run check:daily`
import http from 'node:http'
import { chromium } from 'playwright'

const BASE = process.env.HOMESCAPE_URL ?? 'http://localhost:5190/'
let failures = 0
const ok = (c, m) => {
  if (!c) failures += 1
  console.log(`${c ? 'PASS ' : 'FAIL '} ${m}`)
}
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const errors = []
const open = async ({ sample = true, init, ...options } = {}) => {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US', ...options })
  const p = await c.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  if (init) await p.addInitScript(init)
  await p.goto(BASE)
  await p.waitForSelector('body[data-ready="1"]')
  if (sample) await p.evaluate(() => window.__homescape.loadDemo('american', true))
  await p.waitForTimeout(600)
  return p
}
const pick = (p, entity) =>
  p.evaluate((entity) => {
    const H = window.__homescape
    const it = H.getState().layout.layout.levels[0].items.find((i) => i.entityId === entity || i.extras?.includes(entity))
    H.select(it ? { type: 'item', id: it.id } : null)
    return it?.id
  }, entity)

/* --- Robot vacuum: this room, please --- */
async function cleaning() {
  const p = await open()
  const room = (name) => p.evaluate((name) => {
    const r = window.__homescape.getState().layout.layout.levels[0].rooms.find((r) => r.name === name)
    window.__homescape.select({ type: 'room', id: r.id })
    return r.id
  }, name)
  await room('Living room')
  await p.click('[data-room-clean] button')
  await p.waitForTimeout(300)
  ok(/is cleaning here/.test(await p.textContent('[data-room-clean]')) && (await p.evaluate(() => window.__homescape.entity('vacuum.us_robot').state)) === 'cleaning', 'The card of a room sends the vacuum there and says that it is cleaning')
  await room('Office')
  ok(/Vacuum this room/.test(await p.textContent('[data-room-clean]')), 'Another room still offers it')
  await p.evaluate(() => window.__homescape.select({ type: 'room', id: window.__homescape.getState().layout.layout.levels[0].rooms.find((r) => r.name === 'Backyard').id }))
  await p.waitForTimeout(200)
  ok(!(await p.$('[data-room-clean]')), 'The garden does not')
  await pick(p, 'vacuum.us_robot')
  await p.waitForSelector('[data-vacuum-rooms]')
  await p.click('[data-vacuum-rooms] [data-clean-room] >> nth=0')
  await p.click('[data-vacuum-rooms] [data-clean-room] >> nth=2')
  const label = await p.textContent('#clean-start')
  await p.click('#clean-start')
  await p.waitForTimeout(300)
  const now = await p.textContent('[data-vacuum-rooms]')
  ok(label === 'Clean 2 rooms' && /Cleaning now: .+, .+/.test(now) && !(await p.$('#clean-start')), `On the vacuum's card several rooms are chosen at once (${label}; ${now.slice(-45)})`)
  // The route stays in the rooms it was sent to
  const route = await p.evaluate(async () => {
    const { robotRoute } = await import('/src/scene/robotRoute.ts')
    const { inRoom } = await import('/src/model/geometry.ts')
    const level = window.__homescape.getState().layout.layout.levels[0]
    const living = level.rooms.find((r) => r.name === 'Living room')
    const r = robotRoute(level, level.items.find((i) => i.kind === 'robotVacuum'), [living.id])
    const out = r?.lanes.filter((q) => !inRoom(living, q.x, q.z)) ?? []
    return r && { lanes: r.lanes.length, inside: !out.length, out: out.slice(0, 4), room: [living.x, living.z, living.w, living.d, living.points] }
  })
  ok(route?.lanes > 6 && route.inside, `In the scene the robot drives its lanes inside that room (${route?.lanes} points${route?.inside ? '' : JSON.stringify(route)})`)

  // Live: the command Home Assistant gets, rooms without an area, vacuums that cannot do it
  await p.evaluate(async () => {
    const H = window.__homescape
    const s = H.getState().layout
    const level = H.getState().layout.layout.levels[0]
    for (const r of level.rooms) if (['Office', 'Living room'].includes(r.name)) s.updateRoom(r.id, { areaId: r.name === 'Office' ? 'office' : null })
    s.updateItem(level.items.find((i) => i.kind === 'robotVacuum')?.id, { entityId: 'vacuum.real' })
    const vac = (id, features) => ({ entity_id: id, state: 'docked', attributes: { friendly_name: 'Robo', supported_features: features } })
    await H.fakeLive([{ area_id: 'office', name: 'Office' }], [], { entities: [vac('vacuum.real', 16384 | 8192)] })
  })
  await p.waitForTimeout(400)
  if (await p.evaluate(() => window.__homescape.getState().layout.layout.levels[0].rooms.some((r) => r.name === 'Office'))) {
    await room('Office')
    await p.click('[data-vacuum="vacuum.real"]')
    await p.waitForTimeout(200)
    const call = (await p.evaluate(() => window.__homescape.fakeLiveCalls())).find((c) => c.service === 'clean_area')
    ok(call?.domain === 'vacuum' && call.data.entity_id === 'vacuum.real' && JSON.stringify(call.data.cleaning_area_id) === '["office"]', `Home Assistant is asked to clean the area of the room (${JSON.stringify(call?.data)})`)
    await room('Living room')
    await p.waitForTimeout(200)
    ok((await p.isDisabled('[data-vacuum="vacuum.real"]')) && /Link this room/.test(await p.textContent('[data-room-clean]')), 'A room without an area says what is missing')
  } else ok(false, 'The test home has an office')
  await p.context().close()
}

/* --- The last 24 hours --- */
async function history() {
  const p = await open()
  await pick(p, 'climate.us_thermostat')
  const line = await p.waitForSelector('[data-history="line"]', { timeout: 5000 }).catch(() => null)
  ok(Boolean(line) && /Last 24 hours/.test(await p.textContent('[data-history-of]')) && /Example data/.test(await p.textContent('[data-history-of]')), 'The thermostat shows its day as a line; the demo says that it is example data')
  const box = await (await p.$('[data-history] [role="img"]')).boundingBox()
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await p.waitForTimeout(150)
  const tip = await p.textContent('[data-history-tip]')
  ok(/\d.*°/.test(tip), `Pointing at it reads the value at that time (${tip})`)
  await pick(p, 'lock.us_front_door')
  ok(Boolean(await p.waitForSelector('[data-history="strip"]', { timeout: 5000 }).catch(() => null)) && /\d/.test(await p.textContent('[data-history-totals]')), 'A lock shows a strip of its states with their totals')

  // Live: what the recorder answers; an entity without history
  await p.evaluate(async () => {
    const H = window.__homescape
    const s = H.getState().layout
    const level = s.layout.levels[0]
    const free = level.items.filter((i) => i.kind === 'ceilingLight')
    s.updateItem(free[0].id, { entityId: 'light.a', extras: [] })
    s.updateItem(free[1].id, { entityId: 'light.b', extras: [] })
    await H.fakeLive([], [], {
      entities: ['a', 'b'].map((x) => ({ entity_id: `light.${x}`, state: 'on', attributes: { friendly_name: `Light ${x}` } })),
      history: { 'light.a': [[1440, 'off'], [180, 'on'], [60, 'off'], [30, 'on']] },
    })
  })
  await p.waitForTimeout(300)
  await pick(p, 'light.a')
  await p.waitForSelector('[data-history="strip"]')
  const totals = await p.textContent('[data-history-totals]')
  ok(/2 h 30 min/.test(totals) && !/Example data/.test(await p.textContent('[data-history-of]')), `A live light adds up the time it was on (${totals})`)
  const asked = (await p.evaluate(() => window.__homescape.fakeLiveCalls())).filter((c) => c.domain === 'history')
  ok(asked.every((c) => c.data.hours === 24) && asked.length >= 1, `It asks for one day (${asked.length} reads)`)
  await pick(p, 'light.b')
  await p.waitForTimeout(400)
  ok(/keeps no history/.test(await p.textContent('[data-history-of]')), 'An entity the recorder leaves out says so')
  await p.context().close()
}

/* --- Live camera, from a small local server --- */
async function camera() {
  const shots = await b.newPage({ viewport: { width: 160, height: 90 } })
  const frames = []
  for (const c of ['#c33', '#3c3', '#33c']) {
    await shots.setContent(`<body style="margin:0;background:${c}">`)
    frames.push(await shots.screenshot({ type: 'jpeg' }))
  }
  await shots.close()
  const streams = new Set()
  let asked = 0
  let broken = false
  const server = http.createServer((q, r) => {
    r.setHeader('Access-Control-Allow-Origin', '*')
    if (!q.url.startsWith('/api/camera_proxy_stream/')) return r.setHeader('Content-Type', 'image/jpeg').end(frames[0])
    asked += 1
    if (broken) return r.writeHead(502).end()
    r.writeHead(200, { 'Content-Type': 'multipart/x-mixed-replace; boundary=--frameboundary' })
    let i = 0
    streams.add(r)
    const timer = setInterval(() => {
      const f = frames[i++ % 3]
      r.write(`--frameboundary\r\nContent-Type: image/jpeg\r\nContent-Length: ${f.length}\r\n\r\n`)
      r.write(f)
      r.write('\r\n')
    }, 150)
    r.on('close', () => {
      clearInterval(timer)
      streams.delete(r)
    })
  })
  await new Promise((done) => server.listen(0, done))
  const p = await open({ init: `localStorage.setItem('homescape-connection', JSON.stringify({ mode: 'demo', hassUrl: 'http://localhost:${server.address().port}', token: null }))` })
  const look = async () => {
    await p.evaluate(() => {
      const H = window.__homescape
      const e = H.entity('camera.us_porch')
      H.setEntity({ ...e, attributes: { ...e.attributes, entity_picture: '/api/camera_proxy/camera.us_porch?token=abc' } })
    })
    await pick(p, 'camera.us_porch')
  }
  await look()
  const live = await p.waitForSelector('[data-camera="live"]', { timeout: 8000 }).catch(() => null)
  const el = await p.$('[data-camera]')
  const seen = new Set()
  for (let i = 0; i < 7; i++) {
    seen.add((await el.screenshot()).toString('base64'))
    await p.waitForTimeout(110)
  }
  ok(Boolean(live) && seen.size >= 2 && streams.size === 1, `The camera card shows the live stream (${seen.size} different pictures, ${streams.size} connection)`)
  await p.evaluate(() => window.__homescape.select(null))
  await p.waitForTimeout(500)
  ok(streams.size === 0, 'Closing the card closes the stream')
  broken = true
  const before = asked
  await look()
  await p.waitForTimeout(1200)
  ok((await p.getAttribute('[data-camera]', 'data-camera')) === 'still' && asked - before === 1, 'A camera without a stream keeps its still picture and does not ask again at once')
  await p.context().close()
  server.closeAllConnections()
  server.close()
}

/* --- Warnings --- */
async function warnings() {
  const p = await open()
  const list = () => p.$$eval('[data-warning]', (els) => els.map((e) => e.dataset.warning))
  const set = (id, state, attributes) => p.evaluate(([id, state, attributes]) => {
    const H = window.__homescape
    const e = H.entity(id) ?? { entity_id: id, attributes: {} }
    H.setEntity({ ...e, state, attributes: { ...e.attributes, ...attributes } })
  }, [id, state, attributes])
  ok((await list()).length === 0, 'Nothing to warn about at first')
  await set('binary_sensor.us_laundry_leak', 'on')
  await p.waitForTimeout(300)
  ok((await list()).join() === 'water:binary_sensor.us_laundry_leak' && /Laundry/.test(await p.textContent('[data-warning]')), 'A wet leak sensor is a red strip with its room')
  await p.click('[data-warning-show]')
  await p.waitForTimeout(300)
  ok(await p.evaluate(() => window.__homescape.getState().layout.selection?.type === 'item'), '"Show" selects the sensor')
  await p.evaluate(() => window.__homescape.select(null))
  await p.click('[data-warning-close]')
  await p.waitForTimeout(200)
  const away = await list()
  await set('binary_sensor.us_laundry_leak', 'off')
  await p.waitForTimeout(300)
  await set('binary_sensor.us_laundry_leak', 'on')
  await p.waitForTimeout(300)
  ok(away.length === 0 && (await list()).length === 1, 'Dismissed it stays away while it lasts, and the next leak shows again')
  await set('binary_sensor.us_laundry_leak', 'off')

  await set('binary_sensor.us_living_window', 'on')
  await p.waitForTimeout(200)
  const dry = await list()
  await p.evaluate(() => window.__homescape.weatherPreview('rain'))
  await p.waitForTimeout(400)
  const wet = [(await list()).join(), await p.textContent('#warning-notes').catch(() => '')]
  ok(dry.length === 0 && wet[0] === 'rain' && /Living Room Window/.test(wet[1]), `An open window is a note only while it rains (${dry.join()} | ${wet.join(' | ')})`)
  const battery = (id, name, state) => set(id, state, { friendly_name: name, device_class: 'battery', unit_of_measurement: '%' })
  await battery('sensor.back_door_battery', 'Back Door Sensor Battery', '9')
  await battery('sensor.my_iphone_battery', 'iPhone Battery', '4')
  await battery('sensor.shed_battery', 'Shed Sensor Battery', '60')
  await p.waitForTimeout(300)
  await p.click('[data-warning="battery"] button[aria-expanded]')
  const low = await p.$$eval('[data-warning="battery"] [data-warning-row]', (els) => els.map((e) => e.textContent))
  ok(low.length === 1 && /Back Door.*9%/.test(low[0]), `A low battery is listed; phones and full ones are not (${low.join(' | ')})`)
  await set('binary_sensor.garden_rain', 'on', { friendly_name: 'Garden Rain Sensor', device_class: 'moisture' })
  await p.waitForTimeout(300)
  ok(!(await list()).some((w) => w.startsWith('water')), 'A rain sensor is no water leak')
  await p.click('button[role="tab"][aria-label="Dashboard"]')
  await p.waitForSelector('#dash-notes [data-warning]')
  ok((await p.$$('#dash-notes [data-warning]')).length === 2, 'The Dashboard shows the same notes')
  await p.context().close()
}

/* --- Wall tablet mode --- */
async function tablet() {
  const p = await open({ viewport: { width: 1280, height: 800 }, hasTouch: true })
  const T = (patch) => p.evaluate((patch) => window.__homescape.tablet(patch), patch)
  const state = () => p.evaluate(() => {
    const { selection, mode, levelId } = window.__homescape.getState().layout
    const { lights } = { lights: Object.keys(window.__homescape.getState().layout.layout.levels) }
    const dim = document.querySelector('#tablet-dim')
    return { selection, mode, levelId, lights, dim: dim.dataset.on === '1', dashboard: Boolean(document.querySelector('#dashboard')), idle: window.__homescape.tablet().idle }
  })
  const ground = (await state()).levelId
  ok(!(await T()).on, 'Wall tablet mode is off at first')
  await p.click('#tablet-toggle')
  await p.click('#tablet-on')
  const on = await T()
  ok(on.on && on.minutes === 2 && on.dim && on.level === ground, `Switched on it remembers the open floor (${on.minutes} minutes)`)
  await p.keyboard.press('Escape')
  await p.evaluate(() => {
    const H = window.__homescape
    H.setTheme('night')
    H.tablet({ minutes: 0.05 })
    const { layout } = H.getState()
    layout.setLevel(layout.layout.levels[1].id)
    H.setMode('edit')
    H.select({ type: 'item', id: H.getState().layout.layout.levels[1].items[3].id })
  })
  await p.waitForFunction(() => window.__homescape.tablet().idle, null, { timeout: 8000 })
  await p.waitForTimeout(300)
  const idle = await state()
  ok(idle.mode === 'view' && !idle.selection && idle.levelId === ground && !idle.dashboard, 'Left alone it returns to the home view and to that floor')
  ok(idle.dim, 'At night the screen dims')
  // The waking touch lands on the tab of the Dashboard, which must not open
  const tab = await (await p.$('button[role="tab"][aria-label="Dashboard"]')).boundingBox()
  await p.touchscreen.tap(tab.x + tab.width / 2, tab.y + tab.height / 2)
  await p.waitForTimeout(150)
  const woken = await state()
  await p.waitForTimeout(500)
  await p.touchscreen.tap(tab.x + tab.width / 2, tab.y + tab.height / 2)
  await p.waitForTimeout(400)
  const next = await state()
  ok(!woken.dim && !woken.idle && !woken.dashboard && next.dashboard, `The first touch only wakes the screen; the next one works (dim ${woken.dim}, idle ${woken.idle}, Dashboard ${woken.dashboard} → ${next.dashboard})`)
  await p.evaluate(() => window.__homescape.tablet({ home: 'dashboard' }))
  await p.click('button[role="tab"][aria-label="View"]')
  await p.waitForFunction(() => window.__homescape.tablet().idle, null, { timeout: 8000 })
  await p.waitForTimeout(300)
  ok((await state()).dashboard && (await state()).dim, 'It can return to the Dashboard instead')
  await p.evaluate(() => {
    const H = window.__homescape
    H.setEntity({ ...H.entity('binary_sensor.us_laundry_leak'), state: 'on' })
  })
  await p.waitForTimeout(300)
  ok(!(await state()).dim, 'A water leak lights the screen up')
  await p.reload()
  await p.waitForSelector('body[data-ready="1"]')
  const kept = await T()
  ok(kept.on && kept.home === 'dashboard', 'The mode is remembered on this device')
  await T({ on: false })
  await p.waitForTimeout(3600)
  ok(!(await T()).idle, 'Switched off nothing happens')
  await p.context().close()

  // The bar has room for the button in long languages
  const wide = await Promise.all(
    ['de', 'ru', 'pl'].flatMap((lang) => [1024, 1280].map(async (width) => {
      const q = await open({ viewport: { width, height: 800 }, init: `localStorage.setItem('homescape-lang', '${lang}')` })
      const over = await q.evaluate(() => {
        const r = [...document.querySelectorAll('header button')].filter((x) => x.offsetWidth).map((x) => x.getBoundingClientRect().right)
        return Math.round(Math.max(...r) - innerWidth)
      })
      await q.context().close()
      return [lang, width, over]
    })),
  )
  ok(wide.every(([, , over]) => over <= 0), `The top bar fits its buttons (${wide.map((x) => x.join(' ')).join(', ')})`)
}

/* --- Wall colors and floors --- */
async function finishes() {
  const p = await open()
  const room = () => p.evaluate(() => window.__homescape.getState().layout.layout.levels[0].rooms.find((r) => r.name === 'Family room'))
  const { id } = await room()
  await p.evaluate((id) => {
    window.__homescape.setMode('edit')
    window.__homescape.select({ type: 'room', id })
  }, id)
  await p.click('[data-floor="terrazzo"]')
  await p.click('[data-wall-color="#a9bd9f"]')
  await p.waitForTimeout(300)
  const r = await room()
  ok(r.floor === 'terrazzo' && r.wallColor === '#a9bd9f', `A floor and a wall color are picked on the room's card (${r.floor}, ${r.wallColor})`)
  await p.click('[data-wall-color="white"]')
  ok((await room()).wallColor === undefined, 'White takes the color away')
  await p.evaluate(() => window.__homescape.getState().layout.undo())
  ok((await room()).wallColor === '#a9bd9f', 'Undo brings it back')
  const files = await p.evaluate(async () => {
    const { readPlanFile } = await import('/src/model/planFile.ts')
    const read = (room) => readPlanFile({ version: 1, levels: [{ id: 'l', name: '', rooms: [{ id: 'r', name: 'R', x: 0, z: 0, w: 4, d: 4, areaId: null, ...room }], items: [] }] }).kind
    return [read({ floor: 'herringbone', wallColor: '#7893bd' }), read({ floor: 'wood' }), read({ floor: 'wood', wallColor: 'url(x)' }), read({ floor: 'lava' })]
  })
  ok(files.join() === 'plan,plan,invalid,invalid', `A plan file may carry them; other values are refused (${files.join(', ')})`)
  await p.context().close()
}

/* --- The dimmed tablet draws nothing: everybody finishes what they are doing (a pet's round takes up to a minute), nobody starts anew --- */
async function rest() {
  const p = await open({ viewport: { width: 1024, height: 700 } })
  await p.evaluate(() => {
    window.__homescape.setTheme('night')
    window.__homescape.tablet({ on: true, minutes: 0.05 })
  })
  await p.waitForFunction(() => window.__homescape.tablet().idle, null, { timeout: 8000 })
  const frames = (ms) => p.evaluate(async (ms) => {
    const now = () => window.__homescape.perf().then((x) => x.frames)
    const from = await now()
    await new Promise((r) => setTimeout(r, ms))
    return (await now()) - from
  }, ms)
  const since = Date.now()
  while ((await frames(1500)) > 6 && Date.now() - since < 100_000);
  const settled = Math.round((Date.now() - since) / 1000)
  const drawn = await frames(8000)
  const street = await p.evaluate(() => window.__homescape.street().then((s) => s.cars.length + s.walkers.length + s.kids.length))
  // Awake it is 24 to 60 a second; a state that changes in Home Assistant still draws a frame or two
  ok(drawn <= 40 && !street, `The dimmed home stands still (after ${settled} s; ${drawn} frames in 8 s, ${street} on the street)`)
  await p.evaluate(() => window.__homescape.tablet({ on: false }))
  ok((await frames(3000)) > 40, 'Life goes on when the mode is off')
  await p.context().close()
}

const parts = { cleaning, history, camera, warnings, tablet, rest, finishes }
const only = process.argv.slice(2)
const run = (group) => Promise.all(group.filter((n) => !only.length || only.includes(n)).map((n) => parts[n]().catch((e) => ok(false, `${n} stopped: ${e.message.split('\n')[0]}`))))
// "rest" mostly waits: it runs beside the others
await Promise.all([run(['rest']), run(['cleaning', 'history', 'camera']).then(() => run(['warnings', 'tablet', 'finishes']))])
ok(errors.length === 0, `No page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`)
await b.close()
console.log(failures ? `${failures} checks failed` : 'All checks passed')
process.exit(failures ? 1 : 0)
