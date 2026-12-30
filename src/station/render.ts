import { html, nothing, type TemplateResult } from "lit";

import type { XiaomiVacuumMapCard } from "../xiaomi-vacuum-map-card";
import { setCurrentMode } from "../card/selection";
import { addRectangle } from "../card/zones";
import { computeEntityName } from "../entity-name";
import { RepeatsType } from "../model/map_mode/repeats-type";
import { SelectionType } from "../model/map_mode/selection-type";
import type { MapMode } from "../model/map_mode/map-mode";
import {
    callStationVacuum,
    pressStationButton,
    selectStationOption,
    setStationSchedule,
    startStationRun,
    stationStartsAllRooms,
} from "./actions";
import { entityExists, entityState, presentConsumables, selectOptions } from "./entities";
import {
    batteryIcon,
    cleanedAreaLabel,
    cleaningTimeLabel,
    dockStatusLabel,
    isActiveError,
    isConsumableDue,
    lastRunLabel,
    mopAttachmentLabel,
    optionIcon,
    optionLabel,
    consumableMax,
    remainingLabel,
    remainingRatio,
    vacuumPulseState,
    vacuumStatusLabel,
    windowFillClass,
    windowFillPercent,
    windowStatusLabel,
} from "./labels";
import type { StationConfig } from "./types";

function windowTile(
    hass: XiaomiVacuumMapCard["hass"],
    label: string,
    icon: string,
    entityId: string | undefined,
): TemplateResult | typeof nothing {
    const entity = entityState(hass, entityId);
    if (!entity) return nothing;
    const fill = windowFillPercent(entity.state);
    return html`
        <div class="station-panel station-window">
            <ha-icon class="station-window-icon" icon=${icon}></ha-icon>
            <div class="station-kicker">${label}</div>
            <div class="station-window-state">${windowStatusLabel(entity.state)}</div>
            ${
                fill === undefined
                    ? nothing
                    : html`<div class="station-window-fill ${windowFillClass(fill)}">
                          <span style="width: ${fill}%"></span>
                      </div>`
            }
        </div>
    `;
}

function dockAction(
    card: XiaomiVacuumMapCard,
    label: string,
    icon: string,
    entityId: string | undefined,
    stopEntityId: string | undefined,
    running: boolean,
): TemplateResult | typeof nothing {
    if (!entityExists(card.hass, entityId) && !(running && entityExists(card.hass, stopEntityId))) return nothing;
    const actionEntity = running ? stopEntityId : entityId;
    const actionLabel = running ? "Stop" : label;
    const actionIcon = running ? "mdi:stop" : icon;
    const disabled = !actionEntity || !entityExists(card.hass, actionEntity);
    return html`
        <button
            class="station-button ${running ? "primary" : ""}"
            title=${actionLabel}
            aria-label=${actionLabel}
            ?disabled=${disabled}
            @click=${() => {
                if (actionEntity) void pressStationButton(card, actionEntity);
            }}>
            <ha-icon icon=${actionIcon}></ha-icon>
            <span>${actionLabel}</span>
        </button>
    `;
}

function renderVacuumGlyph(state: string | undefined): TemplateResult {
    const pulse = vacuumPulseState(state);
    return html`
        <div class="station-robot ${pulse}" aria-hidden="true">
            <span class="station-robot-ring"></span>
            <svg class="station-robot-body" viewBox="0 0 64 64">
                <circle cx="32" cy="30" r="22"></circle>
                <circle class="station-robot-lidar" cx="32" cy="30" r="7"></circle>
                <rect x="18" y="50" width="28" height="8" rx="4"></rect>
            </svg>
        </div>
    `;
}

export function renderStationColumn(card: XiaomiVacuumMapCard, station: StationConfig): TemplateResult {
    const vacuum = entityState(card.hass, card._getCurrentPreset()?.entity);
    const battery = entityState(card.hass, station.battery);
    const error = entityState(card.hass, station.error);
    const dockStatus = entityState(card.hass, station.dock_status)?.state;
    const mop = mopAttachmentLabel(entityState(card.hass, station.mop_attached)?.state);
    const areaEntity = entityState(card.hass, station.last_run?.area);
    const timeEntity = entityState(card.hass, station.last_run?.time);
    const lastRun = lastRunLabel(
        vacuum?.state,
        cleanedAreaLabel(
            areaEntity?.state,
            typeof areaEntity?.attributes.unit_of_measurement === "string"
                ? areaEntity.attributes.unit_of_measurement
                : undefined,
        ),
        cleaningTimeLabel(
            timeEntity?.state,
            typeof timeEntity?.attributes.unit_of_measurement === "string"
                ? timeEntity.attributes.unit_of_measurement
                : undefined,
        ),
    );
    const washing = dockStatus === "cleaning";
    const drying = dockStatus === "drying";
    return html`
        <div class="station-column">
            <div class="station-panel station-identity">
                ${renderVacuumGlyph(vacuum?.state)}
                <div class="station-identity-copy">
                    <div class="station-kicker">${station.model ?? "Robot"}</div>
                    ${station.hide_name ? nothing : html`<div class="station-title">${station.name ?? "Vacuum"}</div>`}
                    <div class="station-status-row">
                        <span>${vacuumStatusLabel(vacuum?.state)}</span>
                        ${
                            battery
                                ? html`<span class="station-battery-value">
                                      <ha-icon icon=${batteryIcon(battery.state)}></ha-icon>
                                      ${battery.state}%
                                  </span>`
                                : nothing
                        }
                    </div>
                    ${mop ? html`<div class="station-muted">${mop}</div>` : nothing}
                    ${lastRun ? html`<div class="station-muted station-last-run">${lastRun}</div>` : nothing}
                    ${isActiveError(error?.state) ? html`<div class="station-error">${error?.state}</div>` : nothing}
                </div>
            </div>
            <div class="station-windows">
                ${windowTile(card.hass, "Clean water", "mdi:water", station.windows?.clean_water)}
                ${windowTile(card.hass, "Dirty water", "mdi:water-opacity", station.windows?.dirty_water)}
                ${windowTile(card.hass, "Dust bag", "mdi:delete-variant", station.windows?.dust_bag)}
                ${windowTile(card.hass, "Detergent", "mdi:spray-bottle", station.windows?.detergent)}
            </div>
            ${renderStationSchedule(card, station.schedule)}
            <div class="station-panel">
                <div class="station-status-row">
                    <span class="station-kicker">Dock</span>
                    <span>${dockStatusLabel(dockStatus)}</span>
                </div>
                <div class="station-actions">
                    ${dockAction(card, "Empty", "mdi:delete-empty", station.dock?.empty, undefined, false)}
                    ${dockAction(card, "Wash", "mdi:washing-machine", station.dock?.wash, station.dock?.wash_stop, washing)}
                    ${dockAction(card, "Dry", "mdi:tumble-dryer", station.dock?.dry, station.dock?.dry_stop, drying)}
                </div>
            </div>
        </div>
    `;
}

function renderStationSchedule(
    card: XiaomiVacuumMapCard,
    entityId: string | undefined,
): TemplateResult | typeof nothing {
    const entity = entityState(card.hass, entityId);
    if (!entity || !entityId) return nothing;
    const enabled = entity.state === "on";
    const name = computeEntityName(card.hass, entity) ?? "Cleaning schedule";
    return html`
        <div class="station-panel station-schedule">
            <div class="station-kicker">Schedule</div>
            <div class="station-status-row">
                <span class="station-schedule-name">${name}</span>
                <button
                    class="station-toggle ${enabled ? "on" : ""}"
                    role="switch"
                    aria-checked=${enabled ? "true" : "false"}
                    aria-label=${name}
                    @click=${() => {
                        void setStationSchedule(card, entityId, !enabled);
                    }}>
                    <span class="station-toggle-thumb"></span>
                </button>
            </div>
        </div>
    `;
}

export function renderStationPaneSwitch(card: XiaomiVacuumMapCard): TemplateResult {
    return html`
        <div class="station-pane-switch">
            <button
                class=${card.stationPane === "map" ? "selected" : ""}
                @click=${() => {
                    card.stationPane = "map";
                    card.stationMenu = undefined;
                }}>
                Map
            </button>
            <button
                class=${card.stationPane === "care" ? "selected" : ""}
                @click=${() => {
                    card.stationPane = "care";
                    card.stationMenu = undefined;
                }}>
                Care
            </button>
        </div>
    `;
}

function renderSelect(
    card: XiaomiVacuumMapCard,
    kind: "fan" | "water",
    entityId: string | undefined,
): TemplateResult | typeof nothing {
    const entity = entityState(card.hass, entityId);
    if (!entity || !entityId) return nothing;
    const options = selectOptions(entity);
    const current = entity.state;
    const open = card.stationMenu === kind;
    return html`
        <div class="station-select">
            <button
                class="station-select-button"
                aria-expanded=${open ? "true" : "false"}
                @click=${() => {
                    card.stationMenu = open ? undefined : kind;
                }}>
                <ha-icon icon=${optionIcon(kind, current)}></ha-icon>
                <span>${optionLabel(kind, current)}</span>
            </button>
            ${
                open
                    ? html`
                      <div class="station-menu" role="listbox">
                          ${options.map(
                              option => html`
                                  <button
                                      class=${option === current ? "selected" : ""}
                                      @click=${() => {
                                          card.stationMenu = undefined;
                                          void selectStationOption(card, entityId, option);
                                      }}>
                                      <ha-icon icon=${optionIcon(kind, option)}></ha-icon>
                                      <span>${optionLabel(kind, option)}</span>
                                  </button>
                              `,
                          )}
                      </div>
                  `
                    : nothing
            }
        </div>
    `;
}

export function renderStationMapHeader(
    _card: XiaomiVacuumMapCard,
    _station: StationConfig,
): TemplateResult | typeof nothing {
    return nothing;
}

function startCaption(card: XiaomiVacuumMapCard): string {
    const rooms = card.selectedRooms ?? [];
    if (rooms.length === 1) return "1 room";
    if (rooms.length > 1) return `${rooms.length} rooms`;
    if (stationStartsAllRooms(card)) return "All rooms";
    const mode = card._getCurrentMode();
    return mode ? `Select ${stationMapModeLabel(mode).toLowerCase()}` : "Select rooms";
}

function stationMapModeLabel(mode: MapMode): string {
    if (typeof mode.config.name === "string" && mode.config.name.length > 0) return mode.name;
    switch (mode.selectionType) {
        case SelectionType.ROOM:
            return "Rooms";
        case SelectionType.MANUAL_RECTANGLE:
        case SelectionType.PREDEFINED_RECTANGLE:
        case SelectionType.MANUAL_ROTATABLE_RECTANGLE:
            return "Zone";
        case SelectionType.MANUAL_POINT:
        case SelectionType.PREDEFINED_POINT:
            return "Go to";
        default:
            return mode.name;
    }
}

export function renderStationMapModes(card: XiaomiVacuumMapCard): TemplateResult | typeof nothing {
    if (card.modes.length <= 1) return nothing;
    return html`
        <div class="station-map-modes station-segments" role="group" aria-label="Map mode">
            ${card.modes.map((item, index) => {
                const label = stationMapModeLabel(item);
                const selected = index === card.selectedMode;
                return html`
                    <button
                        class=${selected ? "selected" : ""}
                        title=${label}
                        aria-label=${label}
                        aria-pressed=${selected ? "true" : "false"}
                        @click=${(event: Event) => {
                            event.stopPropagation();
                            card.stationMenu = undefined;
                            setCurrentMode(card, index);
                        }}>
                        <ha-icon icon=${item.icon}></ha-icon>
                        <span>${label}</span>
                    </button>
                `;
            })}
        </div>
    `;
}

function renderModeSegments(card: XiaomiVacuumMapCard, entityId: string | undefined): TemplateResult | typeof nothing {
    const entity = entityState(card.hass, entityId);
    if (!entity || !entityId) return nothing;
    const options = selectOptions(entity);
    if (options.length === 0) return nothing;
    return html`
        <div class="station-segments" role="group" aria-label="Cleaning mode">
            ${options.map(
                option => html`
                    <button
                        class=${option === entity.state ? "selected" : ""}
                        title=${optionLabel("mode", option)}
                        aria-label=${optionLabel("mode", option)}
                        @click=${() => {
                            void selectStationOption(card, entityId, option);
                        }}>
                        <ha-icon icon=${optionIcon("mode", option)}></ha-icon>
                        <span>${optionLabel("mode", option)}</span>
                    </button>
                `,
            )}
        </div>
    `;
}

/**
 * The station layout hides the map card's own control bar, so the `+` that adds a zone lives in
 * the bottom bar while a drawn-zone mode is on the map.
 */
function renderAddZone(card: XiaomiVacuumMapCard, mode: MapMode | undefined): TemplateResult | typeof nothing {
    if (!mode?.isManualRectangleSelection() || !card.coordinatesConverter?.calibrated) return nothing;
    return html`
        <button
            class="station-round station-add-zone"
            title="Add zone"
            aria-label="Add zone"
            @click=${() => {
                addRectangle(card);
            }}>
            <ha-icon icon="mdi:plus"></ha-icon>
            <span>Zone</span>
        </button>
    `;
}

export function renderStationBottomBar(card: XiaomiVacuumMapCard, station: StationConfig): TemplateResult {
    const vacuum = entityState(card.hass, card._getCurrentPreset()?.entity);
    const state = vacuum?.state;
    const running = state === "cleaning" || state === "returning";
    const paused = state === "paused";
    const showStop = state === "cleaning" || state === "paused";
    const showHome = Boolean(state) && state !== "docked" && state !== "returning";
    const startLabel = running ? "Pause" : paused ? "Resume" : "Start";
    const startIcon = running ? "mdi:pause" : "mdi:play";
    const mode = card._getCurrentMode();
    return html`
        <div class="station-dockbar">
            <button
                class="station-start"
                @click=${() => {
                    if (running) void callStationVacuum(card, "pause");
                    else if (paused) void callStationVacuum(card, "start");
                    else void startStationRun(card);
                }}>
                <ha-icon icon=${startIcon}></ha-icon>
                <span class="station-start-copy">
                    <span class="station-start-label">${startLabel}</span>
                    <span class="station-start-detail">${startCaption(card)}</span>
                </span>
            </button>
            ${
                showStop
                    ? html`
                          <button
                              class="station-round"
                              title="Stop"
                              aria-label="Stop"
                              @click=${() => {
                                  void callStationVacuum(card, "stop");
                              }}>
                              <ha-icon icon="mdi:stop"></ha-icon>
                          </button>
                      `
                    : nothing
            }
            ${
                showHome
                    ? html`
                          <button
                              class="station-round"
                              title="Home"
                              aria-label="Home"
                              @click=${() => {
                                  void callStationVacuum(card, "return_to_base");
                              }}>
                              <ha-icon icon="mdi:home"></ha-icon>
                          </button>
                      `
                    : nothing
            }
            ${
                mode && mode.repeatsType !== RepeatsType.NONE
                    ? html`
                          <button
                              class="station-round"
                              title="Repeats"
                              aria-label="Repeats ${card.repeats}"
                              @click=${() => {
                                  const max = mode.maxRepeats || 1;
                                  card.repeats = (card.repeats % max) + 1;
                                  card.requestUpdate();
                              }}>
                              ×${card.repeats}
                          </button>
                      `
                    : nothing
            }
            ${renderAddZone(card, mode)}
            <button
                class="station-round"
                title="Locate"
                aria-label="Locate"
                @click=${() => {
                    void callStationVacuum(card, "locate");
                }}>
                <ha-icon icon="mdi:map-marker"></ha-icon>
            </button>
            ${renderModeSegments(card, station.selects?.mode)}
            <div class="station-bar-settings">
                ${renderSelect(card, "fan", station.selects?.fan)}
                ${renderSelect(card, "water", station.selects?.water)}
            </div>
        </div>
    `;
}

export function renderStationCare(
    card: XiaomiVacuumMapCard,
    station: StationConfig,
    otherDue: string[] = [],
): TemplateResult {
    const rows = presentConsumables(card.hass, station.consumables);
    const mop = mopAttachmentLabel(entityState(card.hass, station.mop_attached)?.state);
    return html`
        <div class="station-care station-panel">
            <div class="station-title">Care</div>
            <div class="station-care-list">
                ${rows.map(consumable => {
                    const entity = entityState(card.hass, consumable.entity);
                    const state = entity?.state ?? "";
                    const unit = consumable.unit ?? "minutes";
                    const due = isConsumableDue(state, unit);
                    const ratio = remainingRatio(state, unit, consumableMax(consumable.name, unit, consumable.max));
                    const resetExists = entityExists(card.hass, consumable.reset);
                    return html`
                        <div class="station-care-row">
                            <div style="flex: 1; min-width: 0;">
                                <div class="station-status-row">
                                    <span>${consumable.name}</span>
                                    <span class=${due ? "station-due" : "station-muted"}
                                        >${remainingLabel(state, unit)}</span
                                    >
                                </div>
                                ${
                                    ratio === undefined
                                        ? nothing
                                        : html`<div class="station-care-bar ${due ? "due" : ""}">
                                          <span style="width: ${Math.round(ratio * 100)}%"></span>
                                      </div>`
                                }
                            </div>
                            <button
                                class="station-reset"
                                ?disabled=${!resetExists}
                                @click=${() => {
                                    if (consumable.reset) void pressStationButton(card, consumable.reset);
                                }}>
                                Reset
                            </button>
                        </div>
                    `;
                })}
                ${
                    rows.length === 0 && mop
                        ? html`<div class="station-care-row"><span>Mop</span><span class="station-muted">${mop}</span></div>`
                        : nothing
                }
            </div>
            ${
                otherDue.length > 0
                    ? html`<div class="station-muted">
                          ${otherDue.join(", ")} ${otherDue.length === 1 ? "needs" : "need"} care
                      </div>`
                    : nothing
            }
        </div>
    `;
}
