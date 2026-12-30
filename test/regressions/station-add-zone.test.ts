import { afterEach, describe, expect, it, vi } from "vitest";

import type { MapModeConfig, XiaomiVacuumMapCardConfig } from "../../src/types/types";
import type { CardHandle, MockHass } from "../harness";
import {
    fixtureConfig,
    fixtureHass,
    loadSyntheticFixture,
    mountCard,
    settle,
    useHarnessClock,
    withState,
} from "../harness";

/**
 * The station layout hides the map card's control bar and moves Start and repeats to its own
 * bottom bar. The `+` that adds a zone stayed behind in the hidden bar, so a station card's Zone
 * mode could clean only the one zone it opens with, and a deleted zone could not be added back.
 *
 * The suite missed it because the zone tests mount the plain map card, and the station tests never
 * looked for the zone controls.
 */

const SERVICE_CALL = {
    service: "vacuum.send_command",
    service_data: { entity_id: "[[entity_id]]", command: "zone", params: "[[selection]]" },
};

function mode(selectionType: string, maxSelections = 3): MapModeConfig {
    return {
        name: selectionType,
        icon: "mdi:select-drag",
        selection_type: selectionType,
        repeats_type: "NONE",
        max_selections: maxSelections,
        service_call_schema: SERVICE_CALL,
    } as MapModeConfig;
}

const mounted: CardHandle[] = [];

async function mount(modes: MapModeConfig[]): Promise<CardHandle> {
    useHarnessClock();
    const fixture = loadSyntheticFixture();
    const card = await mountCard(
        {
            ...fixtureConfig(fixture),
            map_modes: modes,
            tiles: [],
            icons: [],
            persist_map_view: false,
            station: { name: "Upstairs" },
        } as XiaomiVacuumMapCardConfig,
        fixtureHass(fixture) as MockHass,
    );
    mounted.push(card);
    await card.fireMapLoad();
    await settle(card.element);
    return card;
}

function addZoneButton(card: CardHandle): HTMLButtonElement | null {
    return card.shadowRoot.querySelector<HTMLButtonElement>('.station-dockbar button[aria-label="Add zone"]');
}

async function press(card: CardHandle, button: HTMLElement | null | undefined): Promise<void> {
    expect(button).toBeTruthy();
    button!.click();
    await settle(card.element);
}

afterEach(async () => {
    for (const card of mounted.splice(0)) await card.cleanup();
});

describe("adding zones on the station card", () => {
    it.each(["MANUAL_RECTANGLE", "MANUAL_ROTATABLE_RECTANGLE"])(
        "adds zones from the bottom bar in %s up to max_selections",
        async selectionType => {
            const card = await mount([mode(selectionType)]);
            expect(card.element.selectedManualRectangles).toHaveLength(1);

            await press(card, addZoneButton(card));
            expect(card.element.selectedManualRectangles).toHaveLength(2);
            expect(card.shadowRoot.querySelectorAll(".manual-rectangle-wrapper")).toHaveLength(2);

            for (let count = 0; count < 3; count++) await press(card, addZoneButton(card));
            expect(card.element.selectedManualRectangles).toHaveLength(3);
        },
    );

    it("brings a zone back after the only one was deleted", async () => {
        const card = await mount([mode("MANUAL_RECTANGLE", 1)]);
        card.shadowRoot
            .querySelector(".manual-rectangle-delete-circle")
            ?.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, composed: true }));
        await settle(card.element);
        expect(card.element.selectedManualRectangles).toHaveLength(0);

        await press(card, addZoneButton(card));
        expect(card.element.selectedManualRectangles).toHaveLength(1);
    });

    it("shows the control only while a drawn-zone mode is selected", async () => {
        const card = await mount([mode("ROOM"), mode("MANUAL_RECTANGLE"), mode("PREDEFINED_RECTANGLE")]);
        const modes = () => [...card.shadowRoot.querySelectorAll<HTMLButtonElement>(".station-map-modes button")];
        expect(addZoneButton(card)).toBeNull();

        await press(card, modes()[1]);
        expect(addZoneButton(card)).not.toBeNull();

        await press(card, modes()[2]);
        expect(addZoneButton(card)).toBeNull();
    });

    it("sits between repeats and Locate", async () => {
        const card = await mount([{ ...mode("MANUAL_RECTANGLE"), repeats_type: "REPEAT", max_repeats: 3 }]);
        const buttons = [...card.shadowRoot.querySelectorAll(".station-dockbar > button")].map(button =>
            button.getAttribute("aria-label"),
        );
        expect(buttons).toEqual([null, "Repeats 1", "Add zone", "Locate"]);
        expect(addZoneButton(card)?.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:plus");
        expect(addZoneButton(card)?.textContent?.trim()).toBe("Zone");
    });

    it("is hidden while the map is not calibrated", async () => {
        useHarnessClock();
        const fixture = loadSyntheticFixture();
        const hass = withState(fixtureHass(fixture) as MockHass, "sensor.vacuum_calibration", {
            state: "unavailable",
        }).hass;
        const uncalibrated = await mountCard(
            {
                ...fixtureConfig(fixture),
                map_modes: [mode("MANUAL_RECTANGLE")],
                tiles: [],
                icons: [],
                persist_map_view: false,
                station: { name: "Upstairs" },
                calibration_source: { entity: "sensor.vacuum_calibration" },
            } as XiaomiVacuumMapCardConfig,
            hass,
        );
        mounted.push(uncalibrated);
        await settle(uncalibrated.element);
        expect(uncalibrated.shadowRoot.querySelector(".station-dockbar")).not.toBeNull();
        expect(uncalibrated.element.coordinatesConverter?.calibrated).toBeFalsy();
        expect(addZoneButton(uncalibrated)).toBeNull();
    });

    it("sends every added zone with Start", async () => {
        const card = await mount([mode("MANUAL_RECTANGLE")]);
        await press(card, addZoneButton(card));
        await press(card, card.shadowRoot.querySelector<HTMLButtonElement>(".station-start"));
        await settle(card.element, 400);
        const calls = vi.mocked(card.hass.callService).mock.calls.filter(call => call[1] === "send_command");
        expect(calls).toHaveLength(1);
        expect((calls[0][2] as { params: unknown[] }).params).toHaveLength(2);
    });
});
