import { servedByHomeAssistant } from './embed'
import { useHa } from './store'

/** Address of the connected Home Assistant, for the pictures it serves (people, cameras) */
export const useHaAddress = () => useHa((s) => (s.embedded || servedByHomeAssistant() ? location.origin : s.settings.hassUrl || location.origin))
