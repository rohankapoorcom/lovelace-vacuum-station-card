import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { HassEntity } from "home-assistant-js-websocket";
import { PNG } from "pngjs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { setCurrentMode } from "../../src/card/selection";
import { EVENT_ROOM_CONFIG } from "../../src/const";
import { readCameraRooms } from "../../src/model/camera-rooms";
import { SelectionType } from "../../src/model/map_mode/selection-type";
import { RoomColorDetector } from "../../src/model/room-color-detector";
import type { MapModeConfig, RoomConfig, RoomConfigEventData, XiaomiVacuumMapCardConfig } from "../../src/types/types";
import type { CardHandle } from "../harness";
import {
    fixtureConfig,
    fixtureHass,
    fixtureStates,
    loadSyntheticFixture,
    mockHass,
    mountCard,
    requestRoomConfig,
    selectPreset,
    settle,
    useHarnessClock,
    withState,
} from "../harness";

/**
 * Issue #6: a Valetudo card whose rooms are configured with `room_source: predefined` froze the
 * dashboard for seconds on every fresh load. The card traced the camera's rooms from the map pixels
 * although no mode of the preset reads that trace: a predefined ROOM mode draws its configured
 * outlines and a zone mode draws no rooms at all. The trace is now run only when some ROOM mode of
 * the preset offers the camera's rooms, whichever mode is selected.
 *
 * The suite missed it because the `room_source: predefined` tests checked what such a mode draws,
 * never whether the card still paid for a trace that mode ignores.
 */

const APARTMENT = join(__dirname, "..", "fixtures", "apartment");
const CAMERA = JSON.parse(readFileSync(join(APARTMENT, "camera-valetudo.json"), "utf8")) as HassEntity;
const png = PNG.sync.read(readFileSync(join(APARTMENT, "map.png")));
const MAP = { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data) };

const SAVED_ROOMS: RoomConfig[] = readCameraRooms(CAMERA.attributes.rooms).map(room => {
    const x = room.outline.reduce((sum, point) => sum + point[0], 0) / room.outline.length;
    const y = room.outline.reduce((sum, point) => sum + point[1], 0) / room.outline.length;
    return { id: room.id, label: { text: room.name ?? room.id, x, y }, outline: room.outline };
});
const PREDEFINED: MapModeConfig = {
    template: "vacuum_clean_segment",
    room_source: "predefined",
    predefined_selections: SAVED_ROOMS,
};
const ZONE: MapModeConfig = { template: "vacuum_clean_zone" };
const SEGMENTS: MapModeConfig = { template: "vacuum_clean_segment" };

function config(modes: MapModeConfig[]): XiaomiVacuumMapCardConfig {
    return {
        ...fixtureConfig(loadSyntheticFixture()),
        map_source: { camera: CAMERA.entity_id },
        vacuum_platform: "Hypfer/Valetudo",
        internal_variables: { topic: "valetudo/robot" },
        map_modes: modes,
        tiles: [],
        icons: [],
        persist_map_view: false,
    } as XiaomiVacuumMapCardConfig;
}

const mounted: CardHandle[] = [];

async function mount(cardConfig: XiaomiVacuumMapCardConfig, inEditorPreview = false) {
    useHarnessClock();
    const detect = vi
        .spyOn(RoomColorDetector, "detect")
        .mockImplementation((_image, rooms, converter) => RoomColorDetector.detectFromImageData(MAP, rooms, converter));
    const bundle = loadSyntheticFixture();
    const hass = mockHass({
        states: { ...fixtureStates(bundle), [CAMERA.entity_id]: CAMERA },
        entities: bundle.registry,
    });
    const card = await mountCard(cardConfig, hass, { inEditorPreview });
    mounted.push(card);
    await load(card);
    return { card, detect };
}

async function load(card: CardHandle): Promise<void> {
    await card.fireMapLoad({ width: MAP.width, height: MAP.height });
    await settle(card.element);
}

async function refresh(card: CardHandle, stamp: string): Promise<void> {
    const camera = card.hass.states[CAMERA.entity_id];
    const next = withState(card.hass, CAMERA.entity_id, {
        attributes: { ...camera.attributes, entity_picture: `${String(camera.attributes.entity_picture)}&t=${stamp}` },
        last_updated: stamp,
        last_changed: stamp,
    }).hass;
    await card.updateHass(next);
    await load(card);
}

afterEach(async () => {
    for (const card of mounted.splice(0)) await card.cleanup();
    vi.restoreAllMocks();
});

describe("room detection only where a mode uses it (#6)", () => {
    it("never traces the map for predefined rooms, in Rooms or in Zone mode", async () => {
        const { card, detect } = await mount(config([PREDEFINED, ZONE]));
        expect(detect).not.toHaveBeenCalled();
        expect(card.element.selectableRooms.map(room => String(room.toVacuum()))).toEqual(
            SAVED_ROOMS.map(room => String(room.id)),
        );

        setCurrentMode(card.element, 1);
        await settle(card.element);
        await refresh(card, "2026-12-29T10:00:05.000Z");
        expect(detect).not.toHaveBeenCalled();

        setCurrentMode(card.element, 0);
        await settle(card.element);
        await refresh(card, "2026-12-29T10:00:10.000Z");
        expect(detect).not.toHaveBeenCalled();
        expect(card.element.roomColorDetection).toBeUndefined();
    });

    it("never traces the map for a card with only a zone mode", async () => {
        const { detect } = await mount(config([ZONE]));
        expect(detect).not.toHaveBeenCalled();
    });

    it("still traces for a segment mode that is not the selected one", async () => {
        const { card, detect } = await mount(config([ZONE, PREDEFINED, SEGMENTS]));
        expect(detect).toHaveBeenCalledTimes(1);
        setCurrentMode(card.element, 2);
        await settle(card.element);
        expect(card.element.selectableRooms.every(room => room.hasImageOutline)).toBe(true);
    });

    it("still resumes after a config re-set replays the shown map", async () => {
        const { card, detect } = await mount(config([ZONE]));
        expect(detect).not.toHaveBeenCalled();

        card.element.setConfig(config([ZONE]));
        await settle(card.element, 50);
        expect(detect).not.toHaveBeenCalled();

        card.element.setConfig(config([SEGMENTS]));
        await settle(card.element, 50);
        expect(detect).toHaveBeenCalledTimes(1);
        expect(card.element.roomColorDetection?.regions.length).toBeGreaterThan(0);
    });

    it("traces the shown map when a preset on the same camera needs it", async () => {
        const base = config([PREDEFINED, ZONE]);
        const { card, detect } = await mount({
            ...base,
            preset_name: "Saved",
            additional_presets: [{ ...config([SEGMENTS]), preset_name: "Traced" }],
        });
        expect(detect).not.toHaveBeenCalled();

        await selectPreset(card, 1);
        await settle(card.element);
        expect(detect).toHaveBeenCalledTimes(1);
        expect(card.element.selectableRooms.length).toBe(SAVED_ROOMS.length);
        expect(card.element.selectableRooms.every(room => room.hasImageOutline)).toBe(true);
    });

    it("traces the map for the editor's generated rooms", async () => {
        const { detect } = await mount(config([ZONE]), true);
        expect(detect).not.toHaveBeenCalled();
        const answers: Array<RoomConfigEventData | undefined> = [];
        const listener = (event: Event): void => {
            answers.push((event as Event & { roomConfig?: RoomConfigEventData }).roomConfig);
        };
        window.addEventListener(EVENT_ROOM_CONFIG, listener);
        try {
            requestRoomConfig();
        } finally {
            window.removeEventListener(EVENT_ROOM_CONFIG, listener);
        }
        expect(detect).toHaveBeenCalledTimes(1);
        expect(answers[0]?.rooms).toHaveLength(SAVED_ROOMS.length);
    });

    it("still traces an area-cleaning ROOM mode", async () => {
        const bundle = loadSyntheticFixture();
        const png = PNG.sync.read(readFileSync(bundle.mapPngPath));
        const map = { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data) };
        const detect = vi
            .spyOn(RoomColorDetector, "detect")
            .mockImplementation((_image, rooms, converter) =>
                RoomColorDetector.detectFromImageData(map, rooms, converter),
            );
        const card = await mountCard(
            {
                ...fixtureConfig(bundle),
                map_modes: [
                    {
                        name: "Areas",
                        icon: "mdi:floor-plan",
                        selection_type: "ROOM",
                        service_call_schema: {
                            service: "vacuum.clean_area",
                            service_data: { cleaning_area_id: "[[selection]]" },
                        },
                    },
                ],
            } as XiaomiVacuumMapCardConfig,
            fixtureHass(bundle),
        );
        mounted.push(card);
        await card.fireMapLoad({ width: map.width, height: map.height });
        await settle(card.element);
        expect(detect).toHaveBeenCalled();
        expect(card.element.roomColorDetection?.regions.length).toBeGreaterThan(0);
    });
});

describe("generated room mode after the map is shown (#6)", () => {
    const SYNTHETIC = loadSyntheticFixture();
    const SYNTHETIC_PNG = PNG.sync.read(readFileSync(SYNTHETIC.mapPngPath));
    const SYNTHETIC_MAP = {
        width: SYNTHETIC_PNG.width,
        height: SYNTHETIC_PNG.height,
        data: new Uint8ClampedArray(SYNTHETIC_PNG.data),
    };

    it("traces a default Xiaomi card whose camera already has rooms", async () => {
        useHarnessClock();
        const detect = vi
            .spyOn(RoomColorDetector, "detect")
            .mockImplementation((_image, rooms, converter) =>
                RoomColorDetector.detectFromImageData(SYNTHETIC_MAP, rooms, converter),
            );
        const card = await mountCard(fixtureConfig(SYNTHETIC), fixtureHass(SYNTHETIC));
        mounted.push(card);
        await card.fireMapLoad({ width: SYNTHETIC_MAP.width, height: SYNTHETIC_MAP.height });
        await settle(card.element);
        expect(card.element.modes.some(mode => mode.selectionType === SelectionType.ROOM)).toBe(true);
        expect(detect).toHaveBeenCalled();
        expect(card.element.roomColorDetection?.regions.length).toBeGreaterThan(0);
    });

    it("traces the next snapshot after refreshDefaultModes adds a room mode", async () => {
        useHarnessClock();
        const camera = SYNTHETIC.camera;
        const withoutRooms = { ...camera.attributes };
        delete withoutRooms.rooms;
        const hass = mockHass({
            states: { ...SYNTHETIC.states, [camera.entity_id]: { ...camera, attributes: withoutRooms } as HassEntity },
            entities: SYNTHETIC.registry,
        });
        const detect = vi
            .spyOn(RoomColorDetector, "detect")
            .mockImplementation((_image, rooms, converter) =>
                RoomColorDetector.detectFromImageData(SYNTHETIC_MAP, rooms, converter),
            );
        const card = await mountCard(fixtureConfig(SYNTHETIC), hass);
        mounted.push(card);
        await card.fireMapLoad({ width: SYNTHETIC_MAP.width, height: SYNTHETIC_MAP.height });
        await settle(card.element);
        expect(card.element.modes.some(mode => mode.selectionType === SelectionType.ROOM)).toBe(false);
        expect(detect).not.toHaveBeenCalled();
        expect(card.element.roomColorDetection).toBeUndefined();

        await card.updateHass(withState(hass, camera.entity_id, { attributes: camera.attributes }).hass);
        await settle(card.element);
        expect(card.element.modes.some(mode => mode.selectionType === SelectionType.ROOM)).toBe(true);

        // Rooms metadata arriving does not itself redraw the snapshot. The next load must trace,
        // the same as before unused detection was skipped: a generated ROOM mode now needs it.
        await card.fireMapLoad({ width: SYNTHETIC_MAP.width, height: SYNTHETIC_MAP.height });
        await settle(card.element);
        expect(detect).toHaveBeenCalled();
        expect(card.element.roomColorDetection?.regions.length).toBeGreaterThan(0);
    });
});
