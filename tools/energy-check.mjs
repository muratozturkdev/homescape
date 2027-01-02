// Energy view regression test (ha/energy.ts, scene/energyMap.ts, scene/EnergyFlow.tsx, ui/EnergyPanel.tsx): reading Home
// Assistant's Energy settings, the balance of the sample home, direction of the flows, labels that keep apart, the panel,
// a home with plugs only, phone. Run with the dev server open: `npm run check:energy`
import { chromium } from 'playwright'

const BASE = process.env.HOMESCAPE_URL ?? 'http://localhost:5190/'
let failures = 0
const ok = (c, m) => {
  if (!c) failures += 1
  console.log(`${c ? 'PASS ' : 'FAIL '} ${m}`)
}
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const errors = []
const open = async (options = {}) => {
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US', ...options })
  const p = await c.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(BASE)
  await p.waitForSelector('body[data-ready="1"]')
  return p
}
const sample = async (p, solar = '4100') => {
  await p.evaluate((solar) => {
    const H = window.__homescape
    H.loadDemo('american', true)
    H.setEntity({ ...H.entity('sensor.us_solar_power'), state: solar })
    return H.call('switch', 'turn_on', { entity_id: 'switch.us_ev_charger' })
  }, solar)
  await p.waitForTimeout(600)
}
const near = (a, c) => Math.abs(a - c) < 0.5

/* --- Reading the Energy settings --- */
async function reading() {
  const p = await open()
  const r = await p.evaluate(async () => {
    const { readEnergyPrefs, energyNow, wattsOf } = await import('/src/ha/energy.ts')
    const w = (id, state, unit = 'W', dc = 'power', name = id) => [id, { entity_id: id, state: String(state), attributes: { unit_of_measurement: unit, device_class: dc, friendly_name: name } }]
    const run = (prefs, list, layout = null) => energyNow(Object.fromEntries(list), readEnergyPrefs(prefs), layout)
    const src = (...energy_sources) => ({ energy_sources, device_consumption: [] })
    const plan = (...items) => ({ version: 1, levels: [{ id: 'l', name: '', elevation: 0, rooms: [], items: items.map(([kind, entityId, ...extras], i) => ({ id: `i${i}`, kind, x: 0, z: 0, rot: 0, entityId, extras })) }] })
    return {
      plain: run(src({ type: 'solar', stat_rate: 'sensor.pv' }, { type: 'grid', stat_rate: 'sensor.grid' }), [w('sensor.pv', 3.2, 'kW'), w('sensor.grid', -700)]),
      inverted: run(src({ type: 'grid', power_config: { stat_rate_inverted: 'sensor.grid' }, stat_rate: 'sensor.generated' }), [w('sensor.grid', -900), w('sensor.generated', 900)]),
      pair: run(src({ type: 'grid', power_config: { stat_rate_from: 'sensor.in', stat_rate_to: 'sensor.out' } }), [w('sensor.in', 0), w('sensor.out', 1500)]),
      battery: run(src({ type: 'grid', stat_rate: 'sensor.grid' }, { type: 'battery', power_config: { stat_rate_from_solar: 'sensor.a', stat_rate_to_home: 'sensor.b' }, stat_soc: 'sensor.soc' }), [w('sensor.grid', 2000), w('sensor.a', 800), w('sensor.b', 100), w('sensor.soc', 42, '%', 'battery')]),
      legacy: run(src({ type: 'grid', flow_from: [], flow_to: [], power: [{ stat_rate: 'sensor.l1' }, { stat_rate: 'sensor.l2' }] }), [w('sensor.l1', 300), w('sensor.l2', 200)]),
      nothing: readEnergyPrefs(src({ type: 'solar', stat_energy_from: 'sensor.kwh' }, { type: 'gas', stat_rate: 'sensor.gas' }, { type: 'grid', stat_rate: 'power:external' })),
      broken: [readEnergyPrefs(null), readEnergyPrefs('x'), readEnergyPrefs({ energy_sources: 3, device_consumption: [null, 4] })],
      nested: run(
        { energy_sources: [], device_consumption: [{ stat_consumption: 'sensor.heat_kwh', stat_rate: 'sensor.heat', name: 'Heating' }, { stat_consumption: 'sensor.pump_kwh', stat_rate: 'sensor.pump', included_in_stat: 'sensor.heat_kwh' }] },
        [w('sensor.heat', 1000), w('sensor.pump', 200)],
      ),
      // No Energy settings: read from the plan
      homeMeter: run(null, [w('sensor.home_power', 2400), w('sensor.pv', 1000), w('sensor.plug', 60)], plan(['powerMeter', 'sensor.home_power'], ['solarPanel', 'sensor.pv'], ['solarInverter', 'sensor.pv'], ['plug', 'switch.plug', 'sensor.plug'])),
      gridMeter: run(null, [w('sensor.p1_grid', -400), w('sensor.pv', 1000)], plan(['powerMeter', 'sensor.p1_grid'], ['solarPanel', 'sensor.pv'])),
      chargeOnly: run(null, [w('sensor.home_power', 2400), w('sensor.soc', 80, '%', 'battery')], plan(['powerMeter', 'sensor.home_power'], ['homeBattery', 'sensor.soc'])),
      chargeGrid: run(src({ type: 'grid', stat_rate: 'sensor.grid' }, { type: 'battery', stat_soc: 'sensor.soc' }), [w('sensor.grid', 300), w('sensor.soc', 80, '%', 'battery'), w('sensor.a', 900)], plan(['plug', 'switch.a', 'sensor.a'])),
      plugs: run(null, [w('sensor.a', 40), w('sensor.b', 'unavailable'), w('sensor.kwh', 12, 'kWh', 'energy')], plan(['plug', 'switch.a', 'sensor.a'], ['plug', 'switch.b', 'sensor.b', 'sensor.kwh'])),
      watts: [wattsOf(w('sensor.a', 1.5, 'kW')[1]), wattsOf(w('sensor.a', 12, '%')[1]), wattsOf(w('sensor.a', 'unknown')[1]), wattsOf(undefined)],
    }
  })
  ok(r.plain.solar === 3200 && r.plain.grid === -700 && r.plain.home === 2500, `Solar in kW and a grid sensor that sends back: the home uses the rest (${r.plain.home} W)`)
  ok(r.inverted.grid === 900, `An inverted grid sensor is turned around, and not counted twice with Home Assistant's own sensor (${r.inverted.grid} W)`)
  ok(r.pair.grid === -1500 && r.pair.home === 0, `Two sensors for taking and sending back (${r.pair.grid} W)`)
  ok(r.battery.battery === -700 && r.battery.soc === 42 && r.battery.home === 1300, `A battery measured per direction (${r.battery.battery} W, ${r.battery.soc}%)`)
  ok(r.legacy.grid === 500, `The grid's list of power sensors of older versions adds up (${r.legacy.grid} W)`)
  ok(r.nothing === null && r.broken.every((x) => x === null), 'Energy settings without power sensors, external statistics and broken answers count as none')
  ok(r.nested.home === 1000 && r.nested.devices.length === 2 && r.nested.partial && r.nested.devices[0].name === 'Heating', `A device counted in another one is listed but not added twice (${r.nested.home} W)`)
  ok(r.homeMeter.home === 2400 && r.homeMeter.solar === 1000 && r.homeMeter.grid === 1400 && !r.homeMeter.partial && r.homeMeter.devices.length === 1, `From the plan: a home meter and panels (the inverter with the same sensor counts once); the grid follows (${r.homeMeter.grid} W)`)
  ok(r.gridMeter.grid === -400 && r.gridMeter.home === 600, `A meter named after the grid reads the connection (home ${r.gridMeter.home} W)`)
  ok(r.chargeOnly.grid === null && r.chargeOnly.home === 2400 && r.chargeOnly.soc === 80, 'A battery that only reports its charge leaves the grid unknown instead of guessing')
  ok(r.chargeGrid.grid === 300 && r.chargeGrid.home === 900 && r.chargeGrid.partial, `With such a battery and a grid meter the home is not worked out from the grid alone (${r.chargeGrid.home} W measured)`)
  ok(r.plugs.home === 40 && r.plugs.partial && r.plugs.devices.length === 1, `Plugs only: the sum of what is measured; an unavailable sensor and an energy counter stay out (${r.plugs.home} W)`)
  ok(r.watts[0] === 1500 && r.watts.slice(1).every((x) => x === null), 'Only power units count as power')
  await p.context().close()
}

/* --- The sample home --- */
async function sampleHome() {
  const p = await open()
  await sample(p)
  const E = (on) => p.evaluate((on) => window.__homescape.energy(on), on)
  const before = await E()
  ok(!before.open && !(await p.$('[data-energy-tag]')), 'The energy view is closed at first')
  const ambient = await p.evaluate(() => window.__homescape.perf().then((x) => x.ambient))
  await p.click('#energy-toggle')
  await p.waitForSelector('#energy-panel')
  await p.waitForTimeout(1600)
  const e = await E()
  const { now } = e
  const sum = now.solar + now.grid + now.battery
  ok(now.solar === 4100 && near(sum, now.home), `What comes in is what the home uses (${Math.round(sum)} = ${Math.round(now.home)} W)`)
  const used = now.devices.reduce((a, d) => a + d.w, 0)
  ok(used > 7000 && used < now.home, `The devices use less than the whole home (${Math.round(used)} W)`)
  const link = (id, from = e) => from.links.find((l) => l.id === id)
  const home = e.nodes.find((n) => n.kind === 'home')
  const same = (x, y) => x.every((v, i) => near(v * 10, y[i] * 10))
  ok(same(link('grid').to, home.at) && same(link('battery').to, home.at) && same(link('solar').to, home.at), 'Solar, battery and grid flow to the energy meter')
  ok(same(link('sensor.us_ev_charger_power').from, home.at) && near(link('sensor.us_ev_charger_power').w, 7200), 'The car charger gets its power from there')
  ok(e.links.filter((l) => /^solar-\d/.test(l.id)).length === 2 && !link('sensor.us_dryer_power'), 'Both panels feed the inverter; a device that is off has no flow')
  ok(!(await p.$('[data-room-tag]')) && (await p.$$('[data-energy-tag]')).length === e.nodes.length, `Every node has a label, in place of the room names (${e.nodes.length})`)
  const running = await p.evaluate(() => window.__homescape.perf().then((x) => x.ambient))
  ok(running > ambient, `The flows move (${ambient} → ${running} ambient animations)`)

  // Labels keep apart from every side, and stay on their device where there is room
  const overlaps = () =>
    p.$$eval('[data-energy-tag]', (els) => {
      const r = els.filter((x) => getComputedStyle(x).visibility === 'visible').map((x) => x.getBoundingClientRect())
      return [r.length, r.flatMap((a, i) => r.slice(i + 1).filter((c) => a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1)).length]
    })
  const seen = []
  for (let i = 0; i < 4; i++) {
    seen.push(await overlaps())
    await p.keyboard.press('q')
    await p.waitForTimeout(900)
  }
  ok(seen.every(([n, hit]) => n >= 7 && hit === 0), `The labels do not cover each other while the home turns (${seen.map((x) => x.join('/')).join(', ')})`)
  await p.screenshot({ path: 'shots/energy-day.png' })

  // Panel
  const row = (k) => p.textContent(`[data-energy-row="${k}"]`)
  const text = [await row('home'), await row('solar'), await row('battery'), await row('grid')]
  ok(/4\.1 kW/.test(text[1]) && /Producing/.test(text[1]) && /76%/.test(text[2]) && /Powering the home/.test(text[2]) && /Taken from the grid/.test(text[3]), `The panel says where the power comes from (${text.join(' | ')})`)
  const shares = await p.$$eval('#energy-share [data-share]', (els) => els.map((x) => [x.dataset.share, x.getBoundingClientRect().width]))
  const wide = shares.reduce((a, [, w]) => a + w, 0)
  ok(shares.length === 3 && Math.abs(shares[0][1] / wide - now.solar / now.home) < 0.02, `The bar is split the way the sources are (${shares.map(([k, w]) => `${k} ${Math.round((w / wide) * 100)}%`).join(', ')})`)
  const first = await p.$eval('[data-energy-device]', (x) => x.dataset.energyDevice)
  ok(first === 'sensor.us_ev_charger_power', `The largest user comes first (${first})`)

  // Without the car the sun covers the home: the battery charges and the rest goes back to the grid
  await p.evaluate(() => {
    const H = window.__homescape
    H.setEntity({ ...H.entity('sensor.us_solar_power'), state: '8000' })
    return H.call('switch', 'turn_off', { entity_id: 'switch.us_ev_charger' })
  })
  await p.waitForTimeout(500)
  const back = await E()
  ok(back.now.battery === -2500 && back.now.grid < 0 && near(back.now.solar + back.now.grid + back.now.battery, back.now.home), `Turning the charger off sends the sun to the battery and the grid (${Math.round(back.now.battery)}, ${Math.round(back.now.grid)} W)`)
  ok(same(link('grid', back).from, home.at) && same(link('battery', back).from, home.at) && !link('sensor.us_ev_charger_power', back), 'Those flows turn around, the charger has none')
  ok(/Sent back to the grid/.test(await row('grid')) && /Charging/.test(await row('battery')) && /100% from your own/.test(await row('home')), 'The panel says so')

  // A device of the list
  await p.click('[data-energy-device="sensor.us_washer_power"]')
  await p.waitForTimeout(500)
  const sel = await p.evaluate(() => {
    const { selection, layout } = window.__homescape.getState().layout
    return layout.levels[0].items.find((i) => i.id === selection?.id)?.kind
  })
  ok(sel === 'washer' && !(await p.$('#energy-panel')) && (await E()).open, `A device of the list opens its card (${sel})`)
  await p.evaluate(() => window.__homescape.select(null))
  ok(Boolean(await p.waitForSelector('#energy-panel')), 'Closing the card returns to the energy panel')

  // Upper floor: its devices, and the sources stay
  await p.evaluate(() => window.__homescape.getState().layout.setLevel(window.__homescape.getState().layout.layout.levels[1].id))
  await p.waitForTimeout(600)
  const up = await E()
  ok(up.nodes.some((n) => n.kind === 'solar') && !up.nodes.some((n) => n.id === 'sensor.us_washer_power') && up.nodes.find((n) => n.kind === 'home').at[1] < 0, 'On the upper floor the sources stay below it, the ground floor devices leave')

  // Lite mode stands still; editing and closing remove everything
  await p.evaluate(() => window.__homescape.getState().layout.setLevel(window.__homescape.getState().layout.layout.levels[0].id))
  await p.click('button[role="tab"][aria-label="Edit"]')
  await p.waitForTimeout(400)
  ok(!(await p.$('[data-energy-tag]')) && !(await p.$('#energy-toggle')) && (await p.$$('[data-room-tag]')).length > 5, 'Edit shows the rooms, not the flows')
  await p.click('button[role="tab"][aria-label="View"]')
  await p.waitForSelector('#energy-close')
  await p.click('#energy-close')
  await p.waitForTimeout(400)
  ok(!(await E()).open && !(await p.$('[data-energy-tag]')) && (await p.$$('[data-room-tag]')).length > 5, 'Closing brings the room names back')
  await p.click('button[role="tab"][aria-label="Dashboard"]')
  const chip = await p.textContent('[data-dash-chip="chip:power"]')
  const uses = (await E()).now.home
  ok(chip.includes(`${(uses / 1000).toFixed(2)} kW`), `"Power now" on the Dashboard is what the home uses, without adding up the meters (${chip}, ${Math.round(uses)} W)`)
  await p.click('#dash-energy-view')
  await p.waitForTimeout(600)
  ok(Boolean(await p.waitForSelector('#energy-panel')) && !(await p.$('#dashboard')), 'The Energy card of the Dashboard opens it too')
  await p.context().close()
}

/* --- Phone at night, and homes with few sensors --- */
async function others() {
  const p = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await sample(p)
  await p.evaluate(() => window.__homescape.setTheme('night'))
  await p.tap('#more-menu')
  await p.tap('#energy-toggle-mobile')
  await p.waitForSelector('#energy-panel')
  await p.waitForTimeout(1500)
  const phone = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth, tags: [...document.querySelectorAll('[data-energy-tag]')].filter((x) => x.offsetWidth).length, kinds: ['home', 'solar', 'battery', 'grid'].filter((k) => document.querySelector(`[data-energy-tag="${k}"]`)?.offsetWidth).length }))
  ok(phone.wide <= 390 && phone.kinds === 4 && phone.tags <= 9, `On a phone the sources and the largest devices are labelled, nothing sticks out (${phone.tags} labels, ${phone.wide} px)`)
  await p.screenshot({ path: 'shots/energy-phone.png' })
  await p.context().close()

  const q = await open()
  await q.evaluate(async () => {
    const H = window.__homescape
    const s = H.getState().layout
    const room = s.addRoom({ name: 'Lab', x: 40, z: 40, w: 4, d: 4, floor: 'wood', areaId: null })
    s.addItem('plug', 41, 41, 0, 'switch.plug', undefined, { extras: ['sensor.plug_power'] })
    s.select(null)
    const sensor = { entity_id: 'sensor.plug_power', state: '64', attributes: { friendly_name: 'Plug power', device_class: 'power', unit_of_measurement: 'W' } }
    await H.fakeLive([], [], { entities: [sensor, { entity_id: 'switch.plug', state: 'on', attributes: { friendly_name: 'Plug' } }] })
    H.setMode('view')
    return room
  })
  await q.click('#energy-toggle')
  await q.waitForTimeout(600)
  const plug = await q.evaluate(() => window.__homescape.energy())
  ok(plug.now.partial && plug.now.home === 64 && plug.links.length === 1 && /Only the devices/.test(await q.textContent('[data-energy-row="home"]')), 'A home with one measured plug: one flow, and the panel says that only measured devices count')
  await q.evaluate(() => window.__homescape.fakeLive([], [], { entities: [{ entity_id: 'sensor.net', state: '-250', attributes: { device_class: 'power', unit_of_measurement: 'W' } }], energy: { energy_sources: [{ type: 'grid', stat_rate: 'sensor.net' }], device_consumption: [] } }))
  await q.waitForTimeout(500)
  const prefs = await q.evaluate(() => window.__homescape.energy())
  ok(prefs.now.grid === -250 && prefs.links.some((l) => l.id === 'grid'), `Home Assistant's Energy settings are read on a live connection (${prefs.now.grid} W)`)
  await q.evaluate(() => window.__homescape.fakeLive())
  await q.waitForTimeout(500)
  ok(/No device here measures its power yet/.test(await q.textContent('#energy-panel')) && !(await q.$('[data-energy-tag]')), 'Without any power sensor the panel says what to set up')
  await q.context().close()
}

await Promise.all([reading(), sampleHome(), others()])
ok(errors.length === 0, `No page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`)
await b.close()
console.log(failures ? `${failures} checks failed` : 'All checks passed')
process.exit(failures ? 1 : 0)
