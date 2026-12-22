import type { XiaomiVacuumMapCard } from "../xiaomi-vacuum-map-card";
import { callServiceForReason, runSelection } from "../card/run";

export async function pressStationButton(card: XiaomiVacuumMapCard, entityId: string): Promise<void> {
    await callServiceForReason(card, "button", "press", { entity_id: entityId });
}

export async function selectStationOption(card: XiaomiVacuumMapCard, entityId: string, option: string): Promise<void> {
    await callServiceForReason(card, "select", "select_option", { entity_id: entityId, option });
}

export async function callStationVacuum(
    card: XiaomiVacuumMapCard,
    service: "start" | "pause" | "stop" | "return_to_base" | "locate",
): Promise<void> {
    const entityId = card._getCurrentPreset()?.entity;
    if (!entityId) return;
    await callServiceForReason(card, "vacuum", service, { entity_id: entityId });
}

export async function startStationRun(card: XiaomiVacuumMapCard): Promise<void> {
    await runSelection(card, false);
}
