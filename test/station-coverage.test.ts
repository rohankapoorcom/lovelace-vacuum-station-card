import { describe, expect, it } from "vitest";

import { validateStationCardConfig, validateStationConfig } from "../src/station/config";
import {
    entityExists,
    entityState,
    numericState,
    presentConsumables,
    selectOptions,
    stationEntitiesChanged,
    stationEntityIds,
} from "../src/station/entities";
import {
    cleanedAreaLabel,
    cleaningTimeLabel,
    consumableMax,
    dockStatusLabel,
    isActiveError,
    isConsumableDue,
    mopAttachmentLabel,
    optionIcon,
    optionLabel,
    remainingLabel,
    remainingRatio,
    vacuumPulseState,
    vacuumStatusLabel,
    windowFillClass,
    windowFillPercent,
    windowStatusLabel,
} from "../src/station/labels";
import { mockHass } from "./harness/hass";
import type { VacuumStationCard } from "../src/station/host-card";
import "../src/xiaomi-vacuum-map-card";
import "../src/station/host-card";

const station = {
    battery: "sensor.battery",
    error: "sensor.error",
    dock_status: "sensor.dock",
    mop_attached: "binary_sensor.mop",
    windows: {
        clean_water: "sensor.clean_water",
        dirty_water: "sensor.dirty_water",
        dust_bag: "sensor.dust_bag",
        detergent: "sensor.detergent",
    },
    dock: {
        empty: "button.empty",
        wash: "button.wash",
        wash_stop: "button.wash_stop",
        dry: "button.dry",
        dry_stop: "button.dry_stop",
    },
    selects: {
        mode: "select.mode",
        fan: "select.fan",
        water: "select.water",
    },
    last_run: {
        area: "sensor.area",
        time: "sensor.time",
    },
    schedule: "automation.cleaning",
    consumables: [{ name: "Main brush", entity: "sensor.brush", reset: "button.reset_brush" }],
};

describe("station entity helpers", () => {
    it("collects every configured station entity and notices when one of them changes", () => {
        expect(stationEntityIds(undefined)).toEqual([]);
        expect(stationEntityIds(station)).toEqual(
            expect.arrayContaining([
                "sensor.battery",
                "sensor.error",
                "sensor.dock",
                "binary_sensor.mop",
                "sensor.clean_water",
                "sensor.dirty_water",
                "sensor.dust_bag",
                "sensor.detergent",
                "button.empty",
                "button.wash",
                "button.wash_stop",
                "button.dry",
                "button.dry_stop",
                "select.mode",
                "select.fan",
                "select.water",
                "sensor.area",
                "sensor.time",
                "automation.cleaning",
                "sensor.brush",
                "button.reset_brush",
            ]),
        );

        const hass = mockHass({
            states: {
                "sensor.battery": {
                    entity_id: "sensor.battery",
                    state: "90",
                    attributes: {},
                    last_changed: "",
                    last_updated: "",
                    context: { id: "1", parent_id: null, user_id: null },
                },
            },
        });
        expect(entityState(hass, "sensor.battery")?.state).toBe("90");
        expect(entityExists(hass, "sensor.battery")).toBe(true);
        expect(entityExists(hass, "sensor.missing")).toBe(false);
        expect(stationEntitiesChanged(station, undefined, hass)).toBe(true);
        expect(stationEntitiesChanged(station, hass, hass)).toBe(false);
        expect(stationEntitiesChanged(undefined, hass, hass)).toBe(false);

        const next = mockHass({
            states: {
                "sensor.battery": {
                    entity_id: "sensor.battery",
                    state: "80",
                    attributes: {},
                    last_changed: "",
                    last_updated: "",
                    context: { id: "2", parent_id: null, user_id: null },
                },
            },
        });
        expect(stationEntitiesChanged({ battery: "sensor.battery" }, hass, next)).toBe(true);
        expect(selectOptions(undefined)).toEqual([]);
        expect(
            selectOptions({
                entity_id: "select.mode",
                state: "vacuum",
                attributes: { options: ["vacuum", 3, "mop"] },
                last_changed: "",
                last_updated: "",
                context: { id: "3", parent_id: null, user_id: null },
            }),
        ).toEqual(["vacuum", "mop"]);
        expect(numericState(undefined)).toBeUndefined();
        expect(
            numericState({
                entity_id: "sensor.battery",
                state: "nope",
                attributes: {},
                last_changed: "",
                last_updated: "",
                context: { id: "4", parent_id: null, user_id: null },
            }),
        ).toBeUndefined();
        expect(presentConsumables(hass, station.consumables)).toEqual([]);
        expect(
            presentConsumables(
                mockHass({
                    states: {
                        "sensor.brush": {
                            entity_id: "sensor.brush",
                            state: "300",
                            attributes: {},
                            last_changed: "",
                            last_updated: "",
                            context: { id: "5", parent_id: null, user_id: null },
                        },
                    },
                }),
                station.consumables,
            ),
        ).toEqual(station.consumables);
    });
});

describe("station config validation", () => {
    it("reports invalid station mappings, lists, and consumable fields", () => {
        expect(validateStationConfig("nope")).toEqual(["station must be a mapping"]);
        expect(validateStationConfig({ hide_name: "yes", battery: 1, schedule: 1 })).toEqual(
            expect.arrayContaining([
                "station.battery must be a string",
                "station.hide_name must be a boolean",
                "station.schedule must be a string",
            ]),
        );
        expect(validateStationConfig({ windows: "bad" })).toContain("station.windows must be a mapping");
        expect(validateStationConfig({ windows: { clean_water: 1 } })).toContain(
            "station.windows.clean_water must be a string",
        );
        expect(validateStationConfig({ dock: "bad" })).toContain("station.dock must be a mapping");
        expect(validateStationConfig({ dock: { empty: 1 } })).toContain("station.dock.empty must be a string");
        expect(validateStationConfig({ selects: "bad" })).toContain("station.selects must be a mapping");
        expect(validateStationConfig({ selects: { fan: 1 } })).toContain("station.selects.fan must be a string");
        expect(validateStationConfig({ last_run: "bad" })).toContain("station.last_run must be a mapping");
        expect(validateStationConfig({ last_run: { area: 1 } })).toContain("station.last_run.area must be a string");
        expect(validateStationConfig({ consumables: "bad" })).toContain("station.consumables must be a list");
        expect(validateStationConfig({ consumables: ["bad"] })).toContain("station.consumables[0] must be a mapping");
        expect(
            validateStationConfig({
                consumables: [{ name: "", entity: "", reset: 1, unit: "hours", max: 0 }],
            }),
        ).toEqual(
            expect.arrayContaining([
                "station.consumables[0].name must be a string",
                "station.consumables[0].entity must be a string",
                "station.consumables[0].reset must be a string",
                "station.consumables[0].unit must be minutes, percent, or status",
                "station.consumables[0].max must be a positive number",
            ]),
        );
        expect(validateStationCardConfig(null)).toEqual(["Invalid configuration"]);
        expect(
            validateStationCardConfig({
                type: "custom:vacuum-station-card",
                robots: ["bad", { name: "One", entity: "" }],
            }),
        ).toEqual(expect.arrayContaining(["robots[0] must be a mapping", "robots[1].entity must be a string"]));
    });
});

describe("station label branches", () => {
    it("covers the remaining status, care, window, and last-run wording", () => {
        expect(dockStatusLabel(undefined)).toBe("Idle");
        expect(dockStatusLabel("custom")).toBe("custom");
        expect(optionLabel("mode", "vacuum")).toBe("Vacuum");
        expect(optionLabel("fan", "turbo")).toBe("turbo");
        expect(optionIcon("mode", "unknown")).toBe("mdi:robot-vacuum");
        expect(vacuumPulseState("cleaning")).toBe("cleaning");
        expect(vacuumPulseState("returning")).toBe("returning");
        expect(vacuumPulseState("paused")).toBe("paused");
        expect(vacuumPulseState("error")).toBe("error");
        expect(vacuumPulseState("docked")).toBe("docked");
        expect(vacuumPulseState("idle")).toBe("idle");
        expect(vacuumStatusLabel(undefined)).toBe("Unknown");
        expect(vacuumStatusLabel("cleaning")).toBe("Cleaning");
        expect(vacuumStatusLabel("returning")).toBe("Returning");
        expect(vacuumStatusLabel("paused")).toBe("Paused");
        expect(vacuumStatusLabel("idle")).toBe("Idle");
        expect(vacuumStatusLabel("error")).toBe("Error");
        expect(vacuumStatusLabel("segment_cleaning")).toBe("segment_cleaning");
        expect(isActiveError(undefined)).toBe(false);
        expect(isActiveError("ok")).toBe(false);
        expect(isActiveError("Brush stuck")).toBe(true);
        expect(remainingLabel("nope", "minutes")).toBe("nope");
        expect(remainingLabel("ok", "status")).toBe("ok");
        expect(remainingLabel("720", "minutes")).toBe("12 h");
        expect(consumableMax("Main brush", "minutes", 100)).toBe(100);
        expect(consumableMax("Filter", "percent")).toBe(100);
        expect(consumableMax("Filter", "status")).toBeUndefined();
        expect(remainingRatio("nope", "minutes", 100)).toBeUndefined();
        expect(remainingRatio("10", "status", 100)).toBeUndefined();
        expect(remainingRatio("10", "minutes")).toBeUndefined();
        expect(isConsumableDue("replace", "status")).toBe(true);
        expect(isConsumableDue("ok", "status")).toBe(false);
        expect(isConsumableDue("10", "percent")).toBe(true);
        expect(windowFillPercent(undefined)).toBeUndefined();
        expect(windowFillPercent("full")).toBe(100);
        expect(windowFillPercent("empty")).toBe(0);
        expect(windowFillPercent("low")).toBe(20);
        expect(windowFillPercent("mystery")).toBeUndefined();
        expect(windowStatusLabel(undefined)).toBe("");
        expect(windowStatusLabel("full")).toBe("Full");
        expect(windowStatusLabel("empty")).toBe("Empty");
        expect(windowStatusLabel("almost_empty")).toBe("Low");
        expect(windowStatusLabel("custom")).toBe("custom");
        expect(windowFillClass(undefined)).toBe("");
        expect(windowFillClass(0)).toBe("empty");
        expect(windowFillClass(20)).toBe("low");
        expect(windowFillClass(80)).toBe("");
        expect(cleanedAreaLabel("12", "m²")).toBe("12 m²");
        expect(cleanedAreaLabel("10", "ft²")).toBe("1 m²");
        expect(cleanedAreaLabel("1550.0031", "in²")).toBe("1 m²");
        expect(cleanedAreaLabel("10000", "cm²")).toBe("1 m²");
        expect(cleanedAreaLabel("10000", "cm2")).toBe("1 m²");
        expect(cleanedAreaLabel("1", "yd²")).toBe("1 m²");
        expect(cleaningTimeLabel("12", "min")).toBe("12 min");
        expect(mopAttachmentLabel(undefined)).toBeUndefined();
        expect(mopAttachmentLabel("on")).toBe("Mop attached");
        expect(mopAttachmentLabel("detached")).toBe("Mop detached");
        expect(mopAttachmentLabel("drying")).toBe("drying");
    });
});

describe("station host errors", () => {
    it("shows a config error and a title when the robots list is valid", async () => {
        const host = document.createElement("vacuum-station-card") as VacuumStationCard;
        document.body.appendChild(host);
        host.setConfig({ type: "custom:vacuum-station-card", robots: [] });
        await host.updateComplete;
        expect(host.shadowRoot?.textContent).toContain("robots must be a non-empty list");

        host.setConfig({
            type: "custom:vacuum-station-card",
            title: "Vacuums",
            robots: [
                {
                    type: "custom:better-xiaomi-vacuum-map-card",
                    name: "Upstairs",
                    entity: "vacuum.upstairs",
                    map_source: { camera: "camera.upstairs" },
                },
            ],
        });
        await host.updateComplete;
        expect(host.shadowRoot?.querySelector(".station-host-title")?.textContent).toBe("Vacuums");
        expect(host.getCardSize()).toBe(12);
        host.remove();
    });
});
