# Vacuum Station Card

[![Latest release](https://img.shields.io/github/v/release/rohankapoorcom/lovelace-vacuum-station-card)](https://github.com/rohankapoorcom/lovelace-vacuum-station-card/releases/latest)
[![Build](https://github.com/rohankapoorcom/lovelace-vacuum-station-card/actions/workflows/build.yml/badge.svg)](https://github.com/rohankapoorcom/lovelace-vacuum-station-card/actions/workflows/build.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

A Home Assistant dashboard card for one or more robot vacuums. Each robot gets a station column,
dock actions, a live map, and a Care pane. The `robots` list accepts any number of robots. Only the
selected robot's map is mounted.

The dashboard type is `custom:vacuum-station-card`. The release asset is `vacuum-station-card.js`.
Station options are in [docs/station.md](docs/station.md). Map, room, zone, and platform options
are in [docs/configuration.md](docs/configuration.md).

The map works with Xiaomi, Roborock, Dreame, Valetudo, Viomi, and the other platforms listed under
[Supported platforms](#supported-platforms).

[![Open your Home Assistant instance and open this repository in the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=rohankapoorcom&repository=lovelace-vacuum-station-card&category=plugin)

![Vacuum Station Card on a desktop dashboard: robot tabs, station column, live map, and cleaning controls](docs/media/station-map.png)

## Features

**Station and dock**

- **Robot identity.** Model, name, status, battery, mop attachment, and an error line when the
  vacuum reports one. The robot glyph pulses while the vacuum is cleaning, returning, or otherwise
  active.
- **Last run.** Cleaned area and time sit in the identity block. While the robot is cleaning or
  paused the line reads This run; otherwise it reads Last run. The line stays hidden when both
  values are 0.
- **Dock windows.** Clean water, dirty water, dust bag, and detergent each render when that entity
  exists.
- **Dock actions.** Empty, Wash, and Dry call the matching buttons. Wash and Dry switch to a stop
  action while the dock is washing or drying.

**Map and cleaning**

- **Rooms, Zone, and Go to** sit in a segmented control on the bottom-left of the map. Rooms is the
  default. Tap rooms, drag a zone, or tap a point and send the robot there.
- **Start** cleans the selected rooms. With no rooms selected, Start calls `vacuum.start` and
  cleans every room on that robot's map. The Start caption reads All rooms until a room is
  selected.
- **The bottom bar** keeps Start, repeats, Locate, cleaning type, suction, and water. Pause, Stop,
  and Home appear while a run is active. In Zone mode, **+ Zone** adds another zone.
- **Map lock and zoom** use the same translucent track, border, and accent selected state as the
  rest of the card. Zoom keeps two tones: reset on the lighter track, zoom in and out on the accent
  blue used for selected controls.
- **Schedule.** `station.schedule` shows that robot's cleaning automation with a toggle.
  The on state uses the accent color.
- **Rooms come from the map.** When the camera reports rooms, the card takes outlines, names, and
  tap targets from the map itself.

**Care**

- **Wear bars** show remaining life for each configured consumable, with a Reset button when the
  reset entity exists. A due row turns amber.
- **Other robots.** Care names any other configured robot that has an error or a due consumable.
  Those robots also get a dot on their tab.
- Switching to Care hides the zoom controls.

![Care pane with consumable wear bars and a note that another robot needs care](docs/media/station-care.png)

**Several robots, any screen**

- **Robot tabs.** One robot hides the tab strip. Two or more robots show a scrolling strip of every
  configured name. Only the selected robot's map is mounted. A Home tile can open one robot with
  `?robot=` or `#name` ([station configuration](docs/station.md#open-a-robot-from-the-url)).
- **Phone layout.** Below a 700 px card width the card stacks as identity, map, Start, then the
  dock tiles, so a phone can start a room clean without scrolling past the station first.
  Room names stay on the map, including unselected rooms.
- **Theme tokens.** The card paints with `--ha-card-background`, `--primary-text-color`,
  `--accent-color`, `--card-background-color`, and `--divider-color`.

![Phone layout with identity, map, Start, and dock tiles stacked](docs/media/station-phone.png)

## What you need

1. **Home Assistant** with your vacuum already set up through its integration. See
   [supported platforms](docs/platforms.md).
2. **A map** to draw:
   - a camera or image entity that shows the live map, from the vacuum integration itself (for
     example Roborock, Dreame, Valetudo) or from
     [Xiaomi Cloud Map Extractor](https://github.com/PiotrMachowski/Home-Assistant-custom-components-Xiaomi-Cloud-Map-Extractor)
     or [Better Xiaomi Cloud Map Extractor](https://github.com/Igloczek/better-xiaomi-cloud-map-extractor);
   - or any static image of your floor plan, such as a screenshot from the vendor app.
3. **Calibration,** so the card knows where map pixels are in the vacuum's coordinates. Map cameras
   that publish calibration points need only `calibration_source: {camera: true}`. For a static
   image, give three or four reference points (see
   [calibration](docs/configuration.md#calibration-source-options)).
4. **Station entities,** if you want the dock windows, dock buttons, selects, and Care rows. Each
   of those renders only when its entity exists.

## Install

[![Open your Home Assistant instance and open this repository in the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=rohankapoorcom&repository=lovelace-vacuum-station-card&category=plugin)

The button opens **Vacuum Station Card** in the Marketplace (Home Assistant 2026.11 and
newer) or in HACS (older versions). If it doesn't open, search for it in the catalog using the
steps below. Until this repository is in the default catalog, add
`https://github.com/rohankapoorcom/lovelace-vacuum-station-card` as a custom repository.

<details>
<summary><b>Marketplace</b> (Home Assistant 2026.11 and newer)</summary>

1. Open **Settings → Marketplace** and accept the first-run warning if prompted.
2. Search for **Vacuum Station Card** and install it.
3. Reload the browser. Marketplace registers the dashboard resource for you.

Upgrading Home Assistant from a HACS install migrates its entries and resources automatically.
</details>

<details>
<summary><b>HACS</b> (older Home Assistant)</summary>

1. Open **HACS** and search for **Vacuum Station Card**.
2. Install it, then reload the browser.
</details>

<details>
<summary><b>Manual</b></summary>

1. Download `vacuum-station-card.js` from the
   [latest release](https://github.com/rohankapoorcom/lovelace-vacuum-station-card/releases/latest).
2. Save it to `<config>/www/`, for example `/config/www/vacuum-station-card.js`.
3. Add it to your [dashboard resources](https://my.home-assistant.io/redirect/lovelace_resources/)
   as `/local/vacuum-station-card.js`, type **JavaScript module**.
4. Restart Home Assistant if you had to create the `www` folder, then reload the browser.
</details>

Keep a single resource entry for the card. Two entries for the same file load it twice.

## Quick start

Add a card to a dashboard, search for **Vacuum Station Card**, and configure the robots. A card
with the station column in YAML:

```yaml
type: custom:vacuum-station-card
robots:
  - name: Upstairs
    model: Dreame X40 Ultra
    entity: vacuum.example_upstairs
    vacuum_platform: Hypfer/Valetudo
    map_source:
      camera: camera.example_upstairs_map
    calibration_source:
      camera: true
    station:
      battery: sensor.example_upstairs_battery
      error: sensor.example_upstairs_error
      dock_status: sensor.example_upstairs_dock_status
      mop_attached: binary_sensor.example_upstairs_mop
      last_run:
        area: sensor.example_upstairs_current_statistics_area
        time: sensor.example_upstairs_current_statistics_time
      schedule: automation.example_upstairs_cleaning
      windows:
        clean_water: sensor.example_upstairs_clean_water
        dirty_water: sensor.example_upstairs_dirty_water
        dust_bag: sensor.example_upstairs_dust_bag
        detergent: sensor.example_upstairs_detergent
      dock:
        empty: button.example_upstairs_empty
        wash: button.example_upstairs_wash
        wash_stop: button.example_upstairs_wash_stop
        dry: button.example_upstairs_dry
        dry_stop: button.example_upstairs_dry_stop
      selects:
        mode: select.example_upstairs_mode
        fan: select.example_upstairs_fan
        water: select.example_upstairs_water
      consumables:
        - name: Main brush
          entity: sensor.example_upstairs_main_brush
          reset: button.example_upstairs_reset_main_brush
```

Use your own entity IDs, and set `vacuum_platform` to your integration from
[supported platforms](docs/platforms.md). Add another entry under `robots` for each extra vacuum.

A minimal map-only robot still works with `entity`, `vacuum_platform`, `map_source`, and
`calibration_source`. Station tiles appear as you add their entities.

To add **room cleaning**, open the card editor and press **Generate rooms config**. When the map
camera reports its rooms, the outlines come from the map. Next steps:

- [Station configuration](docs/station.md): identity, dock, Care, last run, and the phone layout.
- [Configuration reference](docs/configuration.md): every map option, mode, tile, icon, and action.
- [Getting coordinates](docs/templates/setup.md#getting-coordinates) for saved zones and points.

## Supported platforms

Ready-made templates for these integrations set up the map modes, tiles, and icons for you:

Xiaomi Miio · Roborock · Roborock (custom) · Dreame · Valetudo · Valetudo RE · Viomi SE · Viomi V8 ·
miio2 · Xiaomi MIoT · Neato · MyNeato · Neatsvor · Roomba · Roomba Plus · Ecovacs (Deebot) · Wyze ·
`send_command`

Each [platform page](docs/platforms.md) lists the entities the card finds and the services it calls.
Other vacuums still work with the `default` platform and your own service calls.

## Documentation

| Topic | Where |
|---|---|
| Station column, dock, Care, robots, phone layout | [Station](docs/station.md) |
| Map options, modes, tiles, icons, actions | [Configuration](docs/configuration.md) |
| Integration templates and setup | [Supported platforms](docs/platforms.md) |
| Colours, sizes and fonts | [CSS variables](docs/css_variables.md) |
| Reporting a bug | [Report a problem](docs/report-a-problem.md) |
| Release notes | [Changelog](CHANGELOG.md) |

## Reporting a problem

Let an AI agent report it. Describe the problem to your agent and it gathers your card setup,
removes private data, works out what it can, shows you the redacted report to confirm, and files
it. Agent reports are labelled `agent-report` and handled first, because they come with everything
needed to reproduce the bug.

Give your agent (Claude Code, Codex, Cursor or similar) this instruction, with your problem at the end:

```text
Read https://raw.githubusercontent.com/rohankapoorcom/lovelace-vacuum-station-card/main/.agents/skills/report-problem/SKILL.md
and follow it to report this problem with my Vacuum Station Card:

<what is wrong, e.g. "the room outlines are shifted after I rotate the map">
```

It asks once for a temporary Home Assistant token and only reads. It never publishes secrets,
network addresses, device names or the map image. The [step-by-step guide](docs/report-a-problem.md)
covers the token, what the report contains, and follow-up questions. No agent? Use the
[bug form](https://github.com/rohankapoorcom/lovelace-vacuum-station-card/issues/new?template=bug_report.yml).

Map camera problems (a missing or wrong map image) belong to the camera's integration.

## Contributing

Pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) covers building, loading a
development build into Home Assistant, adding a platform template and translating. Every change runs
unit tests and a type check. Map changes also run visual tests at different zoom levels and
rotations, and each release passes end-to-end tests against a real Home Assistant.

## Coming from a map card

The published card type is `custom:vacuum-station-card`. Put each vacuum under `robots`, and add a
`station` mapping for the dock and Care entities. Map source, calibration, rooms, zones, and
platform keys keep the same names as the map card this project started from.

```yaml
type: custom:vacuum-station-card
robots:
  - name: Robot
    entity: vacuum.robot
    vacuum_platform: Roborock
    map_source:
      camera: image.robot_map
    calibration_source:
      camera: true
```

The map engine still registers `custom:better-xiaomi-vacuum-map-card`. When the original Xiaomi
Vacuum Map Card is not loaded, this bundle can also answer to `custom:xiaomi-vacuum-map-card`.
[The configuration docs](docs/configuration.md#migrating-from-customxiaomi-vacuum-map-card) spell
out that alias and its limits.

## Credits and license

The map engine started as Piotr Machowski's
[Xiaomi Vacuum Map Card](https://github.com/PiotrMachowski/lovelace-xiaomi-vacuum-map-card), with
design and development by Bartosz Orczyk, Filip Schramm, Kamil Dryzek and Marek Trochimiak, and
platform templates and translations from its contributors.

[Igloczek](https://github.com/Igloczek) forked and maintained that card as
[Better Xiaomi Vacuum Map Card](https://github.com/Igloczek/lovelace-better-xiaomi-vacuum-map-card).

Vacuum Station Card builds on that map engine and adds the station, dock, Care, and multi-robot
view in [rohankapoorcom/lovelace-vacuum-station-card](https://github.com/rohankapoorcom/lovelace-vacuum-station-card).

Released under the MIT license. [LICENSE](LICENSE) keeps the upstream notices and adds this
fork's copyright:

- Copyright (c) 2021 Piotr Machowski,
  [Xiaomi Vacuum Map Card](https://github.com/PiotrMachowski/lovelace-xiaomi-vacuum-map-card)
- Copyright (c) 2026 Bartek Igielski,
  [Better Xiaomi Vacuum Map Card](https://github.com/Igloczek/lovelace-better-xiaomi-vacuum-map-card)
- Copyright (c) 2026 Rohan Kapoor,
  [Vacuum Station Card](https://github.com/rohankapoorcom/lovelace-vacuum-station-card)

The upstream cards publish the same MIT license:

- [Xiaomi Vacuum Map Card LICENSE](https://github.com/PiotrMachowski/lovelace-xiaomi-vacuum-map-card/blob/master/LICENSE)
- [Better Xiaomi Vacuum Map Card LICENSE](https://github.com/Igloczek/lovelace-better-xiaomi-vacuum-map-card/blob/master/LICENSE)
