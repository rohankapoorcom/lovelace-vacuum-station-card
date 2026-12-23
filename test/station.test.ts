import { describe, expect, it } from "vitest";

import { validateStationCardConfig, validateStationConfig, robotCardConfig } from "../src/station/config";
import {
    dockStatusLabel,
    isConsumableDue,
    batteryIcon,
    optionIcon,
    consumableMax,
    remainingLabel,
    remainingRatio,
    windowFillPercent,
    windowStatusLabel,
    cleanedAreaLabel,
    cleaningTimeLabel,
    lastRunLabel,
} from "../src/station/labels";
import { otherRobotsDue, robotNeedsAttention } from "../src/station/attention";
import { fixtureConfig, fixtureHass, loadSyntheticFixture, mountCard } from "./harness";
import { mockHass } from "./harness/hass";
import type { StationRobotConfig } from "../src/station/types";

describe("station labels and care", () => {
    it("maps dock activity to the panel wording", () => {
        expect(dockStatusLabel("idle")).toBe("Idle");
        expect(dockStatusLabel("emptying")).toBe("Emptying");
        expect(dockStatusLabel("cleaning")).toBe("Washing mops");
        expect(dockStatusLabel("drying")).toBe("Drying mops");
        expect(dockStatusLabel("pause")).toBe("Paused");
        expect(dockStatusLabel("error")).toBe("Error");
    });

    it("shows remaining consumable life in hours and marks a short remainder due", () => {
        expect(remainingLabel("300", "minutes")).toBe("5.0 h");
        expect(remainingLabel("69", "percent")).toBe("69%");
        expect(isConsumableDue("60", "minutes")).toBe(true);
        expect(isConsumableDue("720", "minutes")).toBe(false);
    });

    it("scales each care bar against that consumable's own maximum", () => {
        expect(consumableMax("Main brush", "minutes")).toBe(18000);
        expect(consumableMax("Side brush", "minutes")).toBe(12000);
        expect(consumableMax("Filter", "minutes")).toBe(9000);
        expect(consumableMax("Sensors", "minutes")).toBe(1800);
        expect(consumableMax("Wheels", "minutes")).toBe(1800);
        expect(consumableMax("Mop", "minutes")).toBe(4800);
        expect(remainingRatio("1800", "minutes", consumableMax("Sensors", "minutes"))).toBe(1);
        expect(remainingRatio("900", "minutes", consumableMax("Wheels", "minutes"))).toBe(0.5);
        expect(remainingRatio("9000", "minutes", consumableMax("Main brush", "minutes"))).toBe(0.5);
    });

    it("picks a battery icon from the remaining charge", () => {
        expect(batteryIcon("100")).toBe("mdi:battery");
        expect(batteryIcon("42")).toBe("mdi:battery-40");
        expect(batteryIcon("4")).toBe("mdi:battery-outline");
    });

    it("uses the existing mode, fan, and water icons", () => {
        expect(optionIcon("mode", "vacuum_then_mop")).toBe("valetudo:mode-vacuum-then-mop");
        expect(optionIcon("fan", "max")).toBe("valetudo:fan-max");
        expect(optionIcon("water", "medium")).toBe("valetudo:water-medium");
    });

    it("formats last-run area from the sensor unit and time from seconds", () => {
        expect(cleanedAreaLabel("400000", "cm²")).toBe("40 m²");
        expect(cleanedAreaLabel("62000.124000248", "in²")).toBe("40 m²");
        expect(cleanedAreaLabel("27900.0558001116", "in²")).toBe("18 m²");
        expect(cleanedAreaLabel("430.556", "ft²")).toBe("40 m²");
        expect(cleanedAreaLabel("40", "m²")).toBe("40 m²");
        expect(cleanedAreaLabel("400000", undefined)).toBe("40 m²");
        expect(cleaningTimeLabel("3060", "s")).toBe("51 min");
        expect(cleanedAreaLabel("0", "in²")).toBeUndefined();
        expect(lastRunLabel("docked", "40 m²", "51 min")).toBe("Last run · 40 m² · 51 min");
        expect(lastRunLabel("cleaning", "40 m²", "51 min")).toBe("This run · 40 m² · 51 min");
        expect(lastRunLabel("docked", undefined, undefined)).toBeUndefined();
    });

    it("treats an ok dock window as full and labels it OK", () => {
        expect(windowFillPercent("ok")).toBe(100);
        expect(windowStatusLabel("ok")).toBe("OK");
        expect(windowFillPercent("76")).toBe(76);
        expect(windowStatusLabel("76")).toBe("76%");
    });
});

describe("station config", () => {
    it("rejects a robots list that is empty or missing names", () => {
        expect(validateStationCardConfig({ type: "custom:vacuum-station-card", robots: [] })).toContain(
            "robots must be a non-empty list",
        );
        expect(
            validateStationCardConfig({
                type: "custom:vacuum-station-card",
                robots: [{ entity: "vacuum.one" }],
            }),
        ).toContain("robots[0].name must be a string");
    });

    it.each([1, 2, 5, 6])("accepts a %s-robot list and copies the robot name into the station chrome", count => {
        const robots = Array.from({ length: count }, (_, index) => ({
            name: `Robot ${index + 1}`,
            entity: `vacuum.robot_${index + 1}`,
            map_source: { camera: `camera.robot_${index + 1}` },
        }));
        expect(validateStationCardConfig({ type: "custom:vacuum-station-card", robots })).toEqual([]);
        expect(validateStationConfig({ battery: "sensor.battery" })).toEqual([]);
        const cardConfig = robotCardConfig(robots[0] as StationRobotConfig);
        expect(cardConfig.layout).toBe("horizontal");
        expect(cardConfig.append_tiles).toBe(false);
        expect(cardConfig.tiles).toEqual([]);
        expect(cardConfig.station?.name).toBe("Robot 1");
        expect(
            robotCardConfig({
                ...(robots[0] as StationRobotConfig),
                icons: [{ icon: "mdi:play" }, { icon: "mdi:pause" }, { icon: "mdi:map-marker" }],
            }).icons,
        ).toEqual([{ icon: "mdi:map-marker" }, { icon: "mdi:pause" }]);
    });
});

describe("station card render", () => {
    it("renders the station column, labeled battery, and care reset without dropping the map", async () => {
        const fixture = loadSyntheticFixture();
        const hass = fixtureHass(fixture);
        hass.states["sensor.upstairs_battery"] = {
            entity_id: "sensor.upstairs_battery",
            state: "98",
            attributes: {},
            last_changed: "",
            last_updated: "",
            context: { id: "1", parent_id: null, user_id: null },
        };
        hass.states["sensor.upstairs_dock"] = {
            entity_id: "sensor.upstairs_dock",
            state: "cleaning",
            attributes: {},
            last_changed: "",
            last_updated: "",
            context: { id: "2", parent_id: null, user_id: null },
        };
        hass.states["sensor.upstairs_main_brush"] = {
            entity_id: "sensor.upstairs_main_brush",
            state: "300",
            attributes: {},
            last_changed: "",
            last_updated: "",
            context: { id: "3", parent_id: null, user_id: null },
        };
        hass.states["button.upstairs_reset_main_brush"] = {
            entity_id: "button.upstairs_reset_main_brush",
            state: "unknown",
            attributes: {},
            last_changed: "",
            last_updated: "",
            context: { id: "4", parent_id: null, user_id: null },
        };
        hass.states["button.upstairs_empty"] = {
            entity_id: "button.upstairs_empty",
            state: "unknown",
            attributes: {},
            last_changed: "",
            last_updated: "",
            context: { id: "5", parent_id: null, user_id: null },
        };
        hass.states["button.upstairs_wash"] = {
            entity_id: "button.upstairs_wash",
            state: "unknown",
            attributes: {},
            last_changed: "",
            last_updated: "",
            context: { id: "5a", parent_id: null, user_id: null },
        };
        hass.states["button.upstairs_wash_stop"] = {
            entity_id: "button.upstairs_wash_stop",
            state: "unknown",
            attributes: {},
            last_changed: "",
            last_updated: "",
            context: { id: "5b", parent_id: null, user_id: null },
        };
        hass.states["button.upstairs_dry"] = {
            entity_id: "button.upstairs_dry",
            state: "unknown",
            attributes: {},
            last_changed: "",
            last_updated: "",
            context: { id: "5c", parent_id: null, user_id: null },
        };
        hass.states["select.upstairs_mode"] = {
            entity_id: "select.upstairs_mode",
            state: "vacuum_then_mop",
            attributes: { options: ["vacuum", "mop", "vacuum_and_mop", "vacuum_then_mop"] },
            last_changed: "",
            last_updated: "",
            context: { id: "6", parent_id: null, user_id: null },
        };
        hass.states["sensor.upstairs_clean_area"] = {
            entity_id: "sensor.upstairs_clean_area",
            state: "27900.0558001116",
            attributes: { unit_of_measurement: "in²" },
            last_changed: "",
            last_updated: "",
            context: { id: "8", parent_id: null, user_id: null },
        };
        hass.states["sensor.upstairs_clean_time"] = {
            entity_id: "sensor.upstairs_clean_time",
            state: "3060",
            attributes: { unit_of_measurement: "s" },
            last_changed: "",
            last_updated: "",
            context: { id: "9", parent_id: null, user_id: null },
        };
        hass.states["sensor.upstairs_clean_water"] = {
            entity_id: "sensor.upstairs_clean_water",
            state: "ok",
            attributes: {},
            last_changed: "",
            last_updated: "",
            context: { id: "7", parent_id: null, user_id: null },
        };

        const card = await mountCard(
            {
                ...fixtureConfig(fixture),
                vacuum_platform: "Hypfer/Valetudo",
                map_modes: [
                    { template: "vacuum_clean_segment" },
                    { template: "vacuum_clean_zone" },
                    { template: "vacuum_goto" },
                ],
                station: {
                    name: "Upstairs",
                    model: "Dreame X40 Ultra",
                    battery: "sensor.upstairs_battery",
                    dock_status: "sensor.upstairs_dock",
                    last_run: {
                        area: "sensor.upstairs_clean_area",
                        time: "sensor.upstairs_clean_time",
                    },
                    dock: {
                        empty: "button.upstairs_empty",
                        wash: "button.upstairs_wash",
                        wash_stop: "button.upstairs_wash_stop",
                        dry: "button.upstairs_dry",
                    },
                    windows: { clean_water: "sensor.upstairs_clean_water" },
                    selects: { mode: "select.upstairs_mode" },
                    consumables: [
                        {
                            name: "Main brush",
                            entity: "sensor.upstairs_main_brush",
                            reset: "button.upstairs_reset_main_brush",
                        },
                    ],
                },
            },
            hass,
        );

        const root = card.shadowRoot;
        expect(root.querySelector(".station-layout")).not.toBeNull();
        expect(root.querySelector(".station-identity")).not.toBeNull();
        expect(root.querySelector(".station-map-column")).not.toBeNull();
        expect(root.querySelector(".station-windows")).not.toBeNull();
        expect(root.querySelector(".station-drawing")).toBeNull();
        expect(root.textContent).toContain("98%");
        expect(root.querySelector(".station-battery-value ha-icon")).not.toBeNull();
        expect(root.querySelector(".station-robot")).not.toBeNull();
        expect(root.querySelector(".station-last-run")?.textContent).toBe("Last run · 18 m² · 51 min");
        expect(root.querySelector(".station-window-icon")?.getAttribute("icon")).toBe("mdi:water");
        expect(root.querySelectorAll(".station-window")).toHaveLength(1);
        expect(root.textContent).toContain("Washing mops");
        const dockButtons = [...root.querySelectorAll(".station-actions .station-button")];
        expect(dockButtons.map(button => button.getAttribute("aria-label"))).toEqual(["Empty", "Stop", "Dry"]);
        expect(dockButtons.map(button => button.querySelector("ha-icon")?.getAttribute("icon"))).toEqual([
            "mdi:delete-empty",
            "mdi:stop",
            "mdi:tumble-dryer",
        ]);
        expect(root.querySelector(".station-dockbar")).not.toBeNull();
        expect(root.textContent).toContain("Start");
        expect(root.querySelector('.station-dockbar button[aria-label="Clean all rooms"]')).toBeNull();
        expect(root.querySelector('.station-dockbar button[aria-label="Rooms"]')).toBeNull();
        expect(root.querySelector(".station-start-detail")?.textContent).toBe("All rooms");
        expect(
            [...root.querySelectorAll(".station-dockbar > button")].map(
                button => button.getAttribute("aria-label") || button.textContent?.trim().replace(/\s+/g, " "),
            ),
        ).toEqual(["Start All rooms", "Repeats 1", "Locate"]);
        const mapModes = [...root.querySelectorAll(".station-map-modes button")];
        expect(mapModes.map(button => button.getAttribute("aria-label"))).toEqual(["Rooms", "Zone", "Go to"]);
        expect(mapModes[0]?.getAttribute("aria-pressed")).toBe("true");
        root.querySelector(".station-start")?.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
        await card.element.updateComplete;
        expect(hass.callService).toHaveBeenCalledWith(
            "vacuum",
            "start",
            { entity_id: "vacuum.roborock_s7" },
            undefined,
            false,
        );
        mapModes[1]?.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
        await card.element.updateComplete;
        expect(root.querySelector('.station-map-modes button[aria-label="Zone"]')?.getAttribute("aria-pressed")).toBe(
            "true",
        );
        expect(root.querySelector(".station-start-detail")?.textContent).toBe("Select zone");
        expect(root.querySelector('.station-segments button[aria-label="Vacuum → Mop"]')).not.toBeNull();
        expect(root.querySelector('.station-dockbar button[aria-label="Stop"]')).toBeNull();
        expect(root.querySelector('.station-dockbar button[aria-label="Home"]')).toBeNull();
        expect(root.querySelector(".station-dockbar .station-segments")?.textContent).toContain("Vacuum → Mop");
        expect(root.getElementById("map-zoomer")).not.toBeNull();
        card.element.mapLocked = false;
        await card.element.updateComplete;
        expect(root.querySelector(".map-zoom-icons")?.getAttribute("style")).toContain("visibility: visible");

        const careButton = [...root.querySelectorAll("button")].find(button => button.textContent?.trim() === "Care");
        careButton?.click();
        await card.element.updateComplete;
        expect(root.querySelector(".station-care")).not.toBeNull();
        expect(root.textContent).toContain("Main brush");
        expect(root.textContent).toContain("Reset");
        expect(root.getElementById("map-zoomer")).not.toBeNull();
        expect(root.querySelector(".station-map-pane")?.classList.contains("station-hidden")).toBe(true);
        expect(root.querySelector(".map-zoom-icons")?.getAttribute("style")).toContain("visibility: hidden");

        await card.cleanup();
    });

    it("marks a robot that needs care and names the other due robots", () => {
        const hass = mockHass({
            states: {
                "sensor.downstairs_brush": {
                    entity_id: "sensor.downstairs_brush",
                    state: "60",
                    attributes: {},
                    last_changed: "",
                    last_updated: "",
                    context: { id: "1", parent_id: null, user_id: null },
                },
            },
        });
        const robots: StationRobotConfig[] = [
            {
                type: "custom:better-xiaomi-vacuum-map-card",
                name: "Upstairs",
                entity: "vacuum.upstairs",
                map_source: { camera: "camera.upstairs" },
            },
            {
                type: "custom:better-xiaomi-vacuum-map-card",
                name: "Downstairs",
                entity: "vacuum.downstairs",
                map_source: { camera: "camera.downstairs" },
                station: {
                    consumables: [{ name: "Main brush", entity: "sensor.downstairs_brush" }],
                },
            },
        ];
        expect(robotNeedsAttention(hass, robots[1])).toBe(true);
        expect(otherRobotsDue(hass, robots, 0)).toEqual(["Downstairs"]);
    });

    it("shows the cleaning schedule with Map/Care on-off styling and toggles the automation", async () => {
        const fixture = loadSyntheticFixture();
        const hass = fixtureHass(fixture);
        hass.states["automation.upstairs_cleaning"] = {
            entity_id: "automation.upstairs_cleaning",
            state: "on",
            attributes: { friendly_name: "Master Bathroom / Closet" },
            last_changed: "",
            last_updated: "",
            context: { id: "10", parent_id: null, user_id: null },
        };

        const card = await mountCard(
            {
                ...fixtureConfig(fixture),
                station: {
                    name: "Upstairs",
                    schedule: "automation.upstairs_cleaning",
                },
            },
            hass,
        );

        const root = card.shadowRoot;
        const schedule = root.querySelector(".station-schedule");
        expect(schedule).not.toBeNull();
        expect(schedule?.textContent).toContain("Schedule");
        expect(schedule?.textContent).toContain("Master Bathroom / Closet");
        const buttons = [...(schedule?.querySelectorAll(".station-pane-switch button") ?? [])];
        expect(buttons.map(button => button.textContent?.trim())).toEqual(["Off", "On"]);
        expect(buttons[0]?.classList.contains("selected")).toBe(false);
        expect(buttons[1]?.classList.contains("selected")).toBe(true);
        expect(buttons[1]?.getAttribute("aria-pressed")).toBe("true");

        buttons[0]?.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
        await card.element.updateComplete;
        expect(hass.callService).toHaveBeenCalledWith(
            "automation",
            "turn_off",
            { entity_id: "automation.upstairs_cleaning" },
            undefined,
            false,
        );

        const offHass = {
            ...hass,
            states: {
                ...hass.states,
                "automation.upstairs_cleaning": {
                    ...hass.states["automation.upstairs_cleaning"],
                    state: "off",
                },
            },
        };
        card.element.hass = offHass;
        await card.element.updateComplete;
        const offButtons = [...(root.querySelectorAll(".station-schedule .station-pane-switch button") ?? [])];
        expect(offButtons[0]?.classList.contains("selected")).toBe(true);
        expect(offButtons[1]?.classList.contains("selected")).toBe(false);

        offButtons[1]?.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
        await card.element.updateComplete;
        expect(hass.callService).toHaveBeenCalledWith(
            "automation",
            "turn_on",
            { entity_id: "automation.upstairs_cleaning" },
            undefined,
            false,
        );

        await card.cleanup();
    });

    it("hides the schedule panel when the automation entity is missing", async () => {
        const fixture = loadSyntheticFixture();
        const hass = fixtureHass(fixture);
        const card = await mountCard(
            {
                ...fixtureConfig(fixture),
                station: {
                    name: "Upstairs",
                    schedule: "automation.missing_cleaning",
                },
            },
            hass,
        );
        expect(card.shadowRoot.querySelector(".station-schedule")).toBeNull();
        await card.cleanup();
    });
});
