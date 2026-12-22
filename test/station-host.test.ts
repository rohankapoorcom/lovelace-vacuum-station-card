import { describe, expect, it } from "vitest";

import "../src/xiaomi-vacuum-map-card";
import { fixtureConfig, fixtureHass, loadSyntheticFixture, settle } from "./harness";
import type { VacuumStationCard } from "../src/station/host-card";

function robotsOf(count: number, base: ReturnType<typeof fixtureConfig>) {
    return Array.from({ length: count }, (_, index) => ({
        ...base,
        name: `Robot ${index + 1}`,
        station: { name: `Robot ${index + 1}`, model: "Test robot" },
    }));
}

describe("vacuum station host", () => {
    it.each([1, 2, 5, 6])("mounts one map for a %s-robot list", async count => {
        const fixture = loadSyntheticFixture();
        const hass = fixtureHass(fixture);
        const robots = robotsOf(count, fixtureConfig(fixture));

        const host = document.createElement("vacuum-station-card") as VacuumStationCard;
        document.body.appendChild(host);
        host.setConfig({ type: "custom:vacuum-station-card", robots });
        host.hass = hass;
        await settle(host);

        const tabs = host.shadowRoot?.querySelectorAll(".robot-tab") ?? [];
        expect(tabs).toHaveLength(count === 1 ? 0 : count);
        expect(host.shadowRoot?.querySelectorAll("better-xiaomi-vacuum-map-card")).toHaveLength(1);

        if (count > 1) {
            const inner = host.shadowRoot?.querySelector("better-xiaomi-vacuum-map-card");
            (tabs[count - 1] as HTMLButtonElement).click();
            await settle(host);
            expect(host.shadowRoot?.querySelectorAll("better-xiaomi-vacuum-map-card")).toHaveLength(1);
            expect(tabs[count - 1]?.textContent).toContain(`Robot ${count}`);
            expect(inner?.shadowRoot?.querySelector(".station-title")).toBeNull();
            expect(inner?.shadowRoot?.textContent).toContain("Test robot");
        }

        host.remove();
    });
});
