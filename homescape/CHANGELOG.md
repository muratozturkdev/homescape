# Changelog

## 0.9.0

- **Energy view**: solar, battery, grid and the largest devices as flows through the house, and what the home uses
  right now. It reads the power sensors of Home Assistant's Energy settings, or the ones in your plan. The lightning
  button, or "Show in 3D" on the Dashboard.
- **Warnings**: a water leak, smoke, gas or carbon monoxide shows a red strip with the room. Windows left open in the
  rain and low batteries are small notes. Closed, a warning stays away until it is over.
- **Wall tablet mode**: when nobody touches the tablet, Homescape returns to your home view (3D or Dashboard), and at
  night the screen dims. The tablet button in the top bar.
- **Vacuum this room**: send a robot vacuum to a room from the room's card, or to several rooms from its own. It needs
  a vacuum whose map is matched to your areas in Home Assistant.
- **Last 24 hours** on the card of a device: a graph for values, a strip for states.
- **Live cameras**: the card of a camera plays its live picture.
- **Wall colors and new floors**: a color for the walls of each room, and seven new floors: walnut, herringbone,
  marble, terrazzo, checkered, terracotta and slate.
- **38 new items**. Kitchen: range hood, stand mixer, dish rack. Utilities: heat pump, underfloor heating, water and gas
  meter, breaker panel. Children: bunk bed, high chair, changing table, stroller, toy box, play tent. Office and living
  room: standing desk, recliner, rocking chair, sideboard, display cabinet, room divider. Games and music: pool table,
  table tennis, arcade machine, dartboard, guitar, drum kit, weight bench. Bathroom: double washbasin, corner bathtub,
  bidet. Outside: vegetable bed, pizza oven, basketball hoop, playhouse, hanging egg chair, firewood rack, caravan,
  snowman.
- Many of them show your devices: the standing desk goes up and down with everything on it, the heat pump turns orange
  or blue, each switch is a breaker in the panel, and the meters show their reading.
- **Sensors of a room** ([#33](https://github.com/muratozturkdev/homescape/issues/33)): a room uses the temperature
  sensor set for its area, and you can pick its sensors yourself in Edit.
- **Device list of a room** ([#33](https://github.com/muratozturkdev/homescape/issues/33)): every device is listed
  once, and devices hidden on the room's Dashboard card are not listed.
- **People who are away** ([#33](https://github.com/muratozturkdev/homescape/issues/33)): their zone and distance, and
  their picture from Home Assistant.
- Rooms are listed in the order of the Dashboard, and display settings are kept in Home Assistant
  ([#33](https://github.com/muratozturkdev/homescape/issues/33)).
- "Power now" on the Dashboard no longer counts the meter and the solar panels as devices.
- Errors of the app's web server are written to the app log
  ([#34](https://github.com/muratozturkdev/homescape/issues/34)).

## 0.8.0

- **People follow Home Assistant** ([#31](https://github.com/muratozturkdev/homescape/issues/31)): as many people are in
  the home as Home Assistant says are at home, and nobody inside when everyone is away. The People panel shows the
  number and has "Automatic" for it; a number you pick there yourself stays.
- **Press a cabinet to switch its light** ([#31](https://github.com/muratozturkdev/homescape/issues/31)): a cabinet with
  a light, such as an LED under the wall cabinets, now switches it with a click or a tap. The button next to the power
  button opens the doors. Cabinets without a light still open with a click.
- **Storey heights** ([#30](https://github.com/muratozturkdev/homescape/pull/30)): every floor can have its own height.
  Stairs, stairwells, walls, ceilings, lamps and roofs follow it. Set it with the pencil next to the floor in the floor
  menu, in meters or feet. Plans without it look as before.

## 0.7.0

- **Merge rooms** ([#29](https://github.com/muratozturkdev/homescape/issues/29)): rooms that touch become one room of any
  shape. In Edit mode ⌘-click them (Ctrl on Windows) or frame them with the area selection and choose Merge, or click the
  wall between two rooms. The first room gives the name and the Home Assistant area, furniture stays where it is, and one
  undo brings the rooms back.
- **Leave devices out of the Dashboard** ([#29](https://github.com/muratozturkdev/homescape/issues/29)): Customize has a
  hide button on every device in the side column, for devices that are not part of the home. They no longer count in the
  summary tiles either (power, open doors, people).
- Entities hidden in Home Assistant no longer show up on the Dashboard, unless you placed them in the plan.
- Rooms in a multi selection are tinted, so it is clear which ones are selected.

## 0.6.1

- **Install through HACS** ([#28](https://github.com/muratozturkdev/homescape/pull/28)): on Container and Core, HACS
  installs and updates Homescape as an integration that adds the Homescape sidebar panel. See
  [docs/home-assistant.md](https://github.com/muratozturkdev/homescape/blob/main/docs/home-assistant.md).
- When Homescape cannot start, the page now says which browsers it needs (Chrome 111, Safari 16.4, Firefox 128) and
  which one it is running in ([#27](https://github.com/muratozturkdev/homescape/issues/27)). In the Home Assistant app
  on Android that is Android System WebView, which must be as new.

## 0.6.0

- **Start from a floor plan** (beta, [#23](https://github.com/muratozturkdev/homescape/pull/23),
  [#24](https://github.com/muratozturkdev/homescape/pull/24)): a picture, SVG or PDF of a floor plan becomes rooms, walls,
  doors and windows in four steps (image, scale, detect, review), with corrections in a 2D workspace and rooms linked to
  Home Assistant areas. Nothing is added until you generate the floor, one undo removes it, and the file never leaves
  your browser. Guide: [docs/floor-plan-import.md](https://github.com/muratozturkdev/homescape/blob/main/docs/floor-plan-import.md).
- **Meters or feet** ([#21](https://github.com/muratozturkdev/homescape/pull/21)): a units setting in the language menu
  (Automatic follows Home Assistant, else the browser's region). Sizes, heights and areas follow it, and room sizes can
  be typed in either system (3.81 m, 381 cm, 12' 6", 12.5 ft).
- **Door width** ([#22](https://github.com/muratozturkdev/homescape/pull/22)): a hinged door can be 0.6 to 1.2 m wide.
- **Try devices before connecting them** ([#26](https://github.com/muratozturkdev/homescape/issues/26)): in view mode a
  click turns an unbound light, plug, fan, TV, speaker or cover on and off, on that screen only.
- **No more blank pages**: an error shows a recovery screen with reload, the plan history and a download of all homes;
  a browser that cannot draw 3D says so, and so does one that cannot start the app at all.
- **Plan files are checked before they are imported**: a damaged file is refused and changes nothing, and a single plan
  exported by an older version is brought up to date.
- Street life no longer breaks when a child picks the next game at the playground
  ([#20](https://github.com/muratozturkdev/homescape/pull/20)).
- Building Homescape needs Node.js 22.13 or newer.

## 0.5.0

- **Garden lights** ([#17](https://github.com/muratozturkdev/homescape/pull/17)): mushroom, contemporary LED, tiered and
  pagoda models, an adjustable fixture height and width, six colors, a spotlight tilt and a power source. A solar light
  with no entity turns on by itself at night.
- **Outdoor wall lights** ([#16](https://github.com/muratozturkdev/homescape/pull/16)): traditional, modern and
  farmhouse lanterns, a gooseneck, an up/down sconce and a bulkhead, with a fixture color. They also hang on the outside
  of a house wall with no garden in front and light the outside around them.
- **Camera mounts** ([#14](https://github.com/muratozturkdev/homescape/pull/14)): a camera goes on a tree trunk, a fence
  or a gate post as well as a house wall, and follows its support when it moves.
- **Utility light** ([#13](https://github.com/muratozturkdev/homescape/pull/13)): a ceiling tube light for garages and
  workshops, fluorescent or LED, with an adjustable length and an optional diffuser cover.
- **Rowing machine** ([#11](https://github.com/muratozturkdev/homescape/pull/11)) for the home gym.
- **Tree height** ([#12](https://github.com/muratozturkdev/homescape/pull/12)): 0.8 to 8 m for every tree.
- **Openings in half walls** ([#15](https://github.com/muratozturkdev/homescape/pull/15)): a doorless opening can go
  into a half-height wall.
- **Apartment mode**: the plan's gardens, roads, sidewalks and parking, and what stands on them, are drawn down on the
  street below the flat. Balconies and terraces stay with the flat and get a railing toward the street.

## 0.4.0

- **Kitchen island** ([#9](https://github.com/muratozturkdev/homescape/pull/9)): 1.2 to 3.6 m long, with a seating
  overhang for bar stools and an optional built-in sink and dishwasher.
- **L-shaped sectional sofa** ([#10](https://github.com/muratozturkdev/homescape/issues/10)), left or right corner,
  with an adjustable second arm.
- **U-shaped stairs** ([#10](https://github.com/muratozturkdev/homescape/issues/10)) with a half landing, and walls
  along the stairs that furniture and wall items can use.
- **Tall kitchen cabinet** ([#10](https://github.com/muratozturkdev/homescape/issues/10)): pantry, oven and microwave,
  or fridge column.
- **Blender** ([#10](https://github.com/muratozturkdev/homescape/issues/10)): the contents spin while it is on.
- **Garage door width** ([#10](https://github.com/muratozturkdev/homescape/issues/10)): 2.2 to 5.5 m, with a Double
  garage door card.
- **Christmas tree** ([#8](https://github.com/muratozturkdev/homescape/pull/8)): a height from 0.6 to 5 m, in a pot or
  planted outdoors.
- The item search finds types and English names too (Ottoman, Rice cooker).
- The room bar scrolls with a mouse wheel.

## 0.3.1

- **Wall openings**: a passage with no door, 0.6 to 4 m wide, at door height or up to the ceiling. Put one or more in a
  wall to leave only part of it standing; people, pets, light and walk mode pass through.
- The build bar's category tabs and item cards scroll with a mouse wheel.

## 0.3.0

- **Kitchen islands** ([#6](https://github.com/muratozturkdev/homescape/issues/6)): counters, the stove, sink,
  dishwasher, oven and fridge can stand away from a wall; near a wall they still stick to it. A counter in an island has
  no wall cabinets.
- **Half walls** ([#6](https://github.com/muratozturkdev/homescape/issues/6)): every wall can be full height, half
  height (1.05 m) or open. Light passes over a half wall; people, pets and walk mode do not.
- **Sliding glass doors** ([#6](https://github.com/muratozturkdev/homescape/issues/6)), 1.2 to 3.6 m wide, that let
  daylight in like a window.
- **Double windows** ([#7](https://github.com/muratozturkdev/homescape/issues/7)): two sashes that open from the
  middle, each following its own sensor.
- **Fixed windows** that do not open ([#5](https://github.com/muratozturkdev/homescape/pull/5)).
- **Apartment mode** for flats: no roof, the street the right number of floors below, and the entrance opens onto the
  stairwell.
- **63 new items**: lights (night light, floodlight, light panels, neon sign), climate (portable AC, wood stove,
  extractor fan), media (turntable, floor speaker, streaming box, smart display, voice assistant), security, smart
  devices (hub, server rack, solar inverter, phone on a charger, UPS), kitchen (toaster, multicooker, freezer, wine
  fridge, ironing board), bathroom, furniture (bar stool, crib, pouf, coat rack, treadmill, exercise bike, piano, office
  chair), decor (wall clock, candles, Christmas tree, wall shelf, memo board...), pets, garden and garage. Beds come in
  three sizes and the sofa has a two-seat option.
- Plans are now saved in format 8. Older versions never write over them: they stop syncing until they are updated.

## 0.2.1

- The average temperature counts only indoor rooms: terraces, balconies and gardens no longer change it
  ([#3](https://github.com/muratozturkdev/homescape/issues/3)).
- LED strips have their own length, set in their card; the strip, its glow and its light follow it, and it never gets
  longer than its wall ([#4](https://github.com/muratozturkdev/homescape/issues/4)).
- Installing or updating the app builds exactly this version.

## 0.2.0

- Open-plan rooms: walls can be left out ([#2](https://github.com/muratozturkdev/homescape/issues/2)). In edit mode click
  a wall to select and delete it, or use the new Walls list in the room card, where a room can also lose all its walls.
  The rooms keep their own name, Home Assistant area and stats; lamps light the whole open space, and walk mode, people
  and pets pass through. Balcony and terrace railings can be removed the same way.
- Room names can be hidden in the 3D view (the tag button in the tool column, on phones in the three-dot menu).
- The sample home's names follow the language.
- The top bar fits small phones: under 640 px fullscreen moves into the three-dot menu.
- Plans are saved in a new format (6). Homescape 0.1.0 never writes over them: it stops syncing until it is updated.

## 0.1.0

- First release: Homescape in the Home Assistant sidebar through ingress.
