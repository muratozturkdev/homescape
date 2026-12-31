// Home plan sync regression test (user request, 9 Oct 2026: "the same home does not show on the iPad, I need to see it like
// on the PC; if the home is connected to Home Assistant, that data should drive it"; ha/planSync.ts). The fake live source
// (dev/fakeLive.ts) imitates HA's user storage inside the page; each context is a separate device. Never connects to a real HA.
// Run with the dev server open: `npm run check:sync`
import { chromium } from 'playwright'

const BASE = process.env.HOMESCAPE_URL ?? 'http://localhost:5190/'

let failures = 0
const ok = (c, m) => {
  if (!c) failures += 1
  console.log(`${c ? 'PASS ' : 'FAIL '} ${m}`)
}
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const errors = []
/** New device: a separate browser context (its own local storage) */
const device = async () => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 820 }, locale: 'en-US' })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(BASE)
  await p.waitForSelector('body[data-ready="1"]')
  await p.waitForTimeout(800)
  return p
}
const H = (p, fn, ...a) => p.evaluate(([f, args]) => window.__homescape[f](...args), [fn, a])
const live = (p) => H(p, 'fakeLive')
const remote = (p) => H(p, 'fakeRemote')
const put = (p, v) => p.evaluate((v) => window.__homescape.fakeRemote(v), v)
const sync = (p) => H(p, 'sync')
const rooms = (p) => p.evaluate(() => window.__homescape.getState().layout.layout.levels[0].rooms.map((r) => r.name))
const toast = (p) => p.evaluate(() => document.querySelector('p.glass[role="status"]')?.textContent ?? '')
const addRoom = (p, name, x) => p.evaluate(([name, x]) => window.__homescape.getState().layout.addRoom({ name, x, z: 40, w: 2, d: 2, floor: 'wood', areaId: null }), [name, x])
const remoteRooms = (r) => r?.homes?.[0]?.layout?.levels?.[0]?.rooms?.map((x) => x.name) ?? []

// --- A: no sync on the demo connection; on live, a fresh plan is not written while HA is empty ---
const A = await device()
ok((await sync(A)).status === 'off', 'Sync is off on the demo connection')
await live(A)
await A.waitForTimeout(700)
let s = await sync(A)
ok(s.status === 'waiting' && (await remote(A)) === null, `A fresh plan (not hand-edited) is not written to HA while HA is empty, it waits (${s.status})`)
await A.click('#home-switcher')
const waitingText = await A.isVisible('text=No home plan is stored in Home Assistant yet')
await A.keyboard.press('Escape')
ok(waitingText, 'The home menu says no plan is stored in HA')

// --- Hand-editing on A: written to HA ---
await addRoom(A, 'Pantry A', 20)
await A.waitForTimeout(1700)
let r = await remote(A)
s = await sync(A)
const saved = await toast(A)
ok(s.status === 'synced' && r?.homes?.length === 1 && remoteRooms(r).includes('Pantry A') && r.device === s.meta.device, `A hand-edited plan is saved to HA (${r?.homes?.length} home, ${remoteRooms(r).length} rooms)`)
ok(/saved/.test(saved), `Notice on the first save: "${saved}"`)

// --- Another device writes to HA: A picks it up right away ---
const other = JSON.parse(JSON.stringify(r))
other.device = 'other-device'
other.updatedAt = new Date(Date.now() + 1000).toISOString()
other.homes[0].layout.levels[0].rooms[0].name = 'Remote Living Room'
await put(A, other)
await A.waitForTimeout(500)
s = await sync(A)
ok((await rooms(A))[0] === 'Remote Living Room' && s.meta.base === other.updatedAt, `A change another device wrote to HA arrives right away (${(await rooms(A))[0]})`)

// --- A edits again: HA is updated ---
await A.evaluate(() => {
  const st = window.__homescape.getState().layout
  st.updateRoom(st.layout.levels[0].rooms[1].id, { name: 'A Kitchen' })
})
await A.waitForTimeout(1700)
r = await remote(A)
ok(remoteRooms(r)[1] === 'A Kitchen' && r.device === (await sync(A)).meta.device, 'The next edit on this device goes to HA too')

// --- The sample home is not synced; switching homes does not count as an edit ---
const edited0 = (await sync(A)).meta.editedAt
const usId = await H(A, 'loadDemo', 'american')
await A.waitForTimeout(2500)
await A.evaluate(() => {
  const st = window.__homescape.getState().layout
  st.switchHome(st.homes.find((h) => h.name === 'My home').id)
})
await A.waitForTimeout(1800)
r = await remote(A)
s = await sync(A)
ok(Boolean(usId) && r.homes.map((h) => h.name).join() === 'My home' && s.meta.editedAt === edited0, `The sample home is not written to HA (in HA: ${r.homes.map((h) => h.name).join(', ')}), switching homes does not count as an edit`)

// --- B: fresh device, HA has a plan: takes it ---
const B = await device()
await put(B, r)
const before = (await rooms(B)).length
await live(B)
await B.waitForTimeout(900)
const bRooms = await rooms(B)
const got = await toast(B)
ok(bRooms.length === remoteRooms(r).length && bRooms[0] === 'Remote Living Room' && (await sync(B)).status === 'synced', `A new device (like an iPad) takes the plan in HA (${before} -> ${bRooms.length} rooms)`)
ok(/loaded/.test(got) && !(await B.evaluate(() => localStorage.getItem('homescape-sync-backup'))), `Notice: "${got}"; no backup is kept of the fresh plan`)

// --- C: hand-edited plan that was never synced, HA has a different plan: asks; picks the one in HA ---
const C = await device()
await addRoom(C, 'C Room', 30)
await C.waitForTimeout(1700)
await put(C, r)
await live(C)
await C.waitForSelector('#sync-prompt', { timeout: 3000 }).catch(() => null)
const asked = await C.isVisible('#sync-prompt')
ok(asked && (await remote(C)).updatedAt === r.updatedAt, 'If the edited plan on this device differs from the one in HA, it asks; nothing is written to HA')
if (asked) await C.click('#sync-use-remote')
await C.waitForTimeout(400)
const backup = await C.evaluate(() => JSON.parse(localStorage.getItem('homescape-sync-backup') ?? '[]')[0])
ok(!(await C.isVisible('#sync-prompt')) && !(await rooms(C)).includes('C Room') && backup?.homes?.[0]?.layout?.levels?.[0]?.rooms?.some((x) => x.name === 'C Room'), '"Use the one in Home Assistant": the HA plan arrives, the plan on this device is backed up')

// --- D: same question, saves the one on this device ---
const D = await device()
await addRoom(D, 'D Room', 32)
await D.waitForTimeout(1700)
await put(D, r)
await live(D)
await D.waitForSelector('#sync-prompt', { timeout: 3000 }).catch(() => null)
if (await D.isVisible('#sync-prompt')) await D.click('#sync-use-local')
await D.waitForTimeout(600)
const rd = await remote(D)
ok(remoteRooms(rd).includes('D Room') && rd.device === (await sync(D)).meta.device, '"Save the one on this device": the plan in HA is replaced by this device\'s')

// --- Settings (GitHub issue #33, ha/settingsSync.ts): Home Assistant keeps the latest choices as defaults of new browsers ---
const SETTINGS = 'homescape-settings'
const settings = (p) => H(p, 'fakeData', SETTINGS)
const own = (p, k) => p.evaluate((k) => localStorage.getItem(`homescape-${k}`), k)
/** Changes settings like the buttons do: [store, setter, ...arguments] */
const choose = (p, ...calls) =>
  p.evaluate(async (calls) => {
    const stores = { view: (await import('/src/scene/camera.ts')).useView, sound: (await import('/src/audio/engine.ts')).useSound, units: (await import('/src/model/units.ts')).useUnitSettings, weather: (await import('/src/ha/weather.ts')).useWeatherPref }
    for (const [store, fn, ...args] of calls) stores[store].getState()[fn](...args)
  }, calls)
const chosen = (p) =>
  p.evaluate(async () => {
    const v = (await import('/src/scene/camera.ts')).useView.getState()
    const s = (await import('/src/audio/engine.ts')).useSound.getState()
    return { people: v.people, roof: v.roof, labels: v.labels, lite: v.lite, roofStyle: v.roofStyle, residents: v.residents, sound: s.on, volume: s.volume, units: (await import('/src/model/units.ts')).useUnitSettings.getState().choice, weather: (await import('/src/ha/weather.ts')).useWeatherPref.getState().entity }
  })

const E = await device()
await choose(E, ['view', 'setPeople', false], ['view', 'setRoof', 'off'], ['view', 'setRoofStyle', 'home-1', 'concrete'], ['view', 'setLite', true], ['view', 'setResidents', 3], ['sound', 'setOn', false], ['units', 'setChoice', 'imperial'], ['weather', 'setEntity', 'weather.garden'])
await E.waitForTimeout(1200)
const inDemo = await settings(E)
await live(E)
await E.waitForTimeout(600)
let kept = (await settings(E))?.values ?? {}
ok(inDemo === null && kept['homescape-people'] === '0' && kept['homescape-roof-v2'] === 'off' && kept['homescape-units'] === 'imperial' && kept['homescape-weather-entity'] === 'weather.garden' && !('homescape-lite' in kept),
  `Settings chosen here are saved to HA once connected, nothing on the demo connection; lite mode stays on the device (${Object.keys(kept).length} settings)`)
await choose(E, ['view', 'setLabels', false], ['weather', 'setEntity', null])
await E.waitForTimeout(1300)
kept = (await settings(E)).values
ok(kept['homescape-labels'] === '0' && kept['homescape-weather-entity'] === '', 'A setting changed while connected reaches HA')

const F = await device()
await F.evaluate(([k, v]) => window.__homescape.fakeData(k, v), [SETTINGS, { v: 1, values: kept }])
const fresh = await chosen(F)
await live(F)
await F.waitForTimeout(600)
const arrived = await chosen(F)
ok(fresh.people && fresh.sound && !arrived.people && arrived.roof === 'off' && !arrived.labels && arrived.residents === 3 && !arrived.sound && arrived.units === 'imperial' && arrived.weather === null && arrived.roofStyle['home-1'] === 'concrete' && !arrived.lite && (await own(F, 'people')) === null,
  `A new browser starts with the settings from HA (${JSON.stringify(arrived)})`)
await F.reload()
await F.waitForSelector('body[data-ready="1"]')
const again = await chosen(F)
ok(!again.people && again.roof === 'off' && !again.sound, 'After a reload they are there before the connection is up')

const G = await device()
await choose(G, ['view', 'setPeople', true], ['view', 'setInnerWalls', 'low'], ['view', 'setRoofStyle', 'home-2', 'concrete'])
await G.evaluate((k) => localStorage.setItem(k, JSON.stringify({ values: {}, pending: [] })), SETTINGS)
await G.reload()
await G.waitForSelector('body[data-ready="1"]')
await G.evaluate(([k, v]) => window.__homescape.fakeData(k, v), [SETTINGS, { v: 1, values: { ...kept, 'homescape-later': 'x' }, extra: 1 }])
await live(G)
await G.waitForTimeout(600)
const mine = await chosen(G)
let there = await settings(G)
ok(mine.people && mine.roof === 'off' && there.values['homescape-people'] === '0' && there.values['homescape-inner-walls'] === 'low', "A browser's own choice wins there and does not replace the one in HA by itself; a setting HA does not have is added")
ok(there.values['homescape-later'] === 'x' && there.extra === 1 && JSON.stringify(JSON.parse(there.values['homescape-roof-style'])) === '{"home-2":"concrete","home-1":"concrete"}' && mine.roofStyle['home-1'] === 'concrete', `Settings of a newer version stay, roof types of different homes are put together (${there.values['homescape-roof-style']})`)

await G.evaluate(() => window.__homescape.fakeUser({ failing: true }))
await choose(G, ['view', 'setPeople', false], ['view', 'setPeople', true])
await G.waitForTimeout(1200)
await G.evaluate(() => window.__homescape.fakeUser({ failing: false }))
const lost = (await settings(G)).values['homescape-people']
await choose(G, ['view', 'setLabels', true])
await G.waitForTimeout(1300)
there = await settings(G)
ok(lost === '0' && there.values['homescape-people'] === '1' && there.values['homescape-labels'] === '1', 'A change made while the connection was lost is written later')

await G.evaluate(([k, v]) => window.__homescape.fakeData(k, v), [SETTINGS, { v: 2, values: { 'homescape-people': '0' } }])
await choose(G, ['view', 'setRoof', 'on'])
await G.waitForTimeout(1300)
there = await settings(G)
ok(there.v === 2 && Object.keys(there.values).length === 1 && (await chosen(G)).people, 'Settings in a format this version does not know are left alone')

ok(errors.length === 0, `No page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`)
await b.close()
console.log(failures ? `${failures} checks failed` : 'All checks passed')
process.exit(failures ? 1 : 0)
