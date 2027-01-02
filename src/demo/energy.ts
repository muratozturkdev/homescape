import type { Entities } from '@/ha/types'

/*
 * Power of the sample home. Its Energy settings are written the way Home Assistant answers energy/get_prefs; the sensors are
 * worked out from what is switched on, so turning the car charger off really sends the solar power to the battery and the grid.
 */

export const demoEnergyPrefs = {
  energy_sources: [
    { type: 'solar', stat_energy_from: 'sensor.us_solar_energy', stat_rate: 'sensor.us_solar_power' },
    { type: 'battery', stat_energy_from: 'sensor.us_battery_out', stat_energy_to: 'sensor.us_battery_in', stat_rate: 'sensor.us_battery_power', stat_soc: 'sensor.us_home_battery' },
    { type: 'grid', stat_energy_from: 'sensor.us_grid_in', stat_energy_to: 'sensor.us_grid_out', stat_rate: 'sensor.us_grid_power' },
  ],
  device_consumption: [],
}

/** The most the battery takes or gives (W) */
const BATTERY_MAX = 2500

/** Sensor values that follow from the present states: [entity, watts][] */
export function demoPower(entities: Entities): [string, number][] {
  const grid = entities['sensor.us_grid_power']
  if (!grid) return []
  const is = (id: string, ...states: string[]) => states.includes(entities[id]?.state ?? '')
  const when = (on: boolean, w: number) => (on ? w : 0)
  const devices: [string, number][] = [
    ['sensor.us_ev_charger_power', when(is('switch.us_ev_charger', 'on'), 7200)],
    ['sensor.us_washer_power', when(is('switch.us_washer', 'on'), 412)],
    ['sensor.us_dryer_power', when(is('switch.us_dryer', 'on'), 2600)],
    ['sensor.us_dishwasher_power', when(is('switch.us_dishwasher', 'on'), 1150)],
    ['sensor.us_fridge_power', 118],
    ['sensor.us_family_tv_power', when(is('media_player.us_family_tv', 'on', 'playing', 'paused', 'idle'), 142)],
    ['sensor.us_office_monitor_power', when(is('switch.us_office_monitor', 'on'), 186)],
    ['sensor.us_hot_tub_power', when(is('switch.us_hot_tub', 'on'), 1480)],
    ['sensor.us_ac_power', when(['cooling', 'heating'].includes(String(entities['climate.us_thermostat']?.attributes.hvac_action)), 1850)],
  ]
  const lights = Object.values(entities).filter((e) => e.entity_id.startsWith('light.us_') && e.state === 'on').length
  // What no sensor measures: router, standby, pumps
  const home = devices.reduce((a, [, w]) => a + w, 0) + lights * 9 + 260
  const solar = Number(entities['sensor.us_solar_power']?.state) || 0
  const battery = Math.max(-BATTERY_MAX, Math.min(BATTERY_MAX, home - solar))
  return [...devices, ['sensor.us_home_power', home], ['sensor.us_battery_power', battery], ['sensor.us_grid_power', home - solar - battery]]
}
