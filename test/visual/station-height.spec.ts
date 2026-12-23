import { expect, test, type Page } from "@playwright/test";

/**
 * A panel view gives the card the rest of the window. The station card must keep its content
 * height there, including on tablet and landscape-phone sizes that used to inherit the desktop
 * fill.
 */

interface StationBox {
    host: number;
    panel: number;
    windows: number;
    mapPane: number;
    canvas: number;
    dockTop: number;
    hostBottom: number;
}

async function mountStation(page: Page, width: number, height: number): Promise<StationBox> {
    await page.setViewportSize({ width, height });
    return page.evaluate(
        async ({ width: panelWidth, height: panelHeight }) => {
            const harness = (
                window as unknown as {
                    visualHarness: { hass: unknown };
                }
            ).visualHarness;
            const root = document.getElementById("card-root");
            if (!root) throw new Error("card-root missing");
            root.style.width = `${panelWidth}px`;
            root.style.height = `${panelHeight}px`;
            root.replaceChildren();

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
                        map_source: { camera: "camera.vacuum_map" },
                        calibration_source: { camera: true },
                        station: { name: "Upstairs", model: "Test robot" },
                        map_modes: [{ template: "vacuum_clean_segment" }],
                    },
                ],
            });
            host.hass = harness.hass;
            root.appendChild(host);
            await host.updateComplete;
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

            const inner = host.shadowRoot?.querySelector("better-xiaomi-vacuum-map-card") as HTMLElement | null;
            const layout = inner?.shadowRoot;
            const box = (el: Element | null | undefined) => el?.getBoundingClientRect();
            const hostBox = host.getBoundingClientRect();
            return {
                host: hostBox.height,
                panel: root.getBoundingClientRect().height,
                windows: box(layout?.querySelector(".station-windows"))?.height ?? 0,
                mapPane: box(layout?.querySelector(".station-map-pane"))?.height ?? 0,
                canvas: box(layout?.querySelector("canvas"))?.height ?? 0,
                dockTop: box(layout?.querySelector(".station-dockbar"))?.top ?? 0,
                hostBottom: hostBox.bottom,
            };
        },
        { width, height },
    );
}

test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(
        () => (window as unknown as { visualHarness?: { ready?: boolean } }).visualHarness?.ready === true,
    );
});

test.describe("station card content height", () => {
    test("does not stretch to a tall desktop panel", async ({ page }) => {
        const box = await mountStation(page, 1200, 900);
        expect(box.panel).toBe(900);
        expect(box.host, "the card keeps its content height").toBeLessThan(box.panel - 80);
        expect(box.windows, "the dock tiles stay compact").toBeLessThan(280);
        expect(box.dockTop, "Start stays with the card content").toBeLessThan(box.hostBottom + 1);
    });

    test("does not stretch on a tablet-width panel", async ({ page }) => {
        const box = await mountStation(page, 820, 1100);
        expect(box.host).toBeLessThan(box.panel - 80);
        expect(box.windows).toBeLessThan(280);
        expect(box.mapPane - box.canvas, "the map pane does not leave a tall empty band").toBeLessThan(80);
    });

    test("stacks to content height on a phone", async ({ page }) => {
        const box = await mountStation(page, 390, 844);
        expect(box.host).toBeGreaterThan(400);
        expect(box.windows).toBeLessThan(220);
        expect(box.canvas).toBeGreaterThan(120);
    });

    test("does not keep the desktop fill on a landscape phone", async ({ page }) => {
        const box = await mountStation(page, 844, 390);
        expect(box.windows).toBeLessThan(280);
        expect(box.mapPane - box.canvas).toBeLessThan(80);
    });
});
