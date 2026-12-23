import type { HassEntity } from "home-assistant-js-websocket";

import type { HomeAssistantFixed } from "../types/fixes";
import type { StationConfig, StationConsumableConfig } from "./types";

export function entityState(
    hass: HomeAssistantFixed | undefined,
    entityId: string | undefined,
): HassEntity | undefined {
    if (!hass || !entityId) return undefined;
    return hass.states[entityId];
}

export function entityExists(hass: HomeAssistantFixed | undefined, entityId: string | undefined): boolean {
    return entityState(hass, entityId) !== undefined;
}

export function stationEntityIds(station: StationConfig | undefined): string[] {
    if (!station) return [];
    const ids = new Set<string>();
    const add = (entityId: string | undefined): void => {
        if (entityId) ids.add(entityId);
    };
    add(station.battery);
    add(station.error);
    add(station.dock_status);
    add(station.mop_attached);
    add(station.windows?.clean_water);
    add(station.windows?.dirty_water);
    add(station.windows?.dust_bag);
    add(station.windows?.detergent);
    add(station.dock?.empty);
    add(station.dock?.wash);
    add(station.dock?.wash_stop);
    add(station.dock?.dry);
    add(station.dock?.dry_stop);
    add(station.selects?.mode);
    add(station.selects?.fan);
    add(station.selects?.water);
    add(station.last_run?.area);
    add(station.last_run?.time);
    add(station.schedule);
    for (const consumable of station.consumables ?? []) {
        add(consumable.entity);
        add(consumable.reset);
    }
    return [...ids];
}

export function stationEntitiesChanged(
    station: StationConfig | undefined,
    oldHass: HomeAssistantFixed | undefined,
    hass: HomeAssistantFixed | undefined,
): boolean {
    if (!station || !hass) return false;
    if (!oldHass) return true;
    return stationEntityIds(station).some(entityId => oldHass.states[entityId] !== hass.states[entityId]);
}

export function selectOptions(entity: HassEntity | undefined): string[] {
    const options = entity?.attributes?.options;
    if (!Array.isArray(options)) return [];
    return options.filter((option): option is string => typeof option === "string");
}

export function numericState(entity: HassEntity | undefined): number | undefined {
    if (!entity) return undefined;
    const value = Number(entity.state);
    return Number.isFinite(value) ? value : undefined;
}

export function presentConsumables(
    hass: HomeAssistantFixed | undefined,
    consumables: StationConsumableConfig[] | undefined,
): StationConsumableConfig[] {
    return (consumables ?? []).filter(consumable => entityExists(hass, consumable.entity));
}
