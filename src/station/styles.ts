import { css } from "lit";

/**
 * Portrait phones are often 412–430 CSS px wide. A panel view gives the station
 * card that full width, so a 400 px breakpoint leaves the map squeezed beside
 * the station column. 700 px stacks every current phone and keeps tablets
 * (about 768 px and up) and landscape phones in the two-column layout.
 */
export const STATION_STACK_BREAKPOINT_PX = 700;

export const stationStyles = css`
    :host(:has(ha-card.layout-station)) {
        display: block;
        height: 100%;
    }

    ha-card.layout-station {
        container-type: inline-size;
        container-name: station-card;
        display: flex;
        flex-direction: column;
        width: 100%;
        max-width: 100%;
        min-width: 0;
        height: 100%;
        color: var(--primary-text-color);
    }

    ha-card.embedded {
        background: transparent;
        border: none;
        box-shadow: none;
        border-radius: 0;
    }

    .station-layout {
        display: grid;
        grid-template-columns: minmax(220px, 260px) minmax(0, 1fr);
        grid-template-rows: minmax(0, 1fr) auto;
        align-items: stretch;
        gap: 12px;
        padding: 8px 12px 12px;
        min-width: 0;
        flex: 1 1 auto;
        min-height: 0;
        height: 100%;
        box-sizing: border-box;
    }

    .station-column,
    .station-map-column,
    .station-care {
        min-width: 0;
        min-height: 0;
    }

    .station-column {
        display: flex;
        flex-direction: column;
        gap: 10px;
        height: 100%;
    }

    .station-panel {
        background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
        border: 1px solid var(--divider-color, color-mix(in srgb, var(--primary-text-color) 16%, transparent));
        border-radius: 12px;
        padding: 10px;
    }

    .station-kicker,
    .station-muted {
        color: var(--secondary-text-color);
        font-size: 12px;
    }

    .station-title {
        font-size: 18px;
        font-weight: 600;
        color: var(--primary-text-color);
    }

    .station-status-row,
    .station-battery-row,
    .station-dock-row,
    .station-care-row,
    .station-pane-switch,
    .station-map-header,
    .station-select-row {
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .station-status-row,
    .station-battery-row,
    .station-care-row {
        justify-content: space-between;
    }

    .station-battery-value {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-variant-numeric: tabular-nums;
        font-weight: 600;
    }

    .station-battery-value ha-icon {
        --mdc-icon-size: 18px;
        color: var(--secondary-text-color);
    }

    .station-identity {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px;
    }

    .station-identity .station-kicker {
        font-size: 14px;
    }

    .station-identity .station-status-row {
        font-size: 16px;
    }

    .station-identity .station-muted {
        font-size: 13px;
    }

    .station-identity .station-battery-value ha-icon {
        --mdc-icon-size: 20px;
    }

    .station-identity-copy {
        min-width: 0;
        flex: 1;
    }

    .station-robot {
        position: relative;
        width: 64px;
        height: 64px;
        flex: 0 0 auto;
        display: grid;
        place-items: center;
    }

    .station-robot-ring {
        position: absolute;
        inset: 2px;
        border-radius: 50%;
        border: 2px solid color-mix(in srgb, var(--accent-color) 55%, transparent);
        opacity: 0.7;
    }

    .station-robot-body {
        width: 46px;
        height: 46px;
        fill: color-mix(in srgb, var(--primary-text-color) 78%, transparent);
    }

    .station-robot-lidar {
        fill: var(--card-background-color, rgb(2, 6, 11));
    }

    .station-robot.docked .station-robot-ring,
    .station-robot.idle .station-robot-ring {
        animation: station-robot-pulse 2.8s ease-in-out infinite;
    }

    .station-robot.cleaning .station-robot-ring,
    .station-robot.returning .station-robot-ring {
        border-color: var(--accent-color);
        animation: station-robot-pulse 1.2s ease-in-out infinite;
    }

    .station-robot.paused .station-robot-ring {
        border-color: var(--warning-color, #ffa600);
        animation: station-robot-pulse 2.2s ease-in-out infinite;
    }

    .station-robot.error .station-robot-ring {
        border-color: var(--error-color, #db4437);
        animation: station-robot-pulse 0.9s ease-in-out infinite;
    }

    @keyframes station-robot-pulse {
        0%,
        100% {
            transform: scale(1);
            opacity: 0.45;
        }
        50% {
            transform: scale(1.12);
            opacity: 1;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .station-robot-ring {
            animation: none;
        }
    }

    .station-windows {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
    }

    .station-schedule .station-status-row {
        margin-top: 6px;
        gap: 10px;
    }

    .station-schedule-name {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .station-toggle {
        appearance: none;
        flex: 0 0 auto;
        position: relative;
        width: 42px;
        height: 24px;
        padding: 0;
        border-radius: 999px;
        border: 1px solid var(--divider-color, color-mix(in srgb, var(--primary-text-color) 18%, transparent));
        background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
        cursor: pointer;
    }

    .station-toggle.on {
        background: var(--accent-color);
        border-color: var(--accent-color);
    }

    .station-toggle-thumb {
        position: absolute;
        top: 2px;
        inset-inline-start: 2px;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: var(--primary-text-color);
        transition: inset-inline-start 120ms ease;
    }

    .station-toggle.on .station-toggle-thumb {
        background: var(--text-primary-color, #fff);
        inset-inline-start: calc(100% - 20px);
    }

    @media (prefers-reduced-motion: reduce) {
        .station-toggle-thumb {
            transition: none;
        }
    }

    .station-window:only-child {
        grid-column: 1 / -1;
    }

    .station-window {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        column-gap: 10px;
        align-items: center;
        align-content: center;
        min-height: 116px;
        box-sizing: border-box;
    }

    .station-window-icon {
        grid-row: 1 / span 3;
        --mdc-icon-size: 28px;
        color: var(--secondary-text-color);
    }

    .station-window-state {
        font-size: 20px;
        font-weight: 650;
        color: var(--primary-text-color);
    }

    .station-window-fill {
        height: 8px;
        border-radius: 999px;
        background: color-mix(in srgb, var(--primary-text-color) 12%, transparent);
        overflow: hidden;
        margin-top: 6px;
    }

    .station-window-fill > span {
        display: block;
        height: 100%;
        background: var(--success-color, var(--accent-color));
    }

    .station-window-fill.low > span,
    .station-window-fill.empty > span {
        background: var(--warning-color, #ffa600);
    }

    .station-window-fill.empty > span {
        background: var(--error-color, #db4437);
    }

    .station-actions {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
        margin-top: 8px;
    }

    .station-button,
    .station-pane-switch button,
    .station-select-button,
    .station-reset {
        appearance: none;
        border: 1px solid var(--divider-color, color-mix(in srgb, var(--primary-text-color) 18%, transparent));
        background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
        color: var(--primary-text-color);
        border-radius: 999px;
        padding: 6px 12px;
        cursor: pointer;
        font: inherit;
    }

    .station-actions .station-button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        min-width: 0;
        padding: 8px 6px;
    }

    .station-actions .station-button ha-icon {
        --mdc-icon-size: 18px;
        flex: 0 0 auto;
    }

    .station-button.primary,
    .station-pane-switch button {
        min-height: 38px;
    }

    .station-pane-switch button.selected,
    .station-select-button[aria-expanded="true"] {
        background: var(--accent-color);
        color: var(--text-primary-color, var(--primary-text-color));
        border-color: var(--accent-color);
    }

    .station-button:disabled,
    .station-reset:disabled {
        opacity: 0.45;
        cursor: default;
    }

    .station-error {
        color: var(--error-color, #db4437);
    }

    .station-due {
        color: var(--warning-color, #ffa600);
    }

    .station-ok {
        color: var(--success-color, #43a047);
    }

    .station-map-column {
        display: flex;
        flex-direction: column;
        gap: 8px;
        position: relative;
        height: 100%;
    }

    .station-map-header {
        justify-content: flex-end;
        align-items: flex-start;
        flex-wrap: wrap;
        flex: 0 0 auto;
    }

    .station-select {
        position: relative;
    }

    .station-select-button {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }

    .station-menu {
        position: absolute;
        top: calc(100% + 4px);
        left: 0;
        z-index: 5;
        min-width: 180px;
        padding: 6px;
        border-radius: 12px;
        background: var(--card-background-color, rgb(2, 6, 11));
        border: 1px solid var(--divider-color, color-mix(in srgb, var(--primary-text-color) 16%, transparent));
        box-shadow: var(--ha-card-box-shadow, 0 8px 24px rgb(0 0 0 / 28%));
        opacity: 1;
        backdrop-filter: none;
    }

    .station-menu button {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        border: 0;
        background: transparent;
        color: var(--primary-text-color);
        padding: 8px;
        border-radius: 8px;
        cursor: pointer;
        font: inherit;
        text-align: start;
    }

    .station-menu button.selected,
    .station-menu button:hover {
        background: color-mix(in srgb, var(--accent-color) 18%, transparent);
    }

    .station-map-pane.station-hidden {
        position: absolute;
        inset: 48px 0 0;
        visibility: hidden;
        pointer-events: none;
    }

    .station-map-pane {
        position: relative;
        display: flex;
        flex-direction: column;
        flex: 1 1 auto;
        min-height: 0;
    }

    .station-care {
        flex: 1 1 auto;
        overflow: auto;
        padding: 14px;
    }

    .station-care .station-title {
        font-size: 20px;
        margin-bottom: 4px;
    }

    .station-care .station-care-row,
    .station-care .station-status-row {
        font-size: 16px;
    }

    .station-care .station-muted,
    .station-care .station-due {
        font-size: 14px;
    }

    .station-care .station-reset {
        font-size: 14px;
        min-height: 36px;
    }

    .station-map-pane.map-loading #map-image,
    .station-map-pane.map-loading #map-image-overlay {
        visibility: hidden;
    }

    .station-map-loading {
        position: absolute;
        inset: 0;
        display: grid;
        place-items: center;
        color: var(--secondary-text-color);
        pointer-events: none;
    }

    ha-card.layout-station .map-wrapper {
        flex: 1 1 auto;
        display: flex;
        align-items: flex-start;
        min-height: 0;
    }

    ha-card.layout-station .station-map-modes {
        position: absolute;
        left: 5px;
        bottom: 5px;
        z-index: 2;
        max-width: calc(100% - 130px);
    }

    ha-card.layout-station .map-feedback {
        bottom: 48px;
    }

    ha-card.layout-station .standalone-icon-on-map,
    ha-card.layout-station .map-zoom-icons {
        background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
        color: var(--primary-text-color);
        border: 1px solid var(--divider-color, color-mix(in srgb, var(--primary-text-color) 16%, transparent));
        border-radius: 999px;
        box-sizing: border-box;
    }

    ha-card.layout-station .map-zoom-icons-main {
        background: var(--accent-color);
        color: var(--text-primary-color, #fff);
        border-radius: 999px;
    }

    ha-card.layout-station .map-zoom-icons .icon-on-map,
    ha-card.layout-station .standalone-icon-on-map {
        color: var(--primary-text-color);
    }

    ha-card.layout-station .map-zoom-icons-main .icon-on-map {
        color: var(--text-primary-color, #fff);
    }

    ha-card.layout-station .standalone-icon-on-map[aria-pressed="true"] {
        background: var(--accent-color);
        border-color: var(--accent-color);
        color: var(--text-primary-color, #fff);
    }

    ha-card.layout-station .station-map-pane .controls-wrapper {
        display: none;
    }

    ha-card.layout-station .map-controls-wrapper,
    ha-card.layout-station .map-controls {
        display: contents;
    }

    ha-card.layout-station better-xvmc-dropdown-menu {
        order: 1;
    }

    ha-card.layout-station better-xvmc-icons-wrapper {
        order: 2;
    }

    ha-card.layout-station .map-actions-list {
        order: 3;
        display: flex;
        align-items: center;
        gap: 8px;
        margin-inline-start: 0;
    }

    ha-card.layout-station .dropdown-menu-button {
        align-items: center;
        border: 1px solid var(--divider-color, color-mix(in srgb, var(--primary-text-color) 18%, transparent));
        background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
        border-radius: 999px;
        padding: 0 10px 0 0;
    }

    ha-card.layout-station .dropdown-menu-button-button,
    ha-card.layout-station .map-actions-item,
    ha-card.layout-station .single-icon {
        width: 36px;
        height: 36px;
        border-radius: 999px;
        background: transparent;
    }

    ha-card.layout-station .dropdown-menu-button-text {
        line-height: 36px;
        padding-left: 0;
        padding-right: 4px;
    }

    ha-card.layout-station .map-actions-list,
    ha-card.layout-station .icons-list {
        background: transparent;
        overflow: visible;
        gap: 8px;
        height: auto;
    }

    ha-card.layout-station .map-actions-item,
    ha-card.layout-station .single-icon {
        border: 1px solid var(--divider-color, color-mix(in srgb, var(--primary-text-color) 18%, transparent));
        background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
        color: var(--primary-text-color);
    }

    ha-card.layout-station .map-actions-item.main {
        background: var(--accent-color);
        border-color: var(--accent-color);
        color: var(--text-primary-color, var(--primary-text-color));
    }

    ha-card.layout-station .icons-wrapper {
        justify-content: flex-start;
    }

    .station-care-list {
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .station-care-bar {
        height: 8px;
        border-radius: 999px;
        background: color-mix(in srgb, var(--primary-text-color) 12%, transparent);
        overflow: hidden;
        margin-top: 6px;
    }

    .station-care-bar > span {
        display: block;
        height: 100%;
        background: var(--accent-color);
    }

    .station-care-bar.due > span {
        background: var(--warning-color, #ffa600);
    }

    @container station-card (width >= ${STATION_STACK_BREAKPOINT_PX}px) {
        .station-layout {
            gap: 16px;
            padding: 12px 16px 16px;
        }

        .station-column,
        .station-map-column {
            gap: 14px;
        }

        .station-column {
            justify-content: flex-start;
        }

        .station-panel {
            padding: 14px 12px;
        }

        .station-identity {
            padding: 16px 14px;
        }

        .station-care {
            padding: 16px;
        }

        .station-windows {
            flex: 1 1 auto;
            gap: 8px;
            align-content: center;
            align-items: stretch;
        }

        .station-dockbar {
            flex-wrap: nowrap;
        }
    }

    @container station-card (width < ${STATION_STACK_BREAKPOINT_PX}px) {
        .station-layout {
            grid-template-columns: minmax(0, 1fr);
            grid-template-rows: none;
            height: auto;
            gap: 10px;
            padding: 8px 10px 12px;
        }

        .station-column {
            display: contents;
        }

        .station-identity {
            order: 1;
        }

        .station-map-column {
            order: 2;
            height: auto;
        }

        .station-dockbar {
            order: 3;
            grid-column: 1;
            flex-wrap: wrap;
        }

        .station-windows {
            order: 4;
        }

        .station-column > .station-panel:not(.station-identity) {
            order: 5;
        }

        .station-map-pane,
        .station-care {
            min-height: 220px;
        }

        .station-map-pane {
            flex: 0 0 auto;
        }

        ha-card.layout-station .map-wrapper {
            min-height: 220px;
            align-items: center;
            justify-content: center;
        }

        .station-window {
            min-height: 76px;
        }

        .station-robot {
            width: 48px;
            height: 48px;
        }

        .station-robot-body {
            width: 36px;
            height: 36px;
        }

        .station-bar-settings {
            margin-left: 0;
        }

        ha-card.layout-station {
            --map-card-room-label-font-size: 10px;
            --map-card-room-icon-size: 16px;
            --map-card-room-icon-wrapper-size: 24px;
        }

        .station-segments {
            flex-wrap: wrap;
            justify-content: center;
        }

        ha-card.layout-station .station-map-modes {
            max-width: calc(100% - 12px);
        }

        ha-card.layout-station .station-map-modes button {
            padding: 6px 8px;
            font-size: 12px;
        }

        ha-card.layout-station .map-zoom-icons {
            bottom: 44px;
        }
    }

    .station-dockbar {
        grid-column: 1 / -1;
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        min-width: 0;
        padding: 8px 4px 0;
    }

    .station-start {
        appearance: none;
        display: inline-flex;
        align-items: center;
        gap: 10px;
        min-height: 48px;
        padding: 6px 16px 6px 12px;
        border: 0;
        border-radius: 999px;
        background: var(--accent-color);
        color: var(--text-primary-color, #fff);
        cursor: pointer;
        font: inherit;
    }

    .station-start ha-icon {
        --mdc-icon-size: 22px;
    }

    .station-start-copy {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        line-height: 1.15;
    }

    .station-start-label {
        font-weight: 650;
    }

    .station-start-detail {
        font-size: 12px;
        opacity: 0.86;
    }

    .station-round {
        appearance: none;
        width: 40px;
        height: 40px;
        border-radius: 999px;
        border: 1px solid var(--divider-color, color-mix(in srgb, var(--primary-text-color) 18%, transparent));
        background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
        color: var(--primary-text-color);
        display: inline-grid;
        place-items: center;
        cursor: pointer;
        font: inherit;
    }

    .station-round ha-icon {
        --mdc-icon-size: 20px;
    }

    .station-add-zone {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 2px;
        width: auto;
        padding: 0 12px 0 8px;
        white-space: nowrap;
        font-size: 13px;
    }

    .station-segments {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        padding: 3px;
        border-radius: 999px;
        background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
        border: 1px solid var(--divider-color, color-mix(in srgb, var(--primary-text-color) 16%, transparent));
    }

    .station-segments button {
        appearance: none;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        border: 0;
        border-radius: 999px;
        background: transparent;
        color: var(--primary-text-color);
        padding: 6px 10px;
        cursor: pointer;
        font: inherit;
        white-space: nowrap;
    }

    .station-segments button.selected {
        background: var(--accent-color);
        color: var(--text-primary-color, #fff);
    }

    .station-segments ha-icon {
        --mdc-icon-size: 18px;
    }

    .station-dockbar .station-select-button {
        min-height: 40px;
    }

    .station-bar-settings {
        margin-left: auto;
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .station-segments button {
        padding: 6px 8px;
        font-size: 13px;
    }

    .station-dockbar .station-menu {
        top: auto;
        bottom: calc(100% + 4px);
    }
`;

export const stationHostStyles = css`
    :host {
        display: block;
        width: 100%;
        max-width: 100%;
        min-width: 0;
        /* A panel view gives the card the rest of the window. Size to the station
           content unless a parent, such as a layout cell, sets a definite height. */
        height: auto;
    }

    ha-card.station-host {
        background: var(--ha-card-background, var(--card-background-color));
        color: var(--primary-text-color);
        overflow: hidden;
        width: 100%;
        max-width: 100%;
        min-width: 0;
        height: 100%;
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
    }

    better-xiaomi-vacuum-map-card {
        display: block;
        width: 100%;
        max-width: 100%;
        min-width: 0;
        flex: 1 1 auto;
        min-height: 0;
        height: 100%;
    }

    @media (max-width: 799px) {
        ha-card.station-host {
            overflow: visible;
        }
    }

    .station-host-title {
        margin: 0;
        padding: 16px 16px 0;
        font-size: 20px;
        color: var(--primary-text-color);
    }

    .robot-tabs {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        padding: 12px 16px 8px;
        scrollbar-width: thin;
    }

    .robot-tab {
        appearance: none;
        flex: 0 0 auto;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        border: 1px solid var(--divider-color, color-mix(in srgb, var(--primary-text-color) 18%, transparent));
        background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
        color: var(--primary-text-color);
        border-radius: 999px;
        padding: 6px 12px;
        cursor: pointer;
        font: inherit;
    }

    .robot-tab.selected {
        background: var(--accent-color);
        border-color: var(--accent-color);
        color: var(--text-primary-color, var(--primary-text-color));
    }

    .robot-tab-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--warning-color, #ffa600);
    }

    .station-host-error {
        padding: 16px;
        color: var(--error-color, #db4437);
    }
`;
