import { describe, expect, it } from "vitest";

import "../src/xiaomi-vacuum-map-card";
import { fixtureConfig, fixtureHass, loadSyntheticFixture, settle } from "./harness";
import type { VacuumStationCard } from "../src/station/host-card";
import { STATION_STACK_BREAKPOINT_PX, stationStyles } from "../src/station/styles";

async function mountStation(): Promise<VacuumStationCard> {
    const fixture = loadSyntheticFixture();
    const host = document.createElement("vacuum-station-card") as VacuumStationCard;
    document.body.appendChild(host);
    host.setConfig({
        type: "custom:vacuum-station-card",
        robots: [
            {
                ...fixtureConfig(fixture),
                name: "Upstairs",
                station: { name: "Upstairs", model: "Test robot" },
            },
        ],
    });
    host.hass = fixtureHass(fixture);
    await settle(host);
    return host;
}

describe("station card phone breakpoint", () => {
    it("stacks below 700 px so a full-width phone card is not left in two columns", () => {
        expect(STATION_STACK_BREAKPOINT_PX).toBe(700);
        expect(stationStyles.cssText).toContain("@container station-card (width < 700px)");
        expect(stationStyles.cssText).toContain("@container station-card (width >= 700px)");
        expect(stationStyles.cssText).not.toContain("@container station-card (width < 400px)");
        expect(stationStyles.cssText).not.toContain(".room-label-layer:not(.selected) .room-pill.room-label");
    });
});

describe("station card height", () => {
    it("sizes the host to its content instead of filling a tall panel", async () => {
        const panel = document.createElement("div");
        panel.style.height = "900px";
        panel.style.width = "1200px";
        document.body.appendChild(panel);

        const host = await mountStation();
        panel.appendChild(host);
        await settle(host);

        expect(getComputedStyle(host).height).toBe("auto");
        // The host card keeps height 100% so a parent-sized host still fills. With an
        // auto-height host that percentage resolves to the content height in a browser.
        expect(getComputedStyle(host.shadowRoot!.querySelector("ha-card.station-host")!).height).toBe("100%");

        host.remove();
        panel.remove();
    });

    it("still fills a parent that gives the host a definite height", async () => {
        const host = await mountStation();
        host.style.height = "640px";
        await settle(host);

        const card = host.shadowRoot!.querySelector("ha-card.station-host") as HTMLElement;
        expect(getComputedStyle(host).height).toBe("640px");
        expect(getComputedStyle(card).height).toBe("100%");

        host.remove();
    });
});
