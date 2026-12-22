import type { HomeAssistantFixed } from "../types/fixes";
import { entityState } from "./entities";
import { isActiveError, isConsumableDue } from "./labels";
import type { StationConfig, StationRobotConfig } from "./types";

export function robotNeedsAttention(hass: HomeAssistantFixed | undefined, robot: StationRobotConfig): boolean {
    return stationNeedsAttention(hass, robot.station);
}

export function stationNeedsAttention(
    hass: HomeAssistantFixed | undefined,
    station: StationConfig | undefined,
): boolean {
    if (!hass || !station) return false;
    if (isActiveError(entityState(hass, station.error)?.state)) return true;
    for (const consumable of station.consumables ?? []) {
        const state = entityState(hass, consumable.entity)?.state;
        if (state !== undefined && isConsumableDue(state, consumable.unit ?? "minutes")) return true;
    }
    return false;
}

export function otherRobotsDue(
    hass: HomeAssistantFixed | undefined,
    robots: StationRobotConfig[],
    selectedIndex: number,
): string[] {
    return robots
        .filter((robot, index) => index !== selectedIndex && robotNeedsAttention(hass, robot))
        .map(robot => robot.name);
}
