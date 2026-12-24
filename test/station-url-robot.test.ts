import { afterEach, describe, expect, it } from "vitest";

import "../src/xiaomi-vacuum-map-card";
import { fixtureConfig, fixtureHass, loadSyntheticFixture, settle } from "./harness";
import type { VacuumStationCard } from "../src/station/host-card";
import {
    findRobotIndex,
    readUrlRobotIdentifier,
    robotNameKey,
    urlNamesCardRobot,
    writeRobotQuery,
} from "../src/station/url-robot";
const robots = [
    { name: "Upstairs", entity: "vacuum.upstairs" },
    { name: "Garage", entity: "vacuum.garage" },
    { name: "Küche", entity: "vacuum.kuche" },
];

function setUrl(path: string): void {
    history.replaceState(history.state, "", path);
}

afterEach(() => {
    setUrl("/");
});

describe("robot name keys", () => {
    it("normalises spaces, case, accents and punctuation to one key", () => {
        expect(robotNameKey("Upstairs Robot")).toBe("upstairs_robot");
        expect(robotNameKey("upstairs-robot")).toBe("upstairs_robot");
        expect(robotNameKey("Upstairs+Robot")).toBe("upstairs_robot");
        expect(robotNameKey("Küche")).toBe("kuche");
        expect(robotNameKey("Кухня")).toBe("кухня");
        expect(robotNameKey("客厅")).toBe("客厅");
        expect(robotNameKey("🤖")).toBe("");
        expect(robotNameKey("   ")).toBe("");
    });
});

describe("URL robot identifiers", () => {
    it("reads the query, then the hash parameter, then a bare hash", () => {
        expect(readUrlRobotIdentifier("?robot=garage", "", { live: false })).toBe("garage");
        expect(readUrlRobotIdentifier("", "#robot=garage", { live: false })).toBe("garage");
        expect(readUrlRobotIdentifier("", "#garage", { live: false })).toBe("garage");
        expect(readUrlRobotIdentifier("?robot=upstairs", "#garage", { live: false })).toBe("upstairs");
    });

    it("does not read a bare hash on a live navigation", () => {
        expect(readUrlRobotIdentifier("", "#garage", { live: true })).toBeUndefined();
        expect(readUrlRobotIdentifier("?robot=garage", "#upstairs", { live: true })).toBe("garage");
        expect(readUrlRobotIdentifier("", "#robot=garage", { live: true })).toBe("garage");
    });

    it("ignores empty, oversized, malformed and foreign hash values without throwing", () => {
        expect(readUrlRobotIdentifier("?robot=", "", { live: false })).toBeUndefined();
        expect(readUrlRobotIdentifier("?robot=%20", "", { live: false })).toBeUndefined();
        expect(readUrlRobotIdentifier(`?robot=${"a".repeat(256)}`, "", { live: false })).toBeUndefined();
        expect(readUrlRobotIdentifier("?robot=%", "", { live: false })).toBe("%");
        expect(readUrlRobotIdentifier("", "#", { live: false })).toBeUndefined();
        expect(readUrlRobotIdentifier("", "#robot=", { live: false })).toBeUndefined();
        expect(readUrlRobotIdentifier("", "#a=b", { live: false })).toBeUndefined();
        expect(readUrlRobotIdentifier("", "#%E0%A4%A", { live: false })).toBe("%E0%A4%A");
        expect(readUrlRobotIdentifier("?robot=Upstairs+Robot", "", { live: false })).toBe("Upstairs Robot");
        expect(readUrlRobotIdentifier("", "#Upstairs%20Robot", { live: false })).toBe("Upstairs Robot");
    });

    it("matches entity ids before names, and the first duplicate in list order", () => {
        expect(findRobotIndex(robots, "vacuum.garage")).toBe(1);
        expect(findRobotIndex(robots, "VACUUM.GARAGE")).toBe(1);
        expect(findRobotIndex(robots, "garage")).toBe(1);
        expect(findRobotIndex(robots, "kuche")).toBe(2);
        expect(findRobotIndex(robots, "Küche")).toBe(2);
        expect(findRobotIndex(robots, "missing")).toBeUndefined();
        expect(findRobotIndex(robots, "1")).toBeUndefined();

        const duplicates = [
            { name: "Garage", entity: "vacuum.one" },
            { name: "Garage", entity: "vacuum.two" },
        ];
        expect(findRobotIndex(duplicates, "garage")).toBe(0);
        expect(findRobotIndex(duplicates, "vacuum.two")).toBe(1);
    });

    it("lets a query that names nothing in this card fall through to a hash that does", () => {
        const identifier = ["?robot=other", "#garage"] as const;
        const fromQuery = readUrlRobotIdentifier(identifier[0], identifier[1], { live: false });
        expect(findRobotIndex(robots, fromQuery)).toBeUndefined();
        expect(urlNamesCardRobot(robots, identifier[0], identifier[1], { live: false })).toBe(true);
        expect(findRobotIndex(robots, readUrlRobotIdentifier("", "#garage", { live: false }))).toBe(1);
    });
});

describe("writing the robot query", () => {
    it("sets robot with replaceState and keeps the hash and other parameters", () => {
        setUrl("/dashboard-staging/vacuum?edit=1#garage");
        const before = history.state;
        writeRobotQuery(robots, 1);
        expect(location.pathname).toBe("/dashboard-staging/vacuum");
        expect(new URLSearchParams(location.search).get("edit")).toBe("1");
        expect(new URLSearchParams(location.search).get("robot")).toBe("garage");
        expect(location.hash).toBe("#garage");
        expect(history.state).toBe(before);
    });
});

describe("station host URL selection", () => {
    async function mount(path: string, count = 3): Promise<VacuumStationCard> {
        setUrl(path);
        const fixture = loadSyntheticFixture();
        const hass = fixtureHass(fixture);
        const base = fixtureConfig(fixture);
        const host = document.createElement("vacuum-station-card") as VacuumStationCard;
        host.setConfig({
            type: "custom:vacuum-station-card",
            robots: robots.slice(0, count).map(robot => ({
                ...base,
                name: robot.name,
                entity: robot.entity,
                station: { name: robot.name, model: "Test robot" },
            })),
        });
        document.body.appendChild(host);
        host.hass = hass;
        await settle(host);
        return host;
    }

    function selectedTab(host: VacuumStationCard): string | undefined {
        return host.shadowRoot?.querySelector(".robot-tab.selected")?.textContent?.trim();
    }

    it("opens the robot named by query or hash, and keeps the first robot otherwise", async () => {
        const byQuery = await mount("/dashboard-staging/vacuum?robot=garage");
        expect(selectedTab(byQuery)).toContain("Garage");
        byQuery.remove();

        const byHash = await mount("/dashboard-staging/vacuum#garage");
        expect(selectedTab(byHash)).toContain("Garage");
        byHash.remove();

        const byHashParam = await mount("/dashboard-staging/vacuum#robot=kuche");
        expect(selectedTab(byHashParam)).toContain("Küche");
        byHashParam.remove();

        const unknown = await mount("/dashboard-staging/vacuum?robot=missing#also-missing");
        expect(selectedTab(unknown)).toContain("Upstairs");
        unknown.remove();

        const fallthrough = await mount("/dashboard-staging/vacuum?robot=other#garage");
        expect(selectedTab(fallthrough)).toContain("Garage");
        fallthrough.remove();

        const plain = await mount("/dashboard-staging/vacuum");
        expect(selectedTab(plain)).toContain("Upstairs");
        expect(location.search).toBe("");
        plain.remove();
    });

    it("does not put an unknown URL value on the page", async () => {
        const host = await mount("/dashboard-staging/vacuum?robot=%3Cimg%20src=x%20onerror=alert(1)%3E");
        expect(selectedTab(host)).toContain("Upstairs");
        expect(host.shadowRoot?.innerHTML).not.toContain("onerror");
        expect(host.shadowRoot?.textContent).not.toContain("<img");
        host.remove();
    });

    it("switches on a live query change and ignores a live bare hash", async () => {
        const host = await mount("/dashboard-staging/vacuum");
        expect(selectedTab(host)).toContain("Upstairs");

        setUrl("/dashboard-staging/vacuum?robot=garage");
        window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
        await settle(host);
        expect(selectedTab(host)).toContain("Garage");

        setUrl("/dashboard-staging/vacuum?robot=garage#kuche");
        window.dispatchEvent(new Event("popstate"));
        await settle(host);
        expect(selectedTab(host)).toContain("Garage");

        const hashed = await mount("/dashboard-staging/vacuum");
        setUrl("/dashboard-staging/vacuum#garage");
        window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
        await settle(hashed);
        expect(selectedTab(hashed)).toContain("Upstairs");
        hashed.remove();
        host.remove();
    });

    it("writes ?robot= on a tab click only when the URL already named one of this card's robots", async () => {
        const host = await mount("/dashboard-staging/vacuum#garage");
        expect(selectedTab(host)).toContain("Garage");
        const tabs = host.shadowRoot?.querySelectorAll(".robot-tab") ?? [];
        (tabs[2] as HTMLButtonElement).click();
        await settle(host);
        expect(selectedTab(host)).toContain("Küche");
        expect(new URLSearchParams(location.search).get("robot")).toBe("kuche");
        expect(location.hash).toBe("#garage");

        host.remove();

        const untouched = await mount("/dashboard-staging/vacuum");
        const otherTabs = untouched.shadowRoot?.querySelectorAll(".robot-tab") ?? [];
        (otherTabs[1] as HTMLButtonElement).click();
        await settle(untouched);
        expect(selectedTab(untouched)).toContain("Garage");
        expect(location.search).toBe("");
        untouched.remove();
    });

    it("keeps the tab choice after a hash arrival, a tab click and a reconnect", async () => {
        const host = await mount("/dashboard-staging/vacuum#garage");
        const tabs = host.shadowRoot?.querySelectorAll(".robot-tab") ?? [];
        (tabs[0] as HTMLButtonElement).click();
        await settle(host);
        expect(selectedTab(host)).toContain("Upstairs");

        host.remove();
        document.body.appendChild(host);
        await settle(host);
        expect(selectedTab(host)).toContain("Upstairs");
        host.remove();
    });

    it("ignores the URL in the editor preview", async () => {
        setUrl("/dashboard-staging/vacuum?robot=garage");
        const fixture = loadSyntheticFixture();
        const hass = fixtureHass(fixture);
        const base = fixtureConfig(fixture);
        const preview = document.createElement("hui-card");
        preview.setAttribute("preview", "");
        const host = document.createElement("vacuum-station-card") as VacuumStationCard;
        host.setConfig({
            type: "custom:vacuum-station-card",
            robots: robots.map(robot => ({
                ...base,
                name: robot.name,
                entity: robot.entity,
                station: { name: robot.name, model: "Test robot" },
            })),
        });
        host.preview = true;
        preview.appendChild(host);
        document.body.appendChild(preview);
        host.hass = hass;
        await settle(host);
        expect(host.shadowRoot?.querySelector(".robot-tab.selected")?.textContent).toContain("Upstairs");
        const tabs = host.shadowRoot?.querySelectorAll(".robot-tab") ?? [];
        (tabs[1] as HTMLButtonElement).click();
        await settle(host);
        expect(host.shadowRoot?.querySelector(".robot-tab.selected")?.textContent).toContain("Garage");
        expect(new URLSearchParams(location.search).get("robot")).toBe("garage");
        preview.remove();
    });

    it("keeps the chosen robot when more-info rewrites the query", async () => {
        const host = await mount("/dashboard-staging/vacuum?robot=garage");
        const tabs = host.shadowRoot?.querySelectorAll(".robot-tab") ?? [];
        (tabs[0] as HTMLButtonElement).click();
        await settle(host);
        expect(selectedTab(host)).toContain("Upstairs");
        setUrl("/dashboard-staging/vacuum?robot=upstairs&more-info-entity-id=vacuum.garage");
        window.dispatchEvent(new Event("popstate"));
        await settle(host);
        expect(selectedTab(host)).toContain("Upstairs");
        setUrl("/dashboard-staging/vacuum?robot=upstairs");
        window.dispatchEvent(new Event("popstate"));
        await settle(host);
        expect(selectedTab(host)).toContain("Upstairs");
        host.remove();
    });

    it("ignores the URL on a single-robot card", async () => {
        const host = await mount("/dashboard-staging/vacuum?robot=garage#garage", 1);
        expect(host.shadowRoot?.querySelectorAll(".robot-tab")).toHaveLength(0);
        expect(location.search).toBe("?robot=garage");
        host.remove();
    });
});
