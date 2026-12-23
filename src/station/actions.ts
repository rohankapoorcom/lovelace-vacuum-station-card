import type { XiaomiVacuumMapCard } from "../xiaomi-vacuum-map-card";
import { callServiceForReason, runSelection } from "../card/run";
import { SelectionType } from "../model/map_mode/selection-type";

export async function pressStationButton(card: XiaomiVacuumMapCard, entityId: string): Promise<void> {
    await callServiceForReason(card, "button", "press", { entity_id: entityId });
}

export async function selectStationOption(card: XiaomiVacuumMapCard, entityId: string, option: string): Promise<void> {
    await callServiceForReason(card, "select", "select_option", { entity_id: entityId, option });
}

export async function setStationSchedule(card: XiaomiVacuumMapCard, entityId: string, enabled: boolean): Promise<void> {
    await callServiceForReason(card, "automation", enabled ? "turn_on" : "turn_off", { entity_id: entityId });
}

export async function callStationVacuum(
    card: XiaomiVacuumMapCard,
    service: "start" | "pause" | "stop" | "return_to_base" | "locate",
): Promise<void> {
    const entityId = card._getCurrentPreset()?.entity;
    if (!entityId) return;
    await callServiceForReason(card, "vacuum", service, { entity_id: entityId });
}

export function stationStartsAllRooms(card: XiaomiVacuumMapCard): boolean {
    const mode = card._getCurrentMode();
    return mode?.selectionType === SelectionType.ROOM && (card.selectedRooms?.length ?? 0) === 0;
}

export async function startStationRun(card: XiaomiVacuumMapCard): Promise<void> {
    if (stationStartsAllRooms(card)) {
        await callStationVacuum(card, "start");
        return;
    }
    await runSelection(card, false);
}
