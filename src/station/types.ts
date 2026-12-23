import type { XiaomiVacuumMapCardConfig } from "../types/types";

export type StationPane = "map" | "care";
export type StationMenu = "mode" | "fan" | "water";

export interface StationWindowConfig {
    readonly clean_water?: string;
    readonly dirty_water?: string;
    readonly dust_bag?: string;
    readonly detergent?: string;
}

export interface StationDockConfig {
    readonly empty?: string;
    readonly wash?: string;
    readonly wash_stop?: string;
    readonly dry?: string;
    readonly dry_stop?: string;
}

export interface StationSelectConfig {
    readonly mode?: string;
    readonly fan?: string;
    readonly water?: string;
}

export interface StationLastRunConfig {
    readonly area?: string;
    readonly time?: string;
}

export interface StationConsumableConfig {
    readonly name: string;
    readonly entity: string;
    readonly reset?: string;
    readonly unit?: "minutes" | "percent" | "status";
    readonly max?: number;
}

/**
 * Station chrome bound to one robot. Every entity is optional: a window, care row, or dock
 * button renders only when that entity exists in Home Assistant.
 */
export interface StationConfig {
    readonly name?: string;
    readonly model?: string;
    readonly hide_name?: boolean;
    readonly battery?: string;
    readonly error?: string;
    readonly dock_status?: string;
    readonly mop_attached?: string;
    readonly windows?: StationWindowConfig;
    readonly dock?: StationDockConfig;
    readonly selects?: StationSelectConfig;
    readonly last_run?: StationLastRunConfig;
    readonly schedule?: string;
    readonly consumables?: StationConsumableConfig[];
}

export interface StationRobotConfig extends XiaomiVacuumMapCardConfig {
    readonly name: string;
    readonly model?: string;
    readonly station?: StationConfig;
}

export interface VacuumStationCardConfig {
    readonly type: string;
    readonly title?: string;
    readonly robots: StationRobotConfig[];
}
