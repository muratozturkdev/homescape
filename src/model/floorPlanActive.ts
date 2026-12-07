import { create } from 'zustand'

/*
 * Whether a floor plan workspace is open, kept apart from the floor plan import (model/floorPlan*, ui/FloorPlan*): the
 * app shell asks about it on every load, and the import itself is loaded only in edit mode (Inspector, Scene).
 */

/** The session whose large 2D surface is on screen right now, cleared when its panel unmounts */
export const useFloorPlanActive = create<{ workspace: string | null }>(() => ({ workspace: null }))

export const setActiveWorkspace = (key: string | null) => useFloorPlanActive.setState({ workspace: key })

/** Clears the workspace if it is still this one (a panel that unmounts after another one opened leaves it) */
export const leaveWorkspace = (key: string) => {
  if (useFloorPlanActive.getState().workspace === key) setActiveWorkspace(null)
}

/** True while a 2D floor plan workspace covers the scene: global 3D shortcuts must stay off */
export const floorPlanWorkspaceActive = () => useFloorPlanActive.getState().workspace !== null

/** Test hook (window.__homescape.floorPlan): set by the floor plan import once it is loaded */
export const floorPlanDebug: { get?: () => unknown } = {}
