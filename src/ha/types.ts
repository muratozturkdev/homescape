export interface HassEntity {
  entity_id: string
  state: string
  attributes: Record<string, unknown>
  last_changed?: string
}

export type Entities = Record<string, HassEntity>

export interface HaArea {
  area_id: string
  name: string
  icon?: string | null
  /** Sensors set for the area in Home Assistant (Settings > Areas) */
  temperature_entity_id?: string | null
  humidity_entity_id?: string | null
}

export interface HaRegistry {
  areas: HaArea[]
  /** Area of the entity: the entity's own area first, else its device's area */
  entityArea: Record<string, string | null>
  /** Hidden, disabled, or config/diagnostic category entities: not added to the plan automatically */
  skip: string[]
  /** Hidden in Home Assistant (by the user or an integration): not on the Dashboard unless they are in the plan */
  hidden?: string[]
  /** Manufacturer and model of the entity's device ("Apple HomePod Mini"): tells the device type when the name does not */
  entityModel?: Record<string, string>
}

/** Home Assistant snapshot for the demo source and tests. Same shape as the live source provides. */
export interface HaSnapshot {
  capturedAt?: string
  areas: HaArea[]
  entities: (HassEntity & { area_id: string | null; device_model?: string })[]
}

/** A moment in an entity's history: its state (or the attribute asked for) from then on */
export interface HistoryPoint {
  /** Milliseconds */
  t: number
  s: string
  /** The number, when it is one */
  v: number | null
}

/** Connection layer. Demo, live (WebSocket) implement the same interface. */
export interface HaSource {
  kind: 'demo' | 'live'
  /** Name shown in the UI, e.g. "Demo" or "homeassistant.local" */
  label: string
  subscribe(cb: (entities: Entities) => void): () => void
  callService(domain: string, service: string, data: Record<string, unknown>): Promise<void>
  registry(): Promise<HaRegistry>
  /** Live only: Home Assistant's length unit setting ("km" or "mi"); read-only */
  lengthUnit?(): Promise<string | null>
  /** States of an entity since a time, oldest first, from Home Assistant's recorder; `attribute` instead of the state */
  history?(entityId: string, from: Date, attribute?: string): Promise<HistoryPoint[]>
  /** Home Assistant's Energy settings as it answers energy/get_prefs (read by ha/energy.ts) */
  energyPrefs?(): Promise<unknown>
  close(): void
  /** Demo only: adds or updates an entity in the local state (tests; never touches a real home) */
  inject?(e: HassEntity): void
  /**
   * Live only: Home Assistant's per-user storage (frontend user data, where Home Assistant's own frontend keeps its
   * settings). The home plan is synced between devices here (ha/planSync.ts). subscribe reports writes from other devices;
   * it returns null when the Home Assistant version does not support it (sync then polls).
   */
  userData?: {
    get(key: string): Promise<unknown>
    set(key: string, value: unknown): Promise<void>
    subscribe(key: string, cb: (value: unknown) => void): Promise<(() => void) | null>
    /** Id of the Home Assistant user of this connection: a plan belongs to one account */
    owner?(): Promise<string | null>
  }
}
