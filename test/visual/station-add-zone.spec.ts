import { expect, test, type Page } from "@playwright/test";

import { settled } from "./support";

/**
 * The station card hides the map card's control bar, so Zone mode's `+ Zone` sits in the station
 * bottom bar between repeats and Locate. It must be visible, clickable and inside the card.
 */

async function mountStation(page: Page, width: number, height: number, selects = false): Promise<void> {
    await page.setViewportSize({ width, height });
    await page.evaluate(
        async ({ width: panelWidth, selects: withSelects }) => {
            const harness = (
                window as unknown as {
                    visualHarness: { hass: { states: Record<string, unknown> } };
                }
            ).visualHarness;
            const root = document.getElementById("card-root");
            if (!root) throw new Error("card-root missing");
            root.style.width = `${panelWidth}px`;
            root.replaceChildren();

            const select = (entity_id: string, state: string, options: string[]) => ({
                entity_id,
                state,
                attributes: { options },
            });
            const states = {
                ...harness.hass.states,
                "select.mode": select("select.mode", "vacuum_and_mop", ["vacuum_and_mop", "mop", "vacuum"]),
                "select.fan": select("select.fan", "high", ["low", "medium", "high"]),
                "select.water": select("select.water", "medium", ["low", "medium", "high"]),
            };
            const host = document.createElement("vacuum-station-card") as HTMLElement & {
                setConfig: (config: unknown) => void;
                hass: unknown;
                updateComplete: Promise<unknown>;
            };
            host.setConfig({
                type: "custom:vacuum-station-card",
                robots: [
                    {
                        name: "Upstairs",
                        entity: "vacuum.roborock_s7",
                        vacuum_platform: "Xiaomi Miio",
                        map_source: { camera: "camera.apartment_map" },
                        calibration_source: { camera: true },
                        persist_map_view: false,
                        station: {
                            name: "Upstairs",
                            model: "Test robot",
                            ...(withSelects
                                ? { selects: { mode: "select.mode", fan: "select.fan", water: "select.water" } }
                                : {}),
                        },
                        map_modes: [
                            { template: "vacuum_clean_segment" },
                            { template: "vacuum_clean_zone" },
                            { template: "vacuum_goto" },
                        ],
                    },
                ],
            });
            host.hass = { ...harness.hass, states };
            root.appendChild(host);
            await host.updateComplete;
        },
        { width, selects },
    );
    await settled(page);
}

test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(
        () => (window as unknown as { visualHarness?: { ready?: boolean } }).visualHarness?.ready === true,
    );
});

for (const [width, height] of [
    [390, 844],
    [700, 900],
    [1200, 900],
]) {
    test(`+ Zone adds a zone from the station bottom bar at ${width} px`, async ({ page }) => {
        await mountStation(page, width, height);
        const bar = page.locator(".station-dockbar");
        const addZone = bar.getByRole("button", { name: "Add zone" });
        await expect(addZone).toHaveCount(0);

        await page.locator(".station-map-modes").getByRole("button", { name: "Zone" }).click();
        const zones = page.locator(".manual-rectangle-wrapper");
        await expect(zones).toHaveCount(1);
        await expect(addZone).toBeVisible();

        const box = (await addZone.boundingBox())!;
        const repeats = (await bar.getByRole("button", { name: "Repeats 1" }).boundingBox())!;
        const locate = (await bar.getByRole("button", { name: "Locate" }).boundingBox())!;
        expect(box.x, "+ Zone follows repeats").toBeGreaterThan(repeats.x + repeats.width - 1);
        expect(box.x + box.width, "+ Zone precedes Locate").toBeLessThan(locate.x + 1);
        expect(Math.abs(box.height - locate.height), "+ Zone is as tall as Locate").toBeLessThan(1);
        expect(locate.x + locate.width, "Locate stays inside the card").toBeLessThanOrEqual(width);

        await addZone.click();
        await expect(zones).toHaveCount(2);
    });
}

for (const width of [390, 900, 1200]) {
    test(`+ Zone keeps the bottom bar with cleaning selects inside a ${width} px card`, async ({ page }) => {
        await mountStation(page, width, 1000, true);
        await page.locator(".station-map-modes").getByRole("button", { name: "Zone" }).click();
        await expect(page.getByRole("button", { name: "Add zone" })).toBeVisible();
        await settled(page);
        const right = await page
            .locator(".station-dockbar")
            .evaluate(bar => Math.max(...[...bar.children].map(child => child.getBoundingClientRect().right)));
        expect(right, "every bottom bar control stays inside the card").toBeLessThanOrEqual(width + 1);
    });
}
