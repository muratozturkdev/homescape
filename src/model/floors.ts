import type { FloorMaterial } from './types'

/** Floor materials in the order of the flooring buttons (ui/Finishes.tsx): for rooms, then for the ground outside */
export const INDOOR_FLOORS: FloorMaterial[] = ['wood', 'walnut', 'herringbone', 'carpet', 'tile', 'marble', 'terrazzo', 'checker', 'terracotta', 'slate', 'concrete']
export const OUTDOOR_FLOORS: FloorMaterial[] = ['paving', 'deck', 'grass', 'gravel', 'water', 'sidewalk', 'road', 'crosswalk', 'parking']
export const ALL_FLOORS = [...INDOOR_FLOORS, ...OUTDOOR_FLOORS]
