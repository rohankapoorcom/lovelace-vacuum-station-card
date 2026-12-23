# Vacuum station card

`custom:vacuum-station-card` draws one robot at a time: station column, dock actions, Care, and the existing map engine. Load `/hacsfiles/lovelace-vacuum-station-card/vacuum-station-card.js`, or the same file from a GitHub release.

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

A window, care row, or dock button renders only when that entity exists. The `robots` list accepts any number of entries: one robot, two, five, or more. Each entry is a full map-card config plus that robot's station entities. Only the selected robot's map is mounted. A single robot hides the tab strip; two or more robots show a scrolling strip of every configured name.

The card paints with Home Assistant theme tokens: `--ha-card-background`, `--primary-text-color`, `--accent-color`, `--card-background-color`, and `--divider-color`. Dropdown menus use the opaque menu surface so they stay readable over the map.

`station.last_run` shows cleaned area and time in the identity block. The area sensor's unit is converted to m², including Home Assistant units such as cm², in², and ft². While the robot is cleaning or paused the line reads This run; otherwise it reads Last run. The line stays hidden when both values are 0.

`station.schedule` is an automation entity. The station column shows that automation's name and an Off / On switch. The active state uses the same accent fill as the selected Map or Care button. Off calls `automation.turn_off`; On calls `automation.turn_on`. The panel stays hidden when the entity is missing.

Start cleans the selected rooms. With no rooms selected, Start calls `vacuum.start` and cleans every room on that robot's map. The Start caption reads All rooms until a room is selected.

Rooms, Zone, and Go to sit in a segmented control on the bottom-left of the map, opposite the zoom icons. Rooms is the default. The bottom bar keeps Start, repeats, Locate, cleaning type, suction, and water. Map lock, zoom, and the map-mode control use the same translucent track, border, and accent selected state as the bottom bar. Zoom keeps two tones: reset on the lighter track, zoom in and out on the same accent blue used for selected controls.

The card keeps the height of its content in a panel or masonry view. A parent that gives the card a definite height, such as a layout cell, still fills that cell.

Below a 400 px card width the layout stacks as identity, map, Start, then the dock tiles. The map and Start stay above the dock windows so a phone can clean a room without scrolling past the station first. Unselected rooms keep their icons and hide the name pills, which otherwise overlap on a narrow map. Selecting a room still shows its name.
