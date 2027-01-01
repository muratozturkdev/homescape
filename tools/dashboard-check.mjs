// Dashboard customizing regression test (ui/Dashboard.tsx, model/dashboardLayout.ts): reordering cards (arrows and drag),
// hiding cards, summary tiles and device rows, favorites, reset, saving with the plan and syncing it to Home Assistant
// (fake live source), new rooms after customizing, touch. Run with the dev server open: `npm run check:dashboard`
import { chromium } from 'playwright'

const BASE = process.env.HOMESCAPE_URL ?? 'http://localhost:5190/'
let failures = 0
const ok = (c, m) => {
  if (!c) failures += 1
  console.log(`${c ? 'PASS ' : 'FAIL '} ${m}`)
}
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const errors = []
const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, locale: 'en-US' })
const p = await ctx.newPage()
p.on('pageerror', (e) => errors.push(e.message))
await p.goto(BASE)
await p.waitForSelector('body[data-ready="1"]')
await p.waitForTimeout(1000)

const openDash = async () => {
  await p.click('button[role="tab"][aria-label="Dashboard"]')
  await p.waitForSelector('#dashboard')
  await p.waitForTimeout(700)
}
/** Room cards in their order on the Dashboard (the masonry columns put them in the DOM column by column) */
const rooms = () =>
  p.$$eval('#dashboard [data-dash-room]', (els) =>
    els
      .map((e) => ({ name: e.getAttribute('data-dash-room'), pos: Number(e.closest('[data-dash-pos]')?.getAttribute('data-dash-pos') ?? 0) }))
      .sort((a, b) => a.pos - b.pos)
      .map((x) => x.name),
  )
const dash = () => p.evaluate(() => window.__homescape.getState().layout.layout.dashboard ?? null)
const edit = async (on) => {
  if ((await p.getAttribute('#dash-customize', 'aria-pressed')) !== String(on)) await p.click('#dash-customize')
  await p.waitForTimeout(250)
}
const card = (room) => p.locator(`[data-dash-card]:has([data-dash-room="${room}"])`)

await openDash()
const start = await rooms()
ok(start.length >= 4 && (await p.isVisible('#dash-customize')), `The Dashboard shows the room cards and a Customize button (${start.length} rooms)`)

// --- Customizing: controls step aside, every card gets tools ---
await edit(true)
const inEdit = await p.evaluate(() => ({
  hint: Boolean(document.getElementById('dash-edit-hint')),
  switches: document.querySelectorAll('#dashboard [data-dash-room] [role="switch"]').length,
  grips: document.querySelectorAll('#dashboard [data-dash-grip]').length,
  pins: document.querySelectorAll('#dashboard [data-dash-pin]').length,
}))
ok(inEdit.hint && inEdit.switches === 0 && inEdit.grips >= start.length && inEdit.pins > 0, `Customizing: a hint, no device switches (${inEdit.switches}), a handle on every card (${inEdit.grips}), stars on the rows`)

// --- Arrows: the first room moves one place later ---
await card(start[0]).locator('button[aria-label="Move later"]').first().click()
await p.waitForTimeout(250)
let now = await rooms()
ok(now[0] === start[1] && now[1] === start[0], `"Move later" swaps the first two rooms (${now.slice(0, 2).join(', ')})`)

// --- Drag: the third room (same row, on screen) is dropped on the first one ---
const before = await rooms()
const last = before[2]
const grip = await card(last).locator('[data-dash-grip]').boundingBox()
const target = await card(before[0]).boundingBox()
await p.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
await p.mouse.down()
await p.mouse.move(target.x + 60, target.y + 80, { steps: 12 })
await p.mouse.up()
await p.waitForTimeout(300)
now = await rooms()
ok(now[0] === last && now[1] === before[0], `Dragging a room by its handle onto the first room puts it first (${now.slice(0, 2).join(', ')})`)

// --- Hide a room, a summary tile, a side card and a device row ---
const hideRoom = now[1]
await card(hideRoom).locator('[data-dash-hide]').first().click()
await p.locator('[data-dash-chip="chip:power"] [data-dash-hide]').click()
const sideCard = await p.$eval('#dashboard [data-dash-card^="side:"]', (el) => el.getAttribute('data-dash-card'))
await p.locator(`[data-dash-card="${sideCard}"] [data-dash-hide]`).first().click()
const rowRoom = now[0]
const rowId = await card(rowRoom).locator('[data-dash-row]').first().getAttribute('data-dash-row')
await card(rowRoom).locator('[data-dash-row-hide]').first().click()
await p.waitForTimeout(250)
ok((await p.locator(`[data-dash-card]:has([data-dash-room="${hideRoom}"])`).getAttribute('data-dash-hidden')) === '1', 'While customizing a hidden card stays, dimmed, so it can be shown again')

// --- Favorites: pin two devices; the order changes with the arrows ---
const pinned = []
for (const i of [0, 2]) {
  const row = p.locator(`[data-dash-card]:has([data-dash-room="${now[0]}"]) [data-dash-row]`).nth(i)
  pinned.push(await row.getAttribute('data-dash-row'))
  await row.locator('[data-dash-pin]').click()
}
await p.waitForTimeout(200)
await p.locator('#dash-favorites [data-dash-row]').first().locator('button[aria-label="Move later"]').click()
await p.waitForTimeout(200)
const favOrder = await p.$$eval('#dash-favorites [data-dash-row]', (els) => els.map((e) => e.getAttribute('data-dash-row')))
ok(favOrder.join() === [pinned[1], pinned[0]].join(), `Pinned devices gather in Favorites and can be reordered (${favOrder.join(', ')})`)

// --- Done: hidden things are gone, favorites work like any row ---
await edit(false)
const view = await p.evaluate(([hideRoom, side, row]) => ({
  room: Boolean(document.querySelector(`#dashboard [data-dash-room="${hideRoom}"]`)),
  chip: Boolean(document.querySelector('[data-dash-chip="chip:power"]')),
  side: Boolean(document.querySelector(`[data-dash-card="${side}"]`)) || document.querySelectorAll('#dashboard .glass').length === 0,
  row: [...document.querySelectorAll(`#dashboard [data-dash-room] [data-dash-row="${row}"]`)].length,
  fav: document.querySelectorAll('#dash-favorites [data-dash-row]').length,
}), [hideRoom, sideCard, rowId])
ok(!view.room && !view.chip && view.row === 0, `Done: the hidden room, summary tile and device row are not shown (room ${view.room}, tile ${view.chip}, row ${view.row})`)
ok(view.fav === 2, `Done: the Favorites card shows the pinned devices (${view.fav})`)
const favId = await p.$$eval('#dash-favorites [data-dash-row]', (els) => els.find((e) => e.querySelector('[role="switch"]'))?.getAttribute('data-dash-row') ?? null)
if (favId) {
  const s0 = (await p.evaluate((x) => window.__homescape.entity(x), favId)).state
  await p.click(`#dash-favorites [data-dash-row="${favId}"] [role="switch"]`)
  await p.waitForTimeout(400)
  const s1 = (await p.evaluate((x) => window.__homescape.entity(x), favId)).state
  ok(s0 !== s1, `A switch in Favorites controls the device (${s0} -> ${s1})`)
} else ok(true, 'Favorites hold no switchable device (control check skipped)')

// --- Saved with the plan: survives a reload ---
const saved = await dash()
await p.reload()
await p.waitForSelector('body[data-ready="1"]')
await p.waitForTimeout(800)
await openDash()
const after = await rooms()
ok(JSON.stringify(await dash()) === JSON.stringify(saved) && after[0] === last && !after.includes(hideRoom), `The layout is saved with the plan and comes back after a reload (${after.slice(0, 2).join(', ')})`)

// --- A room drawn after customizing still shows up ---
await p.evaluate(() => window.__homescape.getState().layout.addRoom({ name: 'New study', x: 40, z: 40, w: 3, d: 3, floor: 'wood', areaId: null }))
await p.waitForTimeout(400)
ok((await rooms()).includes('New study'), 'A room added after customizing appears on the Dashboard (new things are never hidden by a saved layout)')

// --- Syncs like the plan (fake live Home Assistant) ---
await p.evaluate(() => window.__homescape.fakeLive())
await p.waitForTimeout(800)
await edit(true)
await card(after[0]).locator('button[aria-label="Move later"]').first().click()
await p.waitForTimeout(1900)
const remote = await p.evaluate(() => window.__homescape.fakeRemote())
ok(Boolean(remote?.homes?.[0]?.layout?.dashboard?.order?.length), 'The Dashboard layout is stored in Home Assistant with the plan')

// --- Reset: back to the default arrangement ---
await p.click('#dash-reset')
await p.click('#dash-reset')
await p.waitForTimeout(300)
await edit(false)
const reset = await p.evaluate(() => ({ dash: window.__homescape.getState().layout.layout.dashboard ?? null, fav: Boolean(document.getElementById('dash-favorites')), chip: Boolean(document.querySelector('[data-dash-chip="chip:power"]')) }))
ok(reset.dash === null && !reset.fav && reset.chip, `"Reset layout" (two clicks) restores the default: nothing hidden, no favorites (${JSON.stringify(reset.dash)})`)
await p.screenshot({ path: 'shots/dashboard-customize.png' })

// --- Touch: the tools are tappable on a phone ---
{
  const t = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'en-US' })
  const q = await t.newPage()
  q.on('pageerror', (e) => errors.push(e.message))
  await q.goto(BASE)
  await q.waitForSelector('body[data-ready="1"]')
  await q.waitForTimeout(800)
  await q.tap('button[role="tab"][aria-label="Dashboard"]')
  await q.waitForSelector('#dashboard')
  await q.tap('#dash-customize')
  await q.waitForTimeout(300)
  const size = await q.$eval('[data-dash-pin]', (el) => el.getBoundingClientRect().width)
  await q.locator('[data-dash-pin]').first().tap()
  await q.waitForTimeout(300)
  const fav = await q.evaluate(() => window.__homescape.getState().layout.layout.dashboard?.favorites?.length ?? 0)
  const over = await q.evaluate(() => document.getElementById('dashboard').scrollWidth - document.getElementById('dashboard').clientWidth)
  ok(size >= 40 && fav === 1 && over <= 0, `On a phone the tools are finger-sized (${size} px), a tap pins a device, nothing overflows sideways (${over})`)
  await t.close()
}

// --- Devices that are not part of the home (GitHub issue #29): left out one by one in the side cards, and with them of the
// summary tiles; what Home Assistant hides is not listed at all ---
{
  const c = await b.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'en-US' })
  const q = await c.newPage()
  q.setDefaultTimeout(8000)
  const pageErrors = []
  q.on('pageerror', (e) => pageErrors.push(e.message))
  await q.goto(BASE)
  await q.waitForSelector('body[data-ready="1"]')
  await q.waitForTimeout(800)
  await q.evaluate(() => {
    const set = (entity_id, state, attributes) => window.__homescape.setEntity({ entity_id, state, attributes })
    set('lock.parents', 'locked', { friendly_name: "Parents' lock" })
    set('lock.shed', 'locked', { friendly_name: 'Shed lock' })
    set('sensor.server_power', '4000', { friendly_name: 'Server power', device_class: 'power', unit_of_measurement: 'W' })
    set('binary_sensor.parents_door', 'on', { friendly_name: "Parents' door", device_class: 'door' })
    set('switch.server', 'on', { friendly_name: 'Server' })
  })
  await q.click('button[role="tab"][aria-label="Dashboard"]')
  await q.waitForSelector('#dashboard')
  await q.waitForTimeout(500)
  // By title: cards carry their key only while customizing
  const TITLE = { locks: /^Locks/, energy: /^Energy/, unplaced: /^Devices not in the plan/ }
  const card = (k) => q.locator('#dashboard section').filter({ hasText: TITLE[k] })
  const rows = (k) => card(k).locator('[data-dash-row]').evaluateAll((els) => els.map((e) => e.getAttribute('data-dash-row')))
  const tile = async (k) => (await q.locator(`[data-dash-chip="chip:${k}"]`).innerText()).split('\n').pop()
  const customize = async () => {
    await q.click('#dash-customize')
    await q.waitForTimeout(250)
  }
  const others = card('unplaced').locator('button[aria-expanded]')
  if ((await others.getAttribute('aria-expanded')) === 'false') await others.click()
  const start = { locks: await rows('locks'), energy: await rows('energy'), others: await rows('unplaced'), power: await tile('power'), doors: await tile('openings') }
  await customize()
  const hide = (k, id) => card(k).locator(`[data-dash-row="${id}"] [data-dash-row-hide]`).click()
  await hide('locks', 'lock.parents')
  await hide('energy', 'sensor.server_power')
  await hide('unplaced', 'switch.server')
  await hide('unplaced', 'binary_sensor.parents_door')
  await q.waitForTimeout(250)
  const editing = await rows('locks')
  await q.screenshot({ path: 'shots/dashboard-left-out.png' })
  ok(editing.join() === start.locks.join() && start.locks.includes('lock.parents'), `While customizing a device left out keeps its place, so it can be shown again (${editing.join(', ')})`)
  await customize()
  const now = { locks: await rows('locks'), energy: await rows('energy'), others: await rows('unplaced'), power: await tile('power'), doors: await tile('openings') }
  const gone = (list, id) => start[list].includes(id) && !now[list].includes(id)
  ok(gone('locks', 'lock.parents') && now.locks.includes('lock.shed') && gone('energy', 'sensor.server_power') && gone('others', 'switch.server') && !now.others.includes('lock.parents'),
    `Done: the devices left out are in no side card, the others stay (locks ${now.locks.join(', ')}; energy ${now.energy.length}; not in the plan ${start.others.length} -> ${now.others.length})`)
  ok(/^[4-9]/.test(start.power) && !/^[4-9][.,]\d+ kW/.test(now.power) && Number(start.doors) - (Number(now.doors) || 0) === 1, `The summary tiles leave them out too (power ${start.power} -> ${now.power}, open doors ${start.doors} -> ${now.doors})`)
  await q.reload()
  await q.waitForSelector('body[data-ready="1"]')
  const kept = await q.evaluate(() => window.__homescape.getState().layout.layout.dashboard?.leftOut ?? [])
  ok(kept.length === 4 && kept.includes('lock.parents'), `The list is saved with the plan (${kept.join(', ')})`)
  // Hidden in Home Assistant: not listed, unless it is in the plan
  const lamp = async (hidden) => {
    await q.evaluate((h) => window.__homescape.fakeLive([], h), hidden)
    await q.waitForTimeout(500)
    if (!(await q.$('#dashboard'))) await q.click('button[role="tab"][aria-label="Dashboard"]')
    await q.waitForTimeout(500)
    if (!(await card('unplaced').count())) return false
    if ((await others.getAttribute('aria-expanded')) === 'false') await others.click()
    return (await rows('unplaced')).includes('light.real_lamp')
  }
  const visible = await lamp([])
  const hidden = await lamp(['light.real_lamp'])
  ok(visible && !hidden, `An entity hidden in Home Assistant is not on the Dashboard (visible ${visible}, hidden ${hidden})`)
  ok(!pageErrors.length, `No page errors while leaving devices out${pageErrors.length ? `: ${pageErrors.join(' | ')}` : ''}`)
  await c.close()
}

// --- Sensors of a room (GitHub issue #33): the area's sensor in Home Assistant, no plug or fridge temperatures, picked by hand ---
{
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
  const q = await c.newPage()
  const pageErrors = []
  q.on('pageerror', (e) => pageErrors.push(e.message))
  await q.goto(BASE)
  await q.waitForSelector('body[data-ready="1"]')
  await q.evaluate(async () => {
    const at = new Date().toISOString()
    const sensor = (id, dc, state, name) => ({ entity_id: id, state, last_changed: at, attributes: { device_class: dc, friendly_name: name, unit_of_measurement: dc === 'humidity' ? '%' : '°C' } })
    const motion = (id, name) => ({ entity_id: id, state: 'on', last_changed: at, attributes: { device_class: 'motion', friendly_name: name } })
    const entities = [
      sensor('sensor.lab_air', 'temperature', '22', 'Lab air'), sensor('sensor.lab_shelf', 'temperature', '24', 'Lab shelf'), sensor('sensor.lab_plug', 'temperature', '41', 'Lab plug'), sensor('sensor.lab_fridge', 'temperature', '4', 'Lab fridge'),
      sensor('sensor.lab_humidity', 'humidity', '45', 'Lab humidity'), motion('binary_sensor.lab_motion', 'Lab motion'),
      sensor('sensor.den_air', 'temperature', '20', 'Den air'), sensor('sensor.den_window', 'temperature', '9', 'Den window'),
    ]
    const H = window.__homescape
    const layout = JSON.parse(JSON.stringify(H.getState().layout.layout))
    layout.levels[0].rooms.push({ id: 'lab', name: 'Lab', x: 40, z: 40, w: 4, d: 4, floor: 'wood', areaId: 'lab' }, { id: 'den', name: 'Den', x: 50, z: 40, w: 4, d: 4, floor: 'wood', areaId: 'den' })
    layout.levels[0].items.push({ id: 'lab-fridge', kind: 'fridge', x: 41, z: 41, rot: 0, entityId: 'sensor.lab_fridge' })
    H.getState().layout.setLayout(layout)
    await H.fakeLive([{ area_id: 'lab', name: 'Lab' }, { area_id: 'den', name: 'Den', temperature_entity_id: 'sensor.den_air' }], [], {
      entities,
      entityArea: Object.fromEntries(entities.map((e) => [e.entity_id, e.entity_id.includes('lab_') ? 'lab' : 'den'])),
      skip: ['sensor.lab_plug'],
    })
  })
  await q.waitForTimeout(500)
  /** Temperature the room shows (as the room bar does) and whether its motion brings someone */
  const room = (id) =>
    q.evaluate(async (id) => {
      const s = await import('/src/model/roomSensors.ts')
      const { entities, registry } = (await import('/src/ha/store.ts')).useHa.getState()
      const level = window.__homescape.getState().layout.layout.levels[0]
      const r = level.rooms.find((x) => x.id === id)
      const read = (k) => s.roomReading(level, r, entities, registry, k)
      return { temp: read('temperature'), hum: read('humidity'), motion: (await import('/src/model/people.ts')).activeRooms(level, entities, registry, Date.now()).includes(id), picked: r.sensors ?? null }
    }, id)
  const lab = await room('lab')
  ok(lab.temp === 23 && lab.hum === 45 && lab.motion, `A smart plug's inside (diagnostic) and a fridge do not count for the room (${lab.temp}°, ${lab.hum}%)`)
  const den = await room('den')
  ok(den.temp === 20, `The sensor set for the area in Home Assistant is the room's only one (${den.temp}°)`)

  const pick = async (id) => {
    await q.evaluate((id) => (window.__homescape.setMode('edit'), window.__homescape.select({ type: 'room', id })), id)
    await q.waitForSelector('[data-room-sensors]')
  }
  const rows = () => q.$$eval('[data-sensor]', (els) => els.map((e) => `${e.dataset.sensor.split('.')[1]}:${e.getAttribute('aria-checked') === 'true' ? 1 : 0}`).join(' '))
  await pick('lab')
  const listed = await rows()
  ok(listed === 'lab_air:1 lab_fridge:0 lab_plug:0 lab_shelf:1 lab_humidity:1 lab_motion:1' && !(await q.$('#sensors-auto')), `The room's sensors are listed with the ones that count (${listed})`)
  await q.locator('[data-room-sensors]').scrollIntoViewIfNeeded()
  await q.screenshot({ path: 'shots/room-sensors.png' })
  await q.click('[data-sensor="sensor.lab_shelf"]')
  await q.click('[data-sensor="binary_sensor.lab_motion"]')
  const off = await room('lab')
  ok(off.temp === 22 && !off.motion && off.hum === 45 && off.picked.temperature.join() === 'sensor.lab_air' && off.picked.presence.length === 0 && !off.picked.humidity, `Switched off by hand: the temperature sensor and the motion sensor no longer count (${JSON.stringify(off.picked)})`)
  const bar = await q.evaluate(() => (window.__homescape.setMode('view'), new Promise((r) => setTimeout(() => r([...document.querySelectorAll('button')].map((b) => b.textContent).filter((t) => /^Lab/.test(t ?? ''))), 500))))
  ok(bar.some((t) => /22[.,]0/.test(t)), `The room shows it (${bar.join(' | ')})`)
  await q.click('button[role="tab"][aria-label="Dashboard"]')
  await q.waitForSelector('[data-dash-room="Lab"]')
  const card = await q.textContent('[data-dash-room="Lab"]')
  ok(/22[.,]0°/.test(card), 'The Dashboard card shows the same temperature')
  await q.click('button[role="tab"][aria-label="Edit"]')
  await pick('lab')
  await q.click('#sensors-auto')
  const back = await room('lab')
  ok(back.temp === 23 && back.motion && back.picked === null && !(await q.$('#sensors-auto')), 'Back to automatic: the choice is gone')
  await q.click('[data-sensor="sensor.lab_shelf"]')
  await q.click('[data-sensor="sensor.lab_shelf"]')
  ok((await room('lab')).picked === null, 'Switching a sensor off and on again is automatic too')
  await q.click('[data-sensor="sensor.lab_plug"]')
  await q.selectOption('#area-lab', 'den')
  const moved = await room('lab')
  ok(moved.picked === null && moved.temp === 20, `Linking another area drops the choice made for the old one (${moved.temp}°)`)
  await pick('den')
  const hint = await q.textContent('[data-room-sensors]')
  await q.click('[data-sensor="sensor.den_window"]')
  ok(/Home Assistant has a sensor set/.test(hint) && (await room('den')).temp === 14.5, 'The sensor from Home Assistant is explained, and can be changed here')
  ok(!pageErrors.length, `No page errors while picking sensors${pageErrors.length ? `: ${pageErrors.join(' | ')}` : ''}`)
  await c.close()
}

// --- People who are away (GitHub issue #33): zone and distance on the home card and the Dashboard ---
{
  const c = await b.newContext({ viewport: { width: 1180, height: 820 }, locale: 'en-GB' })
  const q = await c.newPage()
  const pageErrors = []
  q.on('pageerror', (e) => pageErrors.push(e.message))
  await q.goto(BASE)
  await q.waitForSelector('body[data-ready="1"]')
  const put = (id, state, attributes) => q.evaluate((e) => window.__homescape.setEntity(e), { entity_id: id, state, attributes })
  const list = () => q.$$eval('[data-away]', (els) => els.map((e) => [...e.querySelectorAll('span')].map((s) => s.textContent).filter(Boolean).join(' / ')))
  const none = await q.$('#away-people')
  // Greenwich; one degree of latitude is 111.2 km
  await put('zone.home', '0', { friendly_name: 'Home', latitude: 51.4779, longitude: 0 })
  await put('person.ada', 'home', { friendly_name: 'Ada', latitude: 51.478, longitude: 0 })
  await q.waitForTimeout(300)
  ok(!none && !(await q.$('#away-people')), 'With everyone at home the home card has no list of people')
  await put('person.ben', 'Work', { friendly_name: 'Ben', latitude: 51.5067, longitude: 0 })
  await put('person.cleo', 'not_home', { friendly_name: 'Cleo', latitude: 52.4779, longitude: 0 })
  await put('person.dan', 'not_home', { friendly_name: 'Dan' })
  await put('person.eve', 'unknown', { friendly_name: 'Eve' })
  await q.waitForTimeout(400)
  const away = await list()
  ok(away.join(' | ') === 'Ben / Work / 3.2 km | Cleo / Away / 111 km | Dan / Away', `The home card lists who is away: zone and distance, the nearest first, no distance without a location (${away.join(' | ')})`)
  await q.screenshot({ path: 'shots/away-people.png' })
  const text = await q.evaluate(async () => {
    const { formatDistance: f } = await import('/src/model/units.ts')
    return [f(84, 'metric'), f(994, 'metric'), f(996, 'metric'), f(9960, 'metric'), f(100, 'imperial'), f(5150, 'imperial')].join(', ')
  })
  ok(text === '80 m, 990 m, 1 km, 10 km, 330 ft, 3.2 mi', `Distances are rounded to what matters (${text})`)
  await q.click('button[role="tab"][aria-label="Dashboard"]')
  await q.waitForSelector('[data-dash-row="person.ben"]')
  const row = async (id) => (await q.locator(`[data-dash-row="${id}"]`).innerText()).replace(/\s*\n\s*/g, ' / ')
  const people = [await row('person.ada'), await row('person.ben')]
  ok(people.join(' | ') === 'Ada / At home / At home | Ben / Work / 3.2 km', `The Dashboard shows the distance next to the person (${people.join(' | ')})`)
  await q.click('#dash-customize')
  await q.locator('[data-dash-row="person.cleo"] [data-dash-row-hide]').click()
  await q.click('#dash-customize')
  await q.click('button[role="tab"][aria-label="View"]')
  await q.waitForTimeout(500)
  ok((await list()).length === 2 && !(await q.$('[data-away="person.cleo"]')), 'Someone left out of the Dashboard is not on the home card either')

  // Pictures: only from Home Assistant itself, the icon otherwise
  const outside = []
  q.on('request', (r) => new URL(r.url()).origin !== new URL(BASE).origin && /^https?:/.test(r.url()) && outside.push(r.url()))
  const before = await q.$$eval('[data-away] svg', (els) => els.length)
  await put('person.ben', 'Work', { friendly_name: 'Ben', latitude: 51.5067, longitude: 0, entity_picture: '/icon-192.png' })
  await put('person.dan', 'not_home', { friendly_name: 'Dan', entity_picture: '/missing.png' })
  await put('person.fay', 'not_home', { friendly_name: 'Fay', entity_picture: 'https://pictures.example/fay.png' })
  await q.waitForTimeout(900)
  const faces = await q.$$eval('[data-away]', (els) =>
    els.map((e) => {
      const img = e.querySelector('img')
      return `${e.getAttribute('data-away')} ${img ? (img.naturalWidth > 0 ? 'picture' : 'broken') : e.querySelector('svg') ? 'icon' : 'nothing'}`
    }),
  )
  ok(before === 2 && faces.join(', ') === 'person.ben picture, person.dan icon, person.fay icon', `A person's picture from Home Assistant is shown, the icon without one that loads (${faces.join(', ')})`)
  ok(!outside.length, `A picture from another address is not loaded${outside.length ? `: ${outside.join(', ')}` : ''}`)
  const sizes = await q.$$eval('[data-away]', (els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().height)))])
  ok(sizes.length === 1, `Rows with and without a picture are equally high (${sizes.join(', ')} px)`)
  await q.screenshot({ path: 'shots/away-pictures.png' })
  await q.click('button[role="tab"][aria-label="Dashboard"]')
  await q.waitForSelector('[data-dash-row="person.ben"] img[data-person-picture]')
  ok(!(await q.$('[data-dash-row="person.fay"] img')) && !(await q.$('[data-dash-row="person.ada"] img')), 'The Dashboard shows the picture next to the person too, and the icon for the others')
  await q.locator('[data-dash-row="person.ben"]').scrollIntoViewIfNeeded()
  await q.waitForTimeout(800)
  await q.screenshot({ path: 'shots/away-pictures-dashboard.png' })
  ok(!pageErrors.length, `No page errors with people away${pageErrors.length ? `: ${pageErrors.join(' | ')}` : ''}`)
  await c.close()
}

// --- The order of the rooms (GitHub issue #33): the home card and the room bar follow the room cards of the Dashboard ---
{
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
  const q = await c.newPage()
  const pageErrors = []
  q.on('pageerror', (e) => pageErrors.push(e.message))
  await q.goto(BASE)
  await q.waitForSelector('[data-live-room]')
  const live = () => q.$$eval('[data-live-room]', (els) => els.map((e) => e.getAttribute('data-live-room')))
  const bar = () => q.$$eval('[data-wheel-row="rooms"] button span.font-semibold', (els) => els.map((e) => e.textContent))
  const drawn = await q.evaluate(() => window.__homescape.getState().layout.layout.levels[0].rooms.map((r) => r.name))
  const first = await live()
  ok(first.length >= 4 && first.join() === (await bar()).join() && first.join() === drawn.filter((n) => first.includes(n)).join(), `Until the Dashboard is arranged, rooms are listed as they were drawn (${first.join(', ')})`)
  await q.click('button[role="tab"][aria-label="Dashboard"]')
  await q.waitForSelector('#dash-customize')
  await q.click('#dash-customize')
  const cards = () =>
    q.$$eval('#dashboard [data-dash-room]', (els) =>
      els
        .map((e) => ({ name: e.getAttribute('data-dash-room'), pos: Number(e.closest('[data-dash-pos]').getAttribute('data-dash-pos')) }))
        .sort((x, y) => x.pos - y.pos)
        .map((x) => x.name),
    )
  const card = (room) => q.locator(`[data-dash-card]:has([data-dash-room="${room}"])`)
  const moved = (await cards())[0]
  await card(moved).locator('button[aria-label="Move later"]').first().click()
  await card(moved).locator('button[aria-label="Move later"]').first().click()
  await q.waitForTimeout(200)
  const arranged = await cards()
  await card(arranged[0]).locator('[data-dash-hide]').first().click()
  await q.click('#dash-customize')
  await q.click('button[role="tab"][aria-label="View"]')
  await q.waitForSelector('[data-live-room]')
  const after = await live()
  const same = after.filter((n) => arranged.includes(n)).join() === arranged.join()
  ok(arranged[2] === moved && same && after.length === first.length, `The home card lists the rooms like the Dashboard, and a room hidden there stays in the list (${after.join(', ')})`)
  ok((await bar()).join() === after.join(), 'The room bar has the same order')
  await q.waitForTimeout(800)
  await q.screenshot({ path: 'shots/room-order.png' })
  await q.reload()
  await q.waitForSelector('[data-live-room]')
  ok((await live()).join() === after.join(), 'The order is still there after a reload')
  ok(!pageErrors.length, `No page errors while arranging rooms${pageErrors.length ? `: ${pageErrors.join(' | ')}` : ''}`)
  await c.close()
}

// --- The device list of a room (GitHub issue #33): each device once, and what is hidden on its card is hidden there too ---
{
  const c = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: 'en-US' })
  const q = await c.newPage()
  const pageErrors = []
  q.on('pageerror', (e) => pageErrors.push(e.message))
  await q.goto(BASE)
  await q.waitForSelector('body[data-ready="1"]')
  await q.evaluate(() => {
    const H = window.__homescape
    const put = (id, state, name) => H.setEntity({ entity_id: id, state, attributes: { friendly_name: name } })
    put('light.hall', 'on', 'Hall light')
    put('light.mirror', 'off', 'Mirror light')
    put('media_player.hall_tv', 'off', 'Hall TV')
    put('light.tv_strip', 'off', 'TV strip')
    const layout = JSON.parse(JSON.stringify(H.getState().layout.layout))
    layout.levels[0].rooms.push({ id: 'hall', name: 'Hall', x: 40, z: 40, w: 6, d: 4, floor: 'wood' })
    const item = (id, kind, x, more) => layout.levels[0].items.push({ id, kind, x, z: 41, rot: 0, ...more })
    item('h-pic', 'painting', 40.5, { entityId: 'light.hall' })
    for (const n of [1, 2, 3, 4]) item(`h-spot${n}`, 'downlight', 40.5 + n, { entityId: 'light.hall' })
    item('h-mirror', 'wallLight', 45.5, { entityId: 'light.mirror' })
    item('h-tv', 'tv', 42, { entityId: 'media_player.hall_tv', extras: ['light.tv_strip'] })
    H.getState().layout.setLayout(layout)
  })
  const open = async () => {
    await q.click('button[role="tab"][aria-label="View"]')
    await q.evaluate(() => window.__homescape.select({ type: 'room', id: 'hall' }))
    await q.waitForSelector('#room-walk')
    await q.waitForTimeout(300)
    return q.$$eval('[data-room-device]', (els) => els.map((e) => e.querySelector('.truncate').textContent).join(', '))
  }
  const list = await open()
  ok(list === 'Hall light, Mirror light, Hall TV', `A light placed four times is one row in the room's list, under its own name (${list})`)
  await q.screenshot({ path: 'shots/room-devices.png' })
  await q.click('[data-room-device="light.hall"] button[aria-label="Turn on or off"]')
  await q.waitForTimeout(400)
  const after = await q.evaluate(async () => (await import('/src/ha/store.ts')).useHa.getState().entities['light.hall'].state)
  ok(after === 'off', `Its button still switches the light (${after})`)
  const card = async (id) => {
    await q.click('button[role="tab"][aria-label="Dashboard"]')
    await q.click('#dash-customize')
    await q.locator(`[data-dash-room="Hall"] [data-dash-row="${id}"] [data-dash-row-hide]`).click()
    await q.click('#dash-customize')
  }
  await card('light.mirror')
  const hid = await open()
  ok(hid === 'Hall light, Hall TV', `A device hidden on the room's card is not in the list either (${hid})`)
  await card('light.mirror')
  const back = await open()
  ok(back === list, `Shown again on the card, it is back in the list (${back})`)
  await card('light.hall')
  const gone = await open()
  const spots = await q.evaluate(() => window.__homescape.getState().layout.layout.levels[0].items.filter((i) => i.entityId === 'light.hall').length)
  ok(gone === 'Mirror light, Hall TV' && spots === 5, `Hiding the light placed several times hides its one row; the items stay in the plan (${gone}; ${spots} items)`)
  ok(!pageErrors.length, `No page errors with the room's list${pageErrors.length ? `: ${pageErrors.join(' | ')}` : ''}`)
  await c.close()
}

ok(errors.length === 0, `No page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`)
await b.close()
console.log(failures ? `${failures} checks failed` : 'All checks passed')
process.exit(failures ? 1 : 0)
