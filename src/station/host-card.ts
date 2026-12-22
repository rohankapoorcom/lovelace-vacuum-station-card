import { CSSResultGroup, html, LitElement, nothing, type PropertyValues, type TemplateResult } from "lit";
import { customElement, property, state } from "lit/decorators.js";

import type { HomeAssistantFixed } from "../types/fixes";
import type { XiaomiVacuumMapCard } from "../xiaomi-vacuum-map-card";
import { CARD_CUSTOM_ELEMENT_NAME } from "../const";
import { otherRobotsDue, robotNeedsAttention } from "./attention";
import { robotCardConfig, validateStationCardConfig } from "./config";
import { stationHostStyles } from "./styles";
import type { StationRobotConfig, VacuumStationCardConfig } from "./types";

export const STATION_CARD_CUSTOM_ELEMENT_NAME = "vacuum-station-card";

const windowWithCards = window as unknown as Window & { customCards: unknown[] };
windowWithCards.customCards = windowWithCards.customCards || [];
windowWithCards.customCards.push({
    type: STATION_CARD_CUSTOM_ELEMENT_NAME,
    name: "Vacuum Station Card",
    description: "Station, dock, care, and map for one or more robot vacuums.",
});

@customElement(STATION_CARD_CUSTOM_ELEMENT_NAME)
export class VacuumStationCard extends LitElement {
    @property({ attribute: false }) public hass?: HomeAssistantFixed;
    @state() private config?: VacuumStationCardConfig;
    @state() private configErrors: string[] = [];
    @state() private selectedIndex = 0;
    private inner?: XiaomiVacuumMapCard;
    private appliedRobot?: StationRobotConfig;
    private prefetchedMaps = new Set<string>();
    private readonly _onViewportChange = (): void => {
        this._syncLandscapeHeight();
    };

    public setConfig(config: VacuumStationCardConfig): void {
        this.configErrors = validateStationCardConfig(config);
        this.config = config;
        if (this.selectedIndex >= (config.robots?.length ?? 0)) this.selectedIndex = 0;
        this._syncInner();
        this.requestUpdate();
    }

    public getCardSize(): number {
        return 12;
    }

    public override connectedCallback(): void {
        super.connectedCallback();
        window.addEventListener("resize", this._onViewportChange);
    }

    public override disconnectedCallback(): void {
        window.removeEventListener("resize", this._onViewportChange);
        super.disconnectedCallback();
    }

    protected override updated(changed: PropertyValues): void {
        if (changed.has("hass") || changed.has("selectedIndex") || changed.has("config")) {
            this._prefetchMaps();
            this._syncInner();
        }
        requestAnimationFrame(() => this._syncLandscapeHeight());
    }

    protected override render(): TemplateResult {
        if (this.configErrors.length > 0) {
            return html`<ha-card class="station-host"
                ><div class="station-host-error">${this.configErrors.join(" ")}</div></ha-card
            >`;
        }
        const robots = this.config?.robots ?? [];
        return html`
            <ha-card class="station-host">
                ${this.config?.title ? html`<h1 class="station-host-title">${this.config.title}</h1>` : nothing}
                ${
                    robots.length > 1
                        ? html`<div class="robot-tabs" role="tablist">
                          ${robots.map((robot, index) => this._renderTab(robot, index))}
                      </div>`
                        : nothing
                }
                ${this.inner ?? nothing}
            </ha-card>
        `;
    }

    static override get styles(): CSSResultGroup {
        return stationHostStyles;
    }

    private _renderTab(robot: StationRobotConfig, index: number): TemplateResult {
        const selected = index === this.selectedIndex;
        const attention = robotNeedsAttention(this.hass, robot);
        return html`
            <button
                class="robot-tab ${selected ? "selected" : ""}"
                role="tab"
                aria-selected=${selected ? "true" : "false"}
                @click=${() => {
                    this.selectedIndex = index;
                }}>
                ${attention ? html`<span class="robot-tab-dot" title="Needs attention"></span>` : nothing}
                ${robot.name}
            </button>
        `;
    }

    private _syncInner(): void {
        const robot = this.config?.robots?.[this.selectedIndex];
        if (!robot || this.configErrors.length > 0) {
            this.inner = undefined;
            this.appliedRobot = undefined;
            return;
        }
        if (!this.inner) {
            this.inner = document.createElement(CARD_CUSTOM_ELEMENT_NAME);
            this.inner.embedded = true;
        }
        if (this.appliedRobot !== robot) {
            this.inner.setConfig(robotCardConfig(robot, (this.config?.robots.length ?? 0) > 1));
            this.appliedRobot = robot;
        }
        this.inner.stationOtherDue = otherRobotsDue(this.hass, this.config?.robots ?? [], this.selectedIndex);
        if (this.hass) this.inner.hass = this.hass;
    }

    private _syncLandscapeHeight(): void {
        if (typeof window.matchMedia !== "function") return;
        const landscape = window.matchMedia("(min-width: 1200px) and (orientation: landscape)").matches;
        if (!landscape) {
            if (this.style.height) this.style.height = "";
            return;
        }
        if (this.style.height) this.style.height = "";
        const sidebar = this._findSidebarLayout();
        if (!sidebar) return;
        const height = Math.round(sidebar.getBoundingClientRect().bottom - this.getBoundingClientRect().top - 8);
        if (height > 0) this.style.height = `${height}px`;
    }

    private _findSidebarLayout(): HTMLElement | undefined {
        const hostLeft = this.getBoundingClientRect().left;
        const visit = (root: ParentNode): HTMLElement | undefined => {
            for (const el of root.querySelectorAll?.("*") ?? []) {
                if (el instanceof HTMLElement && el.tagName === "LAYOUT-CARD") {
                    const rect = el.getBoundingClientRect();
                    if (rect.width > 200 && rect.width < 500 && rect.right <= hostLeft + 8) return el;
                }
                if (el.shadowRoot) {
                    const nested = visit(el.shadowRoot);
                    if (nested) return nested;
                }
            }
            return undefined;
        };
        return visit(document);
    }

    private _prefetchMaps(): void {
        if (!this.hass || !this.config) return;
        for (const robot of this.config.robots) {
            const camera = robot.map_source?.camera;
            if (!camera) continue;
            const picture = this.hass.states[camera]?.attributes?.entity_picture;
            if (typeof picture !== "string" || picture.length === 0) continue;
            const url = this.hass.hassUrl(picture);
            if (this.prefetchedMaps.has(url)) continue;
            this.prefetchedMaps.add(url);
            const image = new Image();
            image.src = url;
        }
    }
}

declare global {
    interface HTMLElementTagNameMap {
        [STATION_CARD_CUSTOM_ELEMENT_NAME]: VacuumStationCard;
    }
}
