import { isMapping } from "../utils";
import type { StationRobotConfig } from "./types";

function isOptionalString(value: unknown): boolean {
    return value === undefined || typeof value === "string";
}

function validateConsumable(value: unknown, index: number): string[] {
    if (!isMapping(value)) return [`station.consumables[${index}] must be a mapping`];
    const errors: string[] = [];
    if (typeof value.name !== "string" || value.name.length === 0) {
        errors.push(`station.consumables[${index}].name must be a string`);
    }
    if (typeof value.entity !== "string" || value.entity.length === 0) {
        errors.push(`station.consumables[${index}].entity must be a string`);
    }
    if (!isOptionalString(value.reset)) errors.push(`station.consumables[${index}].reset must be a string`);
    if (value.unit !== undefined && value.unit !== "minutes" && value.unit !== "percent" && value.unit !== "status") {
        errors.push(`station.consumables[${index}].unit must be minutes, percent, or status`);
    }
    if (value.max !== undefined && (typeof value.max !== "number" || !Number.isFinite(value.max) || value.max <= 0)) {
        errors.push(`station.consumables[${index}].max must be a positive number`);
    }
    return errors;
}

export function validateStationConfig(station: unknown): string[] {
    if (station === undefined) return [];
    if (!isMapping(station)) return ["station must be a mapping"];
    const errors: string[] = [];
    for (const key of ["name", "model", "battery", "error", "dock_status", "mop_attached", "schedule"] as const) {
        if (!isOptionalString(station[key])) errors.push(`station.${key} must be a string`);
    }
    if (station.hide_name !== undefined && typeof station.hide_name !== "boolean") {
        errors.push("station.hide_name must be a boolean");
    }
    if (station.windows !== undefined) {
        if (!isMapping(station.windows)) {
            errors.push("station.windows must be a mapping");
        } else {
            for (const key of ["clean_water", "dirty_water", "dust_bag", "detergent"] as const) {
                if (!isOptionalString(station.windows[key])) errors.push(`station.windows.${key} must be a string`);
            }
        }
    }
    if (station.dock !== undefined) {
        if (!isMapping(station.dock)) {
            errors.push("station.dock must be a mapping");
        } else {
            for (const key of ["empty", "wash", "wash_stop", "dry", "dry_stop"] as const) {
                if (!isOptionalString(station.dock[key])) errors.push(`station.dock.${key} must be a string`);
            }
        }
    }
    if (station.selects !== undefined) {
        if (!isMapping(station.selects)) {
            errors.push("station.selects must be a mapping");
        } else {
            for (const key of ["mode", "fan", "water"] as const) {
                if (!isOptionalString(station.selects[key])) errors.push(`station.selects.${key} must be a string`);
            }
        }
    }
    if (station.last_run !== undefined) {
        if (!isMapping(station.last_run)) {
            errors.push("station.last_run must be a mapping");
        } else {
            for (const key of ["area", "time"] as const) {
                if (!isOptionalString(station.last_run[key])) errors.push(`station.last_run.${key} must be a string`);
            }
        }
    }
    if (station.consumables !== undefined) {
        if (!Array.isArray(station.consumables)) {
            errors.push("station.consumables must be a list");
        } else {
            station.consumables.forEach((consumable, index) => {
                errors.push(...validateConsumable(consumable, index));
            });
        }
    }
    return errors;
}

export function validateStationCardConfig(config: unknown): string[] {
    if (!isMapping(config)) return ["Invalid configuration"];
    if (!Array.isArray(config.robots) || config.robots.length === 0) {
        return ["robots must be a non-empty list"];
    }
    const errors: string[] = [];
    config.robots.forEach((robot, index) => {
        if (!isMapping(robot)) {
            errors.push(`robots[${index}] must be a mapping`);
            return;
        }
        if (typeof robot.name !== "string" || robot.name.length === 0) {
            errors.push(`robots[${index}].name must be a string`);
        }
        if (typeof robot.entity !== "string" || robot.entity.length === 0) {
            errors.push(`robots[${index}].entity must be a string`);
        }
        errors.push(...validateStationConfig(robot.station).map(error => `robots[${index}].${error}`));
    });
    return errors;
}

function stationIcons(icons: StationRobotConfig["icons"]): StationRobotConfig["icons"] {
    const filtered = icons?.filter(icon => icon.icon !== "mdi:play") ?? [];
    const locate = filtered.filter(icon => icon.icon === "mdi:map-marker");
    const rest = filtered.filter(icon => icon.icon !== "mdi:map-marker");
    return [...locate, ...rest];
}

export function robotCardConfig(robot: StationRobotConfig, hideName = false): StationRobotConfig {
    return {
        ...robot,
        type: "custom:better-xiaomi-vacuum-map-card",
        layout: robot.layout ?? "horizontal",
        append_tiles: false,
        tiles: [],
        icons: stationIcons(robot.icons),
        station: {
            name: robot.name,
            model: robot.model ?? robot.station?.model,
            ...robot.station,
            hide_name: hideName || robot.station?.hide_name === true,
        },
    };
}
