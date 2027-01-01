import { expect, test, type Page } from "@playwright/test";
import { settled } from "./support";

import type { MapModeConfig, XiaomiVacuumMapCardConfig } from "../../src/types/types";

/**
 * A later load of the same map restores the stored room trace. The restored outlines and tap
 * targets must match a fresh scan, in Chromium and in WebKit.
 */

const CARD = "better-xiaomi-vacuum-map-card";
const CAMERA = "camera.apartment_valetudo_map";

interface HarnessWindow {
    visualHarness: {
        ready: boolean;
        card: { roomColorDetection?: { regions: Array<{ id: string; outline: number[][] }> } };
        mount: (config: XiaomiVacuumMapCardConfig) => Promise<boolean>;
        selectedRoomIds: () => string[];
    };
}

function config(): XiaomiVacuumMapCardConfig {
    return {
        type: "custom:better-xiaomi-vacuum-map-card",
        entity: "vacuum.roborock_s7",
        map_source: { camera: CAMERA },
        calibration_source: { camera: true },
        vacuum_platform: "Hypfer/Valetudo",
        internal_variables: { topic: "valetudo/robot" },
        map_modes: [{ template: "vacuum_clean_segment", max_selections: 10 } as MapModeConfig],
        tiles: [],
        icons: [],
        persist_map_view: false,
    } as XiaomiVacuumMapCardConfig;
}

async function mount(page: Page): Promise<void> {
    await page.evaluate(input => (window as unknown as HarnessWindow).visualHarness.mount(input), config());
    await expect(page.locator(CARD)).toBeVisible();
    await expect
        .poll(() => page.locator(CARD).evaluate((card: any) => card.roomColorDetection?.regions.length ?? 0))
        .toBe(9);
    await settled(page);
}

async function outlines(page: Page): Promise<string> {
    return page
        .locator(CARD)
        .evaluate((card: any) =>
            JSON.stringify(
                (card.roomColorDetection?.regions ?? [])
                    .map((region: { id: string; outline: number[][] }) => [region.id, region.outline])
                    .sort((left: [string], right: [string]) => (left[0] < right[0] ? -1 : 1)),
            ),
        );
}

/** Image-pixel taps on both sides of two walls the published hulls overlap. */
const WALL_TAPS: Array<{ point: [number, number]; room: string }> = [
    { point: [157, 110], room: "13" },
    { point: [166, 110], room: "14" },
    { point: [265, 98], room: "17" },
    { point: [265, 106], room: "18" },
];

async function tapRooms(page: Page): Promise<string[]> {
    const ids: string[] = [];
    for (const tap of WALL_TAPS) {
        const room = await page.locator(CARD).evaluate((card: any, point: [number, number]) => {
            const detection = card.roomColorDetection;
            if (!detection) return undefined;
            const label = detection.labels[point[1] * detection.width + point[0]];
            return label >= 0 ? detection.labelRoomIds[label] : undefined;
        }, tap.point);
        ids.push(String(room));
    }
    return ids;
}

test("a cache hit paints the same room outlines as a fresh scan", async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(() => (window as unknown as HarnessWindow).visualHarness?.ready);
    await mount(page);
    const first = await outlines(page);
    const firstTaps = await tapRooms(page);
    expect(firstTaps).toEqual(WALL_TAPS.map(tap => tap.room));

    await page.evaluate(input => (window as unknown as HarnessWindow).visualHarness.mount(input), config());
    await expect
        .poll(() => page.locator(CARD).evaluate((card: any) => card.roomColorDetection?.regions.length ?? 0))
        .toBe(9);
    await settled(page);
    expect(await outlines(page)).toBe(first);
    expect(await tapRooms(page)).toEqual(firstTaps);
});
