# Wireframes: Intro, Main Menu, World Generation, World Map, Settings, Load, Legend

**Owner:** `ui/screens/*` · **Depends on:** [`../../02-systems/24-ui-and-input.md`](../../02-systems/24-ui-and-input.md), [`../../02-systems/01-world-generation.md`](../../02-systems/01-world-generation.md)

## Intro

The intro comes in two styles, chosen by the Intro style setting: `deep` (the default) and `hall`. Both are played by the same screen, from content, and both end the same way.

The hall intro:

```
┌────────────────────────────────────────────────────────────────┐
│                                                                │
│   ████▄ █████ █████ ████▄ █   █ ▄███▄ █     █▄ ▄█              │
│   █   █ █     █     █   █ █   █ █   █ █     █ ▀ █              │
│   █   █ ████  ████  ████▀ █████ █   █ █     █   █              │
│   █   █ █     █     █     █   █ █   █ █     █   █              │
│   ████▀ █████ █████ █     █   █ ▀███▀ █████ █   █              │
│                        ▲                                       │
│        ▲              ▲▒▲            ▲                         │
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│
│                                                                │
│                    a hall beneath the world                    │
│                                                                │
│                    Any key or click to skip                    │
└────────────────────────────────────────────────────────────────┘
```

The hall intro is a short animated scene, about 45 seconds, drawn on the text grid in the game's glyphs and palette: seven dwarves leave a hold with no room left in it, walk out past their wagon, a rabbit that bolts and a deer that does not, strike the first pick into an empty mountain with a spark, and `DEEPHOLM` rises out of the rock column by column. Its scenes, art, cues, captions and colours are content (`03-content/intro.md`); the screen only plays them. The stage is centred in the window with the caption on the row under it, and its ground, rock and sky run on to the window's edges, so it fits any window size. The last row says "Any key or click to skip" in the dim colour.

The deep intro:

```
┌────────────────────────────────────────────────────────────────┐
│                                                                │
│████████████████████████████████████████████████████████████████│
│▒▒▒▒▒▒▒▒▒▒░░░░          ▄▄▓▓▓▓▓▓▄▄            ░░░░▒▒▒▒▒▒▒▒▒▒▒▒│
│▒▒▒▒▒▒▒▒▒░░        ▄▓▓██████████████▓▓▄          ░░▒▒▒▒▒▒▒▒▒▒▒│
│▒▒▒▒▒▒▒▒░░     ▄▓████▓▓▒▒░░████░░▒▒▓▓████▓▄       ░░▒▒▒▒▒▒▒▒▒▒│
│▒▒▒▒▒▒▒▒░░     ▀▓████▓▓▒▒░░████░░▒▒▓▓████▓▀       ░░▒▒▒▒▒▒▒▒▒▒│
│▒▒▒▒▒▒▒▒▒░░        ▀▓▓██████████████▓▓▀          ░░▒▒▒▒▒▒▒▒▒▒▒│
│▒▒▒▒▒▒▒▒▒▒░░░░          ▀▀▓▓▓▓▓▓▀▀            ░░░░▒▒▒▒▒▒▒▒▒▒▒▒│
│████████████████████████████████████████████████████████████████│
│                                                                │
│                    The deep blinked first.                     │
│                                                                │
│                    Any key or click to skip                    │
└────────────────────────────────────────────────────────────────┘
```

The deep intro is a film of about 45 seconds in big block art: every art pixel is a cell, or a square of cells, filled with a block or shade glyph in two colours of its own sixteen-colour palette, with checker dither, scanline hatching and speckle for texture. It cuts straight from scene to scene: a dwarf goes down a shaft on a rope, his lantern swinging, and stops at the bottom for a drink; an eye the size of the rock condenses out of static, opens, looks about and blinks; the wall behind him cracks and a torrent of glowing water bursts out all round him, and he finishes his drink; his silhouette rises against the water's light, raises a pick and strikes; and the rock shatters into `DEEPHOLM`. Its palette, inks, scenes, layers, camera keys, effects (palette cycling, pans with parallax, cuts, shakes, flashes, dithered fades and static) and captions are content (`03-content/deep-intro.md`); the screen only plays them. The pictures fill a letterboxed strip, drawn at the largest whole scale that fits the window and centred, with black above and below it and stone pillars at its sides when the window is wider. The art is always drawn at that one scale: nothing zooms, and a close shot, such as his face, is an image of its own reached by a cut. Its captions are few, on the row under the strip, and the last row is the skip line.

It plays at launch, before the main menu, when the Intro at launch setting is `always`, or `first time` and it has not yet played at a launch (whether it has is saved with the settings and kept by Reset to defaults); `off` never plays it at launch. The main menu's `[i] Intro` plays it again whatever the setting. Both play the style the Intro style setting names. Any key skips it (a fixed key; a modifier pressed alone does not count), and so does a click; when it ends or is skipped the main menu opens. With Reduced motion on (by default the system's preference, `02-systems/24-ui-and-input.md` § Accessibility and comfort) it does not move: it shows its title, with the caption and the skip line, still for `INTRO_STILL_MS` (the deep intro's title scene just before its closing fade, the hall intro's last frame), then ends as it does. Each style has a short piece of music of its own (`02-systems/24-ui-and-input.md` § Music), heard when the intro is opened from the main menu. Captions are the strings `intro.<id>` (hall) and `deep_intro.<id>` (deep), the skip line `ui.intro.skip`. A test build skips it at launch unless the page is opened with `?intro=on`, which leaves the decision to the setting.

## Main menu

```
┌────────────────────────────────────────────────────────────────┐
│                                                                │
│                    D E E P H O L M                             │
│                 a hall beneath the world                       │
│                                                                │
│                  ▶ [n] New world                               │
│                    [t] Tutorial                                │
│                    [c] Continue   (Emberhall · Year 2)         │
│                    [l] Load                                    │
│                    [g] Legends                                 │
│                    [o] Settings                                │
│                    [i] Intro                                   │
│                    [p] Playground                              │
│   ▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒≈≈≈≈▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒   │
│   (decorative slice of the last save's surface, or a          │
│    generated demo slice when no save exists)                   │
└────────────────────────────────────────────────────────────────┘
```

`Continue` loads the save written last that is not a final one (an ended fortress's view-only record, § Load), whatever its game date: two saves made at the same tick (a quick save, work done while paused, another) give the later, and so does a save of an older game loaded, played and saved, and its line names that save's fortress and year (`ui.menu.continue_sub`, "Emberhall · Year 2"); it is hidden when no such save exists, so a fortress that has just fallen is never reopened by `Continue`. The line follows the store: a save deleted or imported on the Load screen is seen in it on the way back. A save that `Continue` cannot open is said under the menu, in the words of the Load screen's failure line. `About` is hidden until the app has an About screen. `Tutorial` starts the tutorial (§ Tutorial). The first time `New world` is chosen, before any tutorial has been offered or started from this menu, it asks first with the `c_tutorial` confirmation ("Is this your first fortress? The tutorial sets up a friendly site and walks you through the basics, a step at a time. Play it?"): `Yes` starts the tutorial, `No` (the default) opens world generation. That it was offered is saved with the settings, as whether the intro has played is, and Reset to defaults keeps it. A test build makes no offer unless the page is opened with `?tutorial=offer`.

The menu, and at launch the intro before it, is up before the game itself has come (`01-architecture/architecture-overview.md` § The parts of the page), and looks and answers the same. An entry chosen before then is done as soon as the game is there; until then a line under the menu says so ("New world: one moment, the rest of the game is still on its way."), and another entry may be chosen instead. When the rest does not come, or graphics mode's art does not, the line says why in the alert colour (no connection; a newer release is out; not known) and what will happen, and where loading the page again is a way on, `[r] Load the page again` stands first in the menu. With no connection it does not load the page, which would be gone, and says so.

`Playground` opens the playground's menu, a panel like this one titled "Playground", "build and dig at once, for free, with no creatures" under it, and its entries `[m] Meadow and hills`, `[f] Forest`, `[r] Inside the rock` and `[b] Back`; choosing a site starts the playground on it (`02-systems/24-ui-and-input.md` § Playground). `?playground` opens one at launch.

## Tutorial

The tutorial walks a new player through the basics of a fortress, one step at a time, over the ordinary fortress screen of an ordinary game, and leaves them when the hearth is lit.

**The site.** It generates the standard-size world of the seed `TUTORIAL_WORLD_SEED` and embarks on one of its regions with the `balanced` preset, as `Embark` would; the fortress is a normal fortress, saved and loaded like any other. The region is the one that ranks first by, in turn: the fewest missing essentials of its site summary (soil, trees, water: `02-systems/02-embark-and-loadout.md` § Site summary), the lowest peril, a river or brook, the `temperate_forest` biome, the fewest traits, a temperate climate, and the lowest id. Oceans and other biomes no one can embark on are not ranked. The rule, not a region id, is fixed, so the tutorial keeps a friendly site when world generation changes.

**The box.** While the tutorial runs, a box is drawn over the top left corner of the map view, `TUTORIAL_BOX_COLS` wide (narrower when the map view is): its title names the step and the count, the step's text follows, wrapped, and its last row holds two buttons.

```
┌─ Tutorial · step 4 of 15 ────────────────┐
│ Open Designate with [d]: Dig is chosen.  │
│ First the way in: click the grey right   │
│ beside open ground, then the third tile  │
│ straight into it (or Enter twice), a     │
│ passage one tile wide. It can take a     │
│ door. Behind it dig a box from corner to │
│ corner: five by five is a good first     │
│ room. They start once time runs:         │
│ [Space].                                 │
│ [F1] skip step  [Shift+F1] end tutorial  │
└──────────────────────────────────────────┘
```

The last three steps are done when a thing stands, not when it is ordered. Once such a step's orders are given the box shrinks to its title, one line that says what is waited for (`ui.tutorial.wait.<what>`, no longer than the box is wide) and its buttons, until the thing stands or the orders are gone: `trees` while more trees are marked for felling than when the step began (with the logs in stock and the number asked for), `beds` while a bedroom is planned with the bedroom tool or a bed placed in a bedroom does not stand yet (`door` instead while the planned bedroom wants a door, with none in stock and none ordered), and for the placed hearth what it lacks, in the order of its inputs: `order` (too few blocks, and none ordered), `stone` (ordered, with no stone in stock to cut them from), `blocks`, `log`, and else `building`. While the game is paused the line is `paused`, but `door` still shows: that is the player's to order.

Every key a step's text or a button names is the key its binding has now (24 § Settings): the text is read in the global and panel-letter contexts, the step's panel, and then the map and list contexts, so a letter the panel and the map both have is the panel's, and a panel letter in it puts that panel's keys first for the keys after it (`[z]`, then `[s]`), and a kind of the Zones menu puts the zone inspector's keys first, as the new zone's settings show in the menu's place (`[z]`, `[s]`, then `[p]` is the stockpile's preset, not the pasture), so a rebound key shows as rebound. Each step's text names the keys that work from where the step before leaves the player (24 § Input model: inside a panel its own letters come first), or says the keys that get there. `F1` (Global, "skip the tutorial step") goes on to the next step, and `Shift+F1` ("end the tutorial") ends the tutorial at once; a click on a button does the same. A click elsewhere on the box does nothing, and the map under it is reached by panning. The box is drawn only while the fortress screen is on top; a screen or dialog over the fortress hides it, and the tutorial goes on. The raid banner and the feed's cards stand to the right of it.

**The steps.** The steps are content (`03-content/ui-keymap-and-screens.md` § Tutorial): each row names its text (the string `tutorial.<id>`), its highlight and its check. A step waits for the player: it is done when its check holds, and the next step then begins. The checks are a fixed set, each read from the simulation's readers or the presentation state; a check that compares against the step's start takes that start when the step begins, and a check with two parts holds when each part has held at some time during the step:

| Check | Done when |
|---|---|
| `view_moved` | the camera has moved (or the whole map fits the view), and the level has changed and come back to the one the step began on |
| `looked` | the look panel has shown a tile with no dwarf of the fortress on it, and one with a dwarf of the fortress |
| `dig_designated` | `TUTORIAL_DIG_TILES` tiles or more are designated for digging at once: more than the passage, so the room is marked too |
| `stairs_designated` | a tile is designated for down stairs or up/down stairs, or more tiles are down or up/down stairs than when the step began |
| `stockpile_made` | a stockpile zone exists that accepts at least one item category (a new stockpile takes nothing until its preset or a category is chosen) |
| `workshop_placed` | a workshop exists, planned, under construction or built |
| `study_ordered` | a study's order exists (`02-systems/12-workshops-and-professions.md` § Studies), at a workshop or for the fortress |
| `order_queued` | a work order of a recipe exists, at a workshop or for the fortress; a study's order is not one |
| `farm_plot_made` | a farm plot zone exists with a crop chosen for the current season; in a season no surface crop grows in (winter), with a crop chosen for any season |
| `labors_changed` | any dwarf's labors differ from what they were when the step began; one who came or died since does not count |
| `paused_and_sped` | the game has run at 2× or 4×, and has been paused while it ran, since the step began |
| `saved` | a manual or quick save of the fortress has been written since the step began |
| `trees_felled` | `TUTORIAL_LOGS` logs are in stock, as the stock bar counts wood |
| `beds_stand` | a bed stands in a bedroom |
| `hearth_lit` | the hearth stands |

The checks are made after every key and click, after a save is written, and otherwise every `TUTORIAL_CHECK_MS`. A check never acts: the tutorial changes no simulation rule, gives no command and draws on no random stream, so a fortress played with it is the fortress played without it.

**Highlights.** A step's highlight draws over the UI in the key colour, without any glyph changed: a panel id highlights that panel's title row while the panel is open, and otherwise its entry in the hotkey strip of status row 2; `z`, `speed` and `menu` highlight the level, the speed and the `[Esc] menu` fields of status row 1. A highlight that is not on screen (a strip entry a narrow window drops) is not drawn. Highlights never block input: they take no click and no key.

**The end.** After the last step, the box says `ui.tutorial.done` ("The hearth is lit. This is a deepholm now, and it is yours. A door in the passage comes next: order one with [o], set it with [b], and choose Lock on alert in its panel. Then ore: a stair down into the rock, and your miners say when they notice some. [?] has a page, Start, on what to do first, and lists every key."), or, when the last step was skipped, `ui.tutorial.done_skipped` ("That is the tutorial. The fortress is yours. Lost? [?] has a page, Start, on what to do first, and lists every key."), with one button, `[F1] close`. The tutorial ends when it is closed or ended, and when the fortress is left: a load, a new game or the main menu. It is presentation state and is not saved: a saved tutorial fortress loads as a plain fortress.

Strings: `ui.menu.tutorial` "Tutorial", `ui.busy.tutorial` "Making the tutorial world...", `ui.tutorial.title` "Tutorial · step {n} of {total}", `ui.tutorial.done_title` "Tutorial · done", `ui.tutorial.skip` "[F1] skip step", `ui.tutorial.end` "[Shift+F1] end tutorial", `ui.tutorial.close` "[F1] close", `ui.tutorial.done`, `ui.tutorial.done_skipped`, `ui.tutorial.wait.<what>`.

## World generation

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ New world                                                                    │
│ Seed  [ coldmere-4471________ ]  [r] random                                  │
│ Size  ( ) small 32   (•) standard 64   ( ) large 96                          │
│ [g] Generate                                                                 │
│ ┌──────────────────────────────────────────┐  Stage: names ▓▓▓▓▓▓▓▓▓▓ 100%    │
│ │≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈│                                  │
│ │≈≈≈≈""""♣♣♣∩∩▲▲▲∩♣♣""≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈│  Land 41%   Mountains 6%         │
│ │≈≈"""♣♣♣♣∩▲▲▲▲▲∩∩♣♣♣""".≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈│  Rivers 7    Volcanoes 2         │
│ │≈"""""♣♣∩∩▲▲▲∩∩♣♣♣""""..≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈│                                  │
│ │  (completed world preview)              │                                  │
│ └──────────────────────────────────────────┘                                  │
│ [Enter] Continue to the map        [Esc] Back                                │
└──────────────────────────────────────────────────────────────────────────────┘
```

Generate runs synchronously. On return, the screen shows the completed preview and the final stage at 100%. Another seed or another size is another world: the one shown goes, and Generate makes the next.

While the seed field has the focus its keys stand beside it, dim: `[Enter] done` (Generate's own `[g]` is on its button, so it is not said twice); on a grid too narrow for them there, beside Generate. A letter is typed there, so `random` shows no `[r]` while the field has the focus, and once the seed is typed in, Generate shows no `[g]` either and the words beside the field are `[Enter] done, then [g] generates` (an untouched seed takes `g` as Generate).

On a large screen (at least `FRONT_WIDE_COLS` columns and `FRONT_WIDE_ROWS` rows; 137 × 77 cells at 1920 × 1080) the screen takes the room: the preview is a square, as tall as the screen less four rows and no wider than the columns the setup leaves (where that holds the chosen size, the largest whole number of cells a region that fits: a standard world a region a cell at 1920 × 1080), on the left, and the setup stands in a column `FRONT_SIDE_COLS` wide on its right, the two centred together: from the box's second row the title, the seed, the size and Generate as sketched, then the stage line, the land, mountain, river and volcano figures a row under it, and `[Enter] Continue to the map` and `[Esc] Back` under them, a row apart. Each cell of the larger preview samples the world as the small one does.

In graphics mode (`02-systems/24-ui-and-input.md` § Graphical interface) each cell of the preview is the picture of the region it samples, as on the world map below.

## World map

```
┌────────────────────────────────────────────────────────────┬───────────────────────────────────┐
│≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈  │ Coldmere                          │
│≈≈≈≈""""""♣♣♣♣♣∩∩∩▲▲▲▲∩∩♣♣♣♣""""≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈ │ Alpine                            │
│≈≈"""""♣♣♣♣♣∩∩∩▲▲[▲]▲▲▲∩∩♣♣♣♣"""".≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈ │ No surface soil: no farms or grass│
│≈"""""""♣♣♣♣♣∩∩∩▲▲▲▲▲∩∩♣♣♣♣♣""""..≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈ │   up here. Farm in a cavern or on │
│≈""""""♣♣♣♣☺♣∩∩∩▲▲▲▲∩∩∩♣♣♣♣""""...≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈ │   mud; graze in a cavern.         │
│≈"""""""♣♣♣♣♣♣∩∩∩▲▲▲∩∩∩♣♣♣""""....≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈ │ No trees: wood only from the      │
│≈≈""""""""♣♣♣♣∩∩∩∩∩∩∩∩♣♣♣"""".....≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈ │   wagon, logs you bring, caravans │
│≈≈≈"""""""""♣♣♣♣∩∩∩∩♣♣♣♣""""......≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈ │   and cavern fungus.              │
│≈≈≈≈"""""""""""♣♣♣♣♣♣♣""""".......≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈ │ No water on the surface: drink    │
│≈≈≈≈≈"""""""""""""""""""".........≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈ │   what you bring or brew; dig down│
│≈≈≈≈≈≈"""""""""""""""""..........G.≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈ │   to a cavern lake.               │
│  (cursor [▲] · civ homes ☺ G · rivers blue · ruins Ω)      │                                   │
│                                                            │ Soil     none: bare rock          │
│                                                            │ Trees    none                     │
│                                                            │ Shrubs   none; no grass; cave moss│
│                                                            │          below                    │
│                                                            │ Water    none on the surface      │
│                                                            │ Stone    igneous: rhyolite,       │
│                                                            │          andesite and 4 more      │
│                                                            │ Ores     likely cassiterite,      │
│                                                            │          magnetite and 5 more;    │
│                                                            │          deepsilver likely, beside│
│                                                            │          the Sea of Fire (about 26│
│                                                            │          levels down)             │
│                                                            │ Climate  cold, about 2°C; summer  │
│                                                            │          17°C, winter -13°C; spring│
│                                                            │          and autumn as cold       │
│                                                            │ Bats     1 roost, in the first    │
│                                                            │          cavern                   │
│                                                            │                                   │
│                                                            │ Wealth  ▓▓▓░░ 3                   │
│                                                            │ Peril   ▓░░░░ 1                   │
│                                                            │ How many raiders come, how soon,  │
│                                                            │ and which great beasts.           │
│                                                            │ Temper  ▓▓▓░░ 3                   │
│                                                            │ Temper is the climate's harshness:│
│                                                            │ cold, storms and heat.            │
│                                                            │ Trait: Frostmarrow                │
│                                                            │ Winter cold in spring and autumn; │
│                                                            │   wild yaks, more snow leopards.  │
│                                                            │                                   │
│                                                            │ Who comes here                    │
│                                                            │ Goblins             no land route;│
│                                                            │                     arrives from  │
│                                                            │                     the E edge.   │
│                                                            │                     Goblin raids  │
│                                                            │                     from the      │
│                                                            │                     second year.  │
│                                                            │ Great beasts        none          │
│                                                            │ Dangerous animals   snow leopard  │
│                                                            │ Other animals       mountain goat,│
│                                                            │                     wild yak      │
│                                                            │ Below               not known     │
│                                                            │                                   │
│                                                            │ Neighbors                         │
│                                                            │ Mountainhome        9 regions (E) │
│                                                            │ Hillfolk            5 regions (S) │
│                                                            │ Wildwood            3 regions (W) │
│                                                            │                                   │
│                                                            │ ←→↑↓ move (Shift: 8) · click map  │
│                                                            │ [f] filter  [?] legend            │
│                                                            │ [Enter] Embark here  [Esc] Back   │
└────────────────────────────────────────────────────────────┴───────────────────────────────────┘
```

On a large screen (as New world's, above) the map is as wide as the world, at most the columns the panel's own width leaves, and the region panel takes every column right of it, so no empty band stands between the map and the panel (a standard world of 64 regions at 1920 × 1080: the map 64 cells, the whole world, the panel 72). Below that size the panel is `SIDEBAR_COLS` wide and the map takes the rest, as sketched.

Filter panel (`f`): under its title the number of sites it keeps, the matching regions where a fortress can embark ("312 sites match", "1 site matches"; ocean and glacier, where no one can embark, are not counted); with any filter set, `[n] next match` beside it, here and among the region panel's keys, puts the cursor on the next of them, row by row over the map and round again, and with the cursor on one says which it is ("3 of 15"); checkboxes for biomes (A to Z by the names shown, each with its sign as the map draws it), min/max sliders for the three ratings ("Peril max [-] 3 [+]": `+`/`-` on the focused row, and a click on its `[-]` or `[+]` lowers or raises it by one and selects the row, while a click elsewhere on the row only selects it), river / volcano toggles, trait list. `[o] only this land` beside `[f] close`, by key or by click, leaves only the land the list's cursor is on; on a land that is alone already it reads `[o] all lands` and brings them all back. A click on a land selects it and switches it, so two lands alone are three clicks: the one, `[o]`, the other. Matching regions keep full color, others dim one step (`dim(c, 1)`). The cursor starts on the region nearest the centre where a fortress can embark (and that the filter keeps, when one is set), by Chebyshev distance, ties to the lowest id, so the first screen shows a site and its keys; on a world with no such region it starts at the centre. Among those sites it starts on one with no frostbite from the first night and no missing essential (soil, trees and surface water; `02-systems/02-embark-and-loadout.md` § Site summary), looking no farther from the centre than the world's size / `START_SITE_REACH_DIVISOR` (24 § Tuning constants), so it never starts in a corner. The kind of land goes first: an easy start's biome (`START_SITE_EASY_BIOMES`: temperate grassland and forest), else a biome that is not a hard start's (`START_SITE_HARD_BIOMES`: wetland, desert, tundra and alpine, with their mud, sand, cold or bare rock), else any. Among sites of that ease who comes there goes next: a place that goblins visit at peril 1 to `START_SITE_PERIL_MAX`, else a quiet one, else one of a higher peril, for a game taken as it is offered should have its raids. Of those a place without `beastwood`, whose wolves and bears come in double packs, goes before one with it (play-test 62). Of those the nearest, by the same distance and ties; with none there, on the nearest with no frostbite from the first night, anywhere; and on the nearest site after all when every one it keeps has frostbite from the first night. The centre of a world is mountains, and its nearest site is often alpine rock with no soil, trees or water, whose nights may fall below −25 °C from the arrival. Without the preference for an easy start, a wetland's marsh pools made it the nearest site that lacks nothing on many worlds. On the thirty generated worlds `probe-1` … `probe-30` the cursor starts on a temperate forest on twenty-six and a temperate grassland on four, every one lacking nothing and visited by goblins, at peril 1 on twenty-six and 2 on four, at most 10 regions from the centre and 3 on the median world. A player who wants the mountain or the cold moves the cursor to it; the region panel still says what it costs. It has its own colours whatever the biome: the region's glyph in `black` on `world_cursor`, a bright yellow, blinking with the designation blink (23 § Animation) and steady when Reduced motion is on. River regions draw blue `~`; a region where a fortress ended draws the ruin mark, a `magenta` `Ω` (T-690), over rivers and biomes, so a player choosing a site sees where the old fortresses stood: a region whose world map holds a ruin (`WorldMap.ruins`, `02-systems/02-embark-and-loadout.md` § Ruins) or that a fortress of the Legends names (one that ended before ruins were kept); civilization home glyphs and colors replace rivers, ruins and biomes. The legend (`?`) lists the biomes, the river and the ruin mark ("ruins of a fortress", `ui.worldmap.legend_ruin`). The region panel lists name, biome, volcano, the site's missing essentials, the site summary, five-cell rating bars (a dim line under the Peril bar reads "How many raiders come, how soon, and which great beasts.", or in a quiet region "A quiet region: none of its dangers comes in arms.", and one under the Temper bar "Temper is the climate's harshness: cold, storms and heat."), traits, each fortress of the Legends that stood on the region, by its record ("Ruins of Frostreach: Abandoned in Year 1 by 7 dwarves.", `ui.worldmap.ruins`, dim; a new embark there finds the last fortress's ruin, § A new embark on the same world; a record written before T-672 names no region and shows nowhere), who comes here (below), and every neighbour's distance and cardinal arrival edge (the site's `civEdges`, a land edge: on a coast whose nearest edge to it is sea, the nearest land edge, `02-systems/02-embark-and-loadout.md` § Local map specification; for a civilization that no land route reaches, "no land route" in place of the distance, and the edge it still arrives from, as in the Goblins row above; its caravans and raiders come in from that edge all the same); there is no relief field.

Legend panel (`?`): under its title one row per biome (its glyph and name, A to Z by name, as the filter panel lists them), then one row per civilization with a home on the world, its home's mark as the map draws it and "home of the Goblins" (`ui.worldmap.legend_home`), then the river and the ruins of a fortress; `[?] close` under them.

The site summary is `02-systems/02-embark-and-loadout.md` § Site summary, one row per subject with its label in a `SITE_LABEL_COLS` column and its value wrapped under it: Soil, Trees, Shrubs (with grazing), Water, Stone, Ores, Climate (with summer, winter and `frostmarrow`'s long winter), Bats (the bat roosts counted on the site's own map, `ui.site.bats_first`, `ui.site.bats_second`, `ui.site.bats_both` or `ui.site.bats_none`; `ui.site.bats_looking` until then). After them two lines, each wrapped with a two-cell indent: "This site has: …" (`ui.site.has`) and "Scarce here (dear from caravans): …" (`ui.site.scarce`), the lacks, both in the text color, every good named (a material by its name, a class or a word by `ui.site.good.<good>`, and the `salt` material by `ui.site.good.salt` "salt crust", apart from rock salt; a good the map gets only by a roll as "likely giant bones", `ui.site.likely`), "none" when a list is empty (02 § What a site has and lacks). A row names at most `SITE_LIST_NAMES` species, layers or ores and then "and N more". Counts read "about"; ores read "likely". Above it, each missing essential is a line in the alert color with its consequence and workaround, wrapped with a two-cell indent (`ui.site.lack.soil` "No surface soil: no farms or grass up here. Farm in a cavern or on mud; graze in a cavern.", `ui.site.lack.trees` "No trees: wood only from the wagon, logs you bring, caravans and cavern fungus.", `ui.site.lack.water` "No water on the surface: drink what you bring or brew; dig down to a cavern lake.", and, after them, `ui.site.frostbite_arrival` "Frostbite from the first night: nights fall to about -31°C, and below -25°C dwarves outside are wounded. Dig a room underground on the first day; they idle and sleep there."). The Climate row ends with a later season's frostbite, "; frostbite on winter nights (about -28°C)" (`ui.site.frostbite_later`). Each trait has its own "Trait:" line and under it dim lines saying what it does (`ui.site.trait.<id>`; for `gemsprings` on a site with no soil, `ui.site.trait.gemsprings_dry`, since its springs need soil). The panel's key rows show on every region and keep its last rows: "←→↑↓ move (Shift: 8) · click map" (`ui.worldmap.move`), then `[f] filter  [?] legend`, then `[Enter] Embark here`, or, on an ocean or a glacier, a dim "No embark here: move to land" (`ui.worldmap.no_embark_move`) in its place, and `[Esc] Back` after it where it fits. In a panel too short for the text and all three, the move row gives way before the text scrolls. When the text above them is still longer than the window, `PageUp` `PageDown` (Panels) scroll it a page and the wheel over the panel three rows a notch, a dim `▲` or `▼` at the panel's right edge shows there is more, and moving the cursor starts the next region at the top.

Two blocks end the panel, each after an empty row, its head in the key colour, its labels in a `COMES_LABEL_COLS` column and its values wrapped under themselves, every name written out:

- *Who comes here*: Goblins, their distance and edge and the first year a raid may come at the region's peril (18 § Schedule; "61 regions (W). Goblin raids from the second year."); Great beasts, a row for each the region can send (18 § Great beasts), its picture (graphics mode), its name and what it is after (`ui.site.beast.<id>`, or the first sentence of `ui.threats.beast_takes.<id>` for a beast without one), or "none"; Dangerous animals, Other animals and Passing herds ("saiga, in spring and autumn", left out where none pass) from 02 § Site summary; Below, "not known". In a region of peril 0, and in one of `serene_vale`, where only a thief comes, one sentence stands for the goblins and the beasts: "A quiet region. No goblin raid, ambush, siege or great beast comes here, however rich the hall. A thief may." (`ui.site.quiet`), and nothing says where the goblins would come from. Under the Peril bar's own note, with no filter set and a good site of an easy start's biome that goblins visit somewhere, "[n] goes to a place that goblins visit." (`ui.worldmap.quiet_next`): the key, or a click on the line, puts the cursor on the nearest such site.
- *Neighbors*: the Mountainhome, the Hillfolk and the Wildwood, each with its distance and edge.

In graphics mode (`02-systems/24-ui-and-input.md` § Graphical interface › Screens outside the fortress) the map keeps its grid, one region a cell, and every key and click; each cell is a picture of the sprite atlas (`02-systems/23-rendering.md` § Graphical mode › The sprite atlas) in its own colours:

- **The region** is its biome's ground seen from above (`world:<biome>`: the ocean's waves, the ice's cracks, the forests' trees, the peaks with snow on the mountains and more on the alpine, the dunes, the steppe's tufts), every pixel drawn, so the regions join into one picture; every other tile, by a hash of its region, is mirrored, so a wide forest does not read as a grid. Over the ground: the river, as a half river from the region's middle to each edge it flows in by and to the edge it flows out by (`world:river/<class>/<edge>`, two, four or six pixels wide for a brook, a river and a major river), so neighbouring regions' rivers meet on their shared edge; a pond in the middle where the region has a lake or its river ends in one (`world:lake`); then a civilization's home (`world:home/<civ>`: the Mountainhome's gate in a peak, the Hillfolk's houses, the Wildwood's great tree, the goblins' tower), else a fortress's ruin (`world:ruin`). So the glyph mode's order holds (a home is shown over a ruin, a ruin over a river), and the ground under them shows too.
- **The filter** dims the regions it rejects one step (`dim(c, 1)`), every pixel of their picture, as their glyphs are.
- **The cursor** is a thick frame in `world_cursor` round its region, outside its cell, rimmed in black inside and out (an eighth of a cell thick, at least two pixels), with a tick of the same at the middle of each side pointing at it, half a cell long, so it shows over any ground and is found at a glance on a wide map. Over the region lies a light fill of `world_cursor` (`WORLD_CURSOR_FILL`, 30%), through which its picture, river, home or ruin still shows; the fill blinks with the designation blink (23 § Animation), on in its first phase, and is steady with Reduced motion. The frame never blinks.
- **The side panel** is a stone panel against the map: its frame on the rule and the screen's right edge, its first line (the region's name, the filter's or the legend's title) its title. The filter's check boxes are switches (not key caps), and each biome's glyph its picture; the legend's biome, home, river and ruin glyphs are their pictures. The rating bars are bars.

## Settings

```
┌──────────────────────────────────────────────────┐
│ Settings                                         │
│ ▶ Auto-pause on danger          [on ]            │
│   Auto-pause on alert           [off]            │
│   Hints                         [on ]            │
│   Colorblind palette            [off]            │
│   Zoom                          [Auto]           │
│   Display                       [Glyphs]         │
│   Edge scrolling                [off]            │
│   Autosave each season          [on ]            │
│   Snapshots kept                [4   ]           │
│   Combat log                    [hits only]      │
│   Keybindings ▸                                  │
│   Master volume                 [80%]            │
│   Mute all                      [off]            │
│   Music volume                  [50%]            │
│   Music                         [on ]            │
│   Sound volume                  [50%]            │
│   Sounds                        [on ]            │
│   Ambience volume               [50%]            │
│   Ambience                      [on ]            │
│   Intro at launch               [first time]     │
│   Intro style                   [deep]           │
│   Reduced motion                [off]            │
│   Wheel up goes                 [down a level]   │
│   [d] Reset to defaults         [Esc] Back       │
└──────────────────────────────────────────────────┘
```

Master volume, Music volume, Sound volume and Ambience volume run from 0% to 100% in steps of 10% (`←` `→`, `Enter` or a click step them round); Mute all is on or off, as the mute key turns it, and silences every sound without changing the others (`02-systems/26-audio.md` § The mix); Music is on or off, as the music key turns it (`02-systems/24-ui-and-input.md` § Music), Sounds turns the sound effects on or off (§ Sound effects there), and Ambience the bed of the place in view (`02-systems/26-audio.md` § Ambience). Intro at launch steps round `first time`, `always` and `off`, and Intro style between `deep` and `hall` (§ Intro). Reduced motion on stops the map's designations blinking (`02-systems/23-rendering.md` § Animation), stills the graphical map, shows the intro's title still and keeps an alert from flashing the log strip; its default is the system's `prefers-reduced-motion` (`02-systems/24-ui-and-input.md` § Accessibility and comfort). Wheel up goes steps between `down a level` (the default) and `up a level`: where a notch of the wheel up over the map takes the view, the wheel down going the other way; the wheel over a panel and `Ctrl` or `Shift` with the wheel do not change with it (`02-systems/24-ui-and-input.md` § Input model). Zoom is `Auto` or a fixed level (0.75, 0.875, 1, 1.5, 2); a stored 1.5 from before 2026-12-19 reads as `Auto` once (`02-systems/24-ui-and-input.md` § Accessibility and comfort). Display steps between `Glyphs` and `Graphics` (the default), as the display key does (`02-systems/23-rendering.md` § Graphical mode). While the display is `Graphics`, a row `Graphics zoom` follows `Wheel up goes`: it steps round `Auto` (the default) and the levels of `ISO_ZOOM_LEVELS` (`1×` to `4×`), the scale of the graphical map, which `Ctrl` + wheel and `Ctrl+↑` `Ctrl+↓` also set while the map is shown (`02-systems/23-rendering.md` § Graphical mode › Camera); in glyph mode the row is not drawn and the setting keeps its value. After it, also in graphics mode only, `Minimap` is on (the default) or off: the minimap and the level gauge over the map view (`02-systems/24-ui-and-input.md` § Graphical interface › The minimap and the level gauge). Under the list a dim line says that `Auto` picks a larger cell on a large window and that a fixed zoom keeps the old look. In graphics mode, where two rows have an `Auto`, the line names its row and says what its value does: "Graphics zoom Auto: a closer map on a large window." while Graphics zoom is selected, "Interface size Auto: larger text on a large window." on any other row; set to a fixed value, the row's line names it as the row shows it, "Interface size 1.5×: the same on any window. Auto: larger text on a large one." ("Graphics zoom 2×: the same on any window. Auto: a closer map on a large one."). The panel is as wide and as tall for either row's line, so it holds still as the cursor moves. When the window is too small for the requested zoom, a line in the alert color says so, by the row's name, and names the window it needs, in CSS pixels, by the least grid of the mode at that level (`02-systems/23-rendering.md` § Canvas and cells), both zooms worded as the row words them: `Interface size 2× (shown at 1.5×: needs 1664 × 832 px)` in graphics mode at 1280 × 800, `Zoom 1.5× (shown at 1×: needs 1920 × 1080 px)` in glyph mode (`Zoom Auto (shown at 0.75×: …)` for `Auto`).

In graphics mode (`02-systems/24-ui-and-input.md` § Graphical interface › Menus and dialogs) each value is a control in the value colour, and the row still changes the setting on a click, as `Enter`, `Space`, `←` and `→` do. An on-or-off setting is a switch (green, its knob at the right, when on) over its `[on]` or `[off]` cells: the words stay in the screen's text, the switch stands for them, and its tooltip says `on` or `off`. Any other value is a stepper: a `[←]` button, the value's word on a plate as wide as the widest value shown (`Graphics`, `down a level`), a `[→]` button, so the arrows stand in two columns; `[←]` steps the setting back as `←` does and `[→]` on as `→` does, each choosing its row too. The stepper may run past the glyph value's cells; the rows, the brass of the chosen one and the panel widen to it.

Keybindings sub-screen:

```
┌──────────────────────────────────────────────────────────────────────┐
│ Settings · Keybindings                                               │
│ Action                                        Key                    │
│ Global                                                               │
│   cancel tool → close panel → game menu       Esc  fixed             │
│ ▶ pause / resume                              F8  (default Space)    │
│   speed up (1× → 2× → 4×)                     +                      │
│   …                                                                  │
│ Map                                                                  │
│   pan or move the map cursor (Shift: 10)      ←                      │
│   …                                                                  │
│ [Enter] rebind  [Del] default  [d] all defaults  [Esc] Back          │
│ Conflicts with Units panel: wounded dwarves first / list order       │
└──────────────────────────────────────────────────────────────────────┘
```

Every binding is listed under its context's heading (24 § Settings gives the order and the rules); the cursor moves over the bindings and skips the headings, `PageUp` `PageDown` by ten. `Enter` on a row, or a click on it, then a key rebinds it; `Esc` cancels the capture. `Delete` or `Backspace` gives the row its default back ("pause / resume: back to Space."), and `[d]` every binding ("Every key is back to its default."). A refusal is shown on the last line in red, and a conflict also draws the binding that has the key in red. Failed rebinding uses the shared registry messages `ui.settings.binding_conflict`, `ui.settings.binding_modifiers`, `ui.settings.binding_fixed` and `ui.settings.binding_browser` and leaves every binding unchanged; a reset says `ui.settings.binding_reset` or `ui.settings.bindings_reset`. The sub-screen's own keys are fixed (`03-content/ui-keymap-and-screens.md` § Fixed keys).

Strings: `ui.settings.title`, `ui.settings.title_keybindings`, `ui.settings.row.*` (the rows), `ui.settings.value.*` (each value as the settings store spells it, a space written `_`: `ui.settings.value.hits_only` "hits only"), `ui.settings.footer`, `ui.settings.editor.*` (the editor's column heads, `fixed`, `(default {key})`, `[letter]` and its two key lines), and the context headings `ui.keymap.context.<context>`, which Help shares. An action's wording is its keymap row's own text.

## Load

```
┌─────────────────────────────────────────────────────────────────────┐
│ Load                                                                │
│ Manual                                                              │
│ ▶ Emberhall · Day 12 of Summer, Year 2 · 23 dwarves · 18,450 ☼      │
│   ┌────────────────┐                                                │
│   │▒▒▒▒......▒▒▒▒▒▒│  thumbnail 48×27                               │
│   └────────────────┘                                                │
│ Autosaves                                                           │
│   Emberhall · Summer, Year 2 (auto)                                 │
│   Emberhall · Spring, Year 2 (auto)                                 │
│ Snapshots                                                           │
│   Emberhall · Winter, Year 1 · Autumn, Year 1 · …                   │
│ Finished                                                            │
│   Coldvein Hold · fell in Year 4 (view only)                        │
│ [Enter] Load  [x] Delete  [e] Export  [i] Import  [Esc] Back        │
└─────────────────────────────────────────────────────────────────────┘
```

Inside a group the save written last stands first (as `Continue` picks, 24 § Screens outside the fortress), then the later game date. With more saves than rows the list shows the part that holds the chosen one, and a group's name comes into view with its first save. A row ends with when the save was written, in the player's time zone, where the store knows it: `· saved 2026-12-16 14:32:05`, so saves of the same day, or of the same tick, can be told apart. A save stored before the time was kept has no such ending (a quick save's id still gives its time) and stands after those that have one.

A Finished row is an ended fortress's final save. It says how the fortress ended and that it is a view-only record, not its date and counts: "{fortress} · fell in Year {n} (view only)" (`ui.load.end.fell`), "retired in Year {n}" and "abandoned in Year {n}" (`ui.load.end.retired`, `ui.load.end.abandoned`). The end is the save header's `end` (`save-format.md` § Header JSON); a final save written before the header kept it reads "fell" when no dwarf was living and "retired" otherwise.

While a save is opened, from here, by `Continue` or by a quick load, the screen says "Opening the hall..." (`ui.busy.load`), and no key is taken until the hall is up or the fault is said.

After a successful `Import` the imported save is selected, with its thumbnail, so `Enter` loads it; a failed import leaves the selection where it was and says why under the list, as a save that does not open does. After a `Delete` the cursor stays where it was, on the save that took the deleted one's place.

In Safari, when there is a save, the row over the buttons says "Safari deletes saves after a week without playing. Export them to keep them." (`ui.load.safari`), unless Safari has promised to keep them (`01-architecture/persistence.md` § How long a browser keeps the saves); what a failed import or load says stands a row higher then.

In graphics mode (`02-systems/24-ui-and-input.md` § Graphical interface › Menus and dialogs) the selected save's thumbnail is a picture, not glyphs: a map seen from above in the minimap's manner, each thumbnail cell a square three quarters of a cell wide, in a box with an iron frame under the save's row, from its fifth column. Its cells are map holes that the screen paints (`01-architecture/graphical-mode.md` § The cell buffer's map hole), so a 48 × 27 thumbnail takes 36 × 21 cells and its frame, and the rows under it move up to follow the box. A tile of ground (a blank, a floor, grass, water and their like: `` .,'"`·:;-_~≈░`` and the blank glyphs) is its glyph's colour laid over its background (80% over black, 50% over a colour; a blank its background), softened 60% toward the mean of the ground tiles around it and itself, so a meadow reads as one field. Any other glyph (a tree, a flower, a creature, a building, a wall) with at least three of its four neighbours ground is a dot in its own colour, half a tile square, on the mean of those neighbours' ground; among other things it is a tile of its colour (80% over black), so a building's walls stay whole. A third of the tiles, by a hash of their place, are 12% darker, as the minimap's. The picture is centred in the box on black. A screen too short for the box shows no preview.

## Legend

```
┌──────────────────────────────────────────────────────────────────┐
│ Coldvein Hold                                                    │
│ Founded Spring, Year 1 at Ashfell (mountain, wealth 3, peril 3)  │
│ Fell on Day 4 of Winter, Year 4.                                 │
│ The last dwarf, Solveig Deephand, died of her wounds.            │
│                                                                  │
│ Years 3 · Peak population 41 · Deepest level 6 · Wealth 52,300 ☼ │
│ Dwarves lost 34                                                  │
│ Milestones                                                       │
│   Spring 1  The hearth was lit.                                  │
│   Summer 1  The first bar was smelted.                           │
│   Autumn 2  The first cavern was breached.                       │
│   Winter 3  The pale metal was taken.                            │
│   Spring 4  A siege broke on the gate.                           │
│   Autumn 4  A thing of the Hollow was slain.                     │
│   Winter 4  The blackest day: 9 dwarves fell.                    │
│ Notable                                                          │
│   Orm Ashbrow slew 14 enemies. Gnashvein the captain returned    │
│   twice. A magma wyrm came up in Winter, Year 4.                 │
│ Last words (log)                                                 │
│   !! The Hollow opens its mouth.                                 │
│   !  Brynja Coldhammer has bled to death.                        │
│   …                                                              │
│ [Esc] Back                                                       │
└──────────────────────────────────────────────────────────────────┘
```

Strings: `ui.legend.*`: the list's title and rows (`ui.legend.row`, `ui.legend.row_testing`), `ui.legend.none`, the record's lines (`ui.legend.founded`, `ui.legend.stats`, `ui.legend.lost` for the dwarves lost, "Dwarves lost {n}", a line of its own under the numbers and none when none were, `ui.legend.remembered` for the heading of the epitaphs under it (24 § The legend record), `ui.legend.milestones`, `ui.legend.notable`, `ui.legend.last_words`, and `ui.legend.folded` for a folded last word, "{line} ({n} days)"), a testing fortress's mark and note, the scroll line and the two buttons.

Every line of the record wraps at the screen's width, at word boundaries, so no word is cut at the edge. A continuation row is indented two cells under its line's own text: a last word's lines up after its `!!` or `!` mark, and a milestone's after its date. The cause's first sentence, the date of the fall, is a line of its own, and the last dwarf's sentence starts the next, as the picture shows. The Legends list keeps one row per fortress, cut with "»" when it is longer than the row.

In graphics mode (`02-systems/24-ui-and-input.md` § Graphical interface › Menus and dialogs) the record keeps its words, its wrapping and its cells, and is dressed: the fortress's name in the key colour; each heading (Milestones, Notable, Last words) in the key colour with an iron rule after it to the panel's edge, and a blank row before it, which the scroll counts; before each milestone's first row the calendar's icon (`icon:panel/calendar`) and its date dim; before each kill of note the portrait of its doer, one cell, by the species the record keeps for it (`killDoers`): a dwarf of its name's looks (`render/sprites/appearance.ts`), bare-headed, a child's bust when it was a child at its latest kill, and any other species its own portrait, so a named dog is a dog; a record written before it kept them knows its doers by name alone: an animal's species when the name is a creature's id or name (an animal with no name of its own is named by its species), else a dwarf of that name's looks, grown and bare-headed; before each last word's first row the log's icon of its mark (`!!` the danger's `icon:log/danger`, `!` the alert's `icon:log/alert`), its mark in that kind's colour. Each sits in the indent's last cell, a cell before the line's words. The keys are buttons with key caps, as in every menu.

Keys: `↑` `↓` and the wheel scroll the record a row, `PageUp` `PageDown` a page less one row, `Home` `End` to its ends. The scroll counts wrapped rows and stops at the last page, with the last row on the page's last row, so the scroll line ("↑↓ Scroll 43/62") never shows a number above its total.

## Far places

`far_map`, over the fortress from Our raids `[w]`; the simulation keeps its speed under it. The land about the hall, close up, out to the reach of a march, with the hall and every far place the hall has heard of: the mark of its kind (a rumour has a mark of its own), its name and the days to it. No name covers a mark or another name: among many places close together the words slide up or down beside their mark, and a name with no room left is not written; the rows at the side say it, and the cursor on the place writes it. The road to the chosen place is drawn over the land. At the side the places as rows, the nearest first, and the chosen one told as in Our raids; of an old hall that was scouted, who lived there and how it ended.

`↑` `↓` or a click choose a place; `Enter` or a double click opens the send screen for it, `s` the same with scouts; `Esc` goes back. The marks are `src/render/sprites/art/places.ts`, the picture `src/render/far-map.ts`, the screen `src/ui/screens/far_map.ts`.

## Sending a raid

`send_sortie`, over the fortress or the far map. The simulation stands still while it is open and goes on at its old speed after, since what it says is of the party as it is now. One wide window, titled "Our raid on Cinder Hole" or "Our scouts to Cinder Hole". Over the columns: what the place is and who is there, what it holds, the days out, there and home and the most they take to gather, with the day they would be back ("3 days out, 1 day there, 3 days home, and up to 3 days to gather first. Sent today, they are back by 24 Spring."); while the passes are closed to them, in the alert colour, "Not before spring: they would be on the road in winter. 3 days out, 1 day there, 3 days home."

| Column | Raid | Scouts |
|---|---|---|
| 1 Who goes | Every squad with a switch and how many of it can go. A chosen one shows its members, each with weapon and what is worn on the body ("no body armor" with none, whatever the head and hands wear), for a sneak "loud" for one in metal, and who stays and why; who was close to the dead the place has to answer for, or to one in its cage, is marked ("Dain's friend", "wed to Dain"). Then a medic, a miner and a handler from those in no squad, two of the three at most (with two chosen, the third's row has no keys and says so), with "takes our only free pick" under a miner when nobody who stays, but for soldiers, has a pick and none lies free, and the animals that carry, `SORTIE_MAX_BEASTS` at most (with so many chosen the rows of kinds that have more say so, and one with none chosen has no keys). Then how many go and how many stay | One or two dwarves, those in no metal first |
| 2 What they do | Sneak or storm, each with what it means. Whom the raid is for, where the grudge book has an open line for dead of ours there ("Those who killed Dain Pinehammer sit there."). What of the hall's own lies there ("Before any goods: our 5 iron bars."), which is always taken first. What to take first besides, up to three, numbered in order: all that the place is known to hold, those the hall lacks marked with why. One of the hall's own in its cage stands before all ("Einar and Ketil, in the cage"); then the goods, and by plain names "whoever is in the cage", "their weapons", "stolen goods", "a wand". A sneak is not offered what the holders have on them or give, and a line says so. When to turn back, with the count ("3 of 7"). Food and drink against what the hall has ("42 of 300"), the cages for the beasts there that need one (cattle come on a rope), for a goblin hold what they take along for its wall, the room for goods, and that without a miner, or in a sneak, only a third of what the rock holds comes along. That they cannot be called back | What scouts do and what they bring back; food and drink |
| 3 How it may go | The trial fights, the warnings, the red box, the last word | That scouts do not fight |

It opens with an order that could be sent as it stands: the squad with the most who can go, the best medic, for an old hall or a barrow field the best miner, two animals, one of the hall's own in the cage first and then the goods the hall lacks, turn back at a third; the way the last raid on a place of that kind went in, and before the first storm where half of them or more wear metal, else sneak. The chosen way has a lit lamp as the trials have, and the trials' heading names it ("We tried the sneak 48 times").

**The truce.** For a camp of the goblins the third column opens with what taking it buys (18 § The answer), in green, by its last day: "If we take it: no goblin raid until 16 Spring." Where they are used to it, a dim line says that it buys nothing.

**The trial fights** (27 § The reckoning; `core/reckoning.ts`). One lamp a trial in rows of 16, sorted: green for won, amber for turned back, red for lost, dark for one still to come; the count is the shape's, never a fixed one. Under them the three counts, then how many are struck down, how many are dead or lost, how many are taken alive (for a place whose people take captives, and wherever a trial saw it), what is likely to come home (of more than ten kinds the nine dearest and "other things"; an artifact by its name), what the middle one of the trials that brought anything is worth and how many did ("About 340 ☼, in 41 of 48 tries.") beside the same days at home, and with every clean count what it cannot show ("No try lost them all. A chance under one in 16 may not show."). Where half the trials or more turned for home, a line says why: at the order, and that a party told to stay longer wins some of those and is lost in others; as thieves who were seen, on a barrow field or in a lair, where they do not stay to fight; or, told never to turn, because the day was over. The heading says how far they are: "Trying the fight out... 4 so far", with "..." in the place of every figure; from six on "Only 6 tries of the storm: a rough idea", with "about 2, at worst 4 or more", "few or none, at worst 1 or more", "none so far", goods without counts and "Some 300 ☼ perhaps, in 5 of 6 tries."; from twelve on the counts as above. The rows are kept free from the first, seven of them for the goods, the worth and what the trials cannot show, so nothing under the trials moves as they end. They never hold up the sending.

A place that the hall has emptied has no trials and no red box: the head says "Nobody is there now. Goblins may come back from autumn.", names only what still lies there, and the third column says that there is nobody to fight, and whether there is anything to bring. Its people's answer is left out.

**Warnings**, in the alert colour: for a place known by words alone, that the odds are for what such a place may be, may be far off for this one, and that scouts would tell (what is likely to come home is then named without counts); how many wear metal, for a sneak; that a sneak has nothing to go for, where nothing is known that it could take; that goblin raiders may come meanwhile, by the first date of the Threats panel, and not while a camp taken keeps them off unless a raid is owed; for a people's place, whom of ours it holds and whether this party goes to the cage, that it is wary ("They know us there. Nobody sleeps: a sneak will be seen."), how many fewer hold it than when our last raid came, and what its people will do about it, struck or taken (27 § What each people does back); for a hold that its captain has an artifact of ours, where scouts have seen it; for an old hall, a barrow field and a lair, what is known to be the matter with it: the traps and the fallen passage, the hour the dead rise, that what is taken out of a mound may be asked for again, that the beast cannot be barred and will come if it is robbed; that the last with any skill in medicine go along, with the wounded they leave ("Nobody stays who has learned to heal. 1 wounded lies here."), scouts too; that the hall's best at medicine goes, when that is two levels or more above the best who stays, and whom the wounded will have ("Kari Frost is our best healer. At home the wounded will have Otta Reed, a novice healer."); how many soldiers stay, and that more than half of the hall's fighting skill goes, where it does.

The window is 47 rows, 54 for a place whose people have something to say back, and higher where a column has more to say, up to the screen. It does not shrink again while it is open. A column that is longer still scrolls, with the wheel over it or `PageUp` `PageDown`; the last word and the keys stay at the foot.

**The red box** says what is gone if none come home: the dwarves, the animals, the worth of the kit, and how many the hall goes on with.

**The last word** is the day they are home, over it how many days of food or drink are left to those at home where they are fewer than `SORTIE_LARDER_KEEP_DAYS` ("The hall has 9 days of drink left."), or in its place up to two of the reasons the order would be refused, in plain words, and then `Enter` is dim; pressed all the same, it is answered there in red until the order is another: "They cannot be sent yet. Needs 14 meals. The hall has 9."; in winter, when no choice helps, "Not before spring." stands in its place (T-1794). The screen asks 27's `check` at every draw, so `SendSortie` never surprises. Three confirmations may follow, all defaulting to No: first, before a settlement is robbed, `c_sortie_robs` with their regard before and after (`c_sortie_robs_deep` when it falls so low that no caravan comes for longer than the two years), `c_sortie_odds` when a third of the trials were lost, or else `c_sortie_hopeless` when no more than one in ten was won and a third of the party usually does not come home, once for an order, and `c_sortie_artifact` for the artifact that goes along, or for two and more one question that names them all with their bearers and what they are worth together, `c_sortie_artifacts` (T-1861).

Every line that can be changed takes the cursor: `↑` `↓` within a column, `←` `→` `Tab` across, `Space` changes it, `+` `-` step a count or a name; a click does what `Space` does. `s` changes between scouts and fighters; a place only rumoured takes scouts alone. `Enter` sends and closes the far map too, so that the party stands in Our raids; `Esc` or a right click goes back with nothing sent. The choices are `src/ui/sorties/draft.ts`, the words `send-words.ts`, the drawing `src/ui/screens/send_sortie.ts`.

## Somebody is missing

`muster`, over the fortress: the question when the time of a muster is up and somebody has not come (27 § The muster). It opens by itself while one of the two auto-pause settings is on, over the fortress or as soon as the page over it is closed, and from Our raids `[a]`. The simulation stands still while it is open.

It names the missing, with a portrait and what keeps each ("asleep", "hurt", "on the way"), says how many stand ready and how many had come and are gone again, shows the trial fights of those alone, as the send screen does, and the day on which it is called off with no answer. `y` goes without them (dim with fewer than two fighters), `w` waits a day, `n` calls it off: the game goes on at its old speed. `Esc` puts it off and leaves the game stopped. The screen is `src/ui/screens/muster.ts`, the lamps `src/ui/sorties/trials-view.ts`.

## A tale

`tale`, over the fortress from Our raids. The simulation stands still while it is open and goes on at its old speed after. The fight of a raid that is over, shown again from its film in the ordinary map view in either mode, in a brass frame that says so ("It has happened: Our raid on Cinder Hole, 14 Summer, Year 4"), with the tale beside it.

- **The picture.** The map view on the fight's own small map, with a camera, a zoom and a turn of its own. The tale leads it: to the one the moment is about and what he fights, between moments to the middle of the fight, and at the end after those who leave, or to the cage they opened. The place is dressed (27 § The tale, *The place*), and the last picture is the party on its way home with what it carries, or those they let out. The arrows take the view, `f` follows one of them, and `f` again gives it back to the tale. The line that is happening stands under the picture for five seconds of watching (`CAPTION_MS`; a pause stops the count) and then goes, while the panel keeps it marked; at the end it stays. Lines that come close on one another wait their turn, and one whose moment is five seconds of the fight past (`CAPTION_TICKS`) is passed over, also after a jump.
- **The panel.** The place, the day, how it ended. The tale, the line of now marked, those to come dim; a click on a line goes to it. Then who is there and how each is ("fighting, left arm hurt", "carried by Brynja", "bound and dragged off", "running in dread", "in their cage" for one they put there after the fight, "on the way home"), a click follows him; how many of the holders are left; what was taken. `Tab` shows the fight's log in their place, without the advice the hall's log gives. `k` or a click on the map shows Look's view of one of them, a thing or a tile, without its line on care.
- **The track** at the foot, with a mark for each moment; a click goes there. Beside it stands which line of the tale is lit, `line 4 of 10`.
- **The pace.** "As it is told", as it opens: quick over the road in, near life while blows fall, slow at the first who falls and at the last blow. A whole fight takes half a minute to a minute. `1` to `4` are half, one, two and four times life, `.` a quarter of a second.
- **Going back** is playing it again from the beginning, up to 0.1 s; up to 0.4 s for a tale without a film, which is fought again.
- **When it cannot be shown**, the tale stands in the frame to be read, with one line of why: it has no film and the rules of fighting have changed since, it is older than the last twelve, or nobody was there.

`p` keeps the fight of a tale, or lets it go; `[` and `]` turn to the raid before and after. The keys are § A tale of `ui-keymap-and-screens.md`. The fight is `src/app/tale-fight.ts`, its picture `src/app/tale-map.ts` over the dressed place of `src/app/tale-place.ts` and `src/app/tale-readers.ts`, all behind `src/ui/sorties/tale-show.ts`; the words are `src/ui/sorties/tale-words.ts`, the drawing `src/ui/screens/tale.ts`.

## A new embark on the same world

A fortress can end and a new one start on the world it stood on (T-672):

- From the game menu, `Abandon fortress` (`c_abandon`, default No) ends it (`02-systems/24-ui-and-input.md` § Game menu) and opens the world map at once.
- When a fortress ends another way (retired, or the hall fell silent), its legend shows `[Enter] New embark on this world` beside `[Esc] Back` when the fortress has a world map; `Enter` or a click opens the world map. `Esc` goes to the main menu as before.

The world map opens on the world as the save holds it with the ended fortress's ruin added (`02-systems/02-embark-and-loadout.md` § Ruins), the cursor on the ended fortress's site, with the main menu behind it (`Esc`). The region panel names the fortresses of the Legends that stood on each region (§ World map). Choosing a site opens the embark screen as for a newly generated world, with the last embark's preset (`embark.md` § Presets menu), and with a new party of seven and a new default fortress name: each embark on a world draws its own, and never an old fortress's name (`02-systems/02-embark-and-loadout.md` § Party generation, § Fortress name). The new fortress keeps its own calendar, from the first day of Spring, Year 1, as every fortress does. A legend opened from the main menu's `Legends` offers no new embark.

Embarking on the ended fortress's site finds its ruins (T-686): the halls, shafts and stairs it dug, its smoothed walls (engravings worn smooth), most of its constructions (some have fallen), and a few dozen of its lasting items lying where it left them, a quality level worse and half of each stack, the valuables mostly looted. Its wagon and supplies, its food, drink, cloth and corpses are gone, and the civilizations meet the new expedition as strangers. The ruin is told when the fortress ends, so the halls lie undiscovered until the new dwarves dig into them or walk down the old stairs; the new fortress's log opens with a note naming the last one, "The ruins of Wolfcrown lie somewhere on this site." (`ui.embark.ruin_here`). Ruins pile up: a second fortress ended on the same site leaves its own ruin over the first, and the world saved with the next fortress keeps them all. Another site of the world is generated exactly as before.

## Text input

The modal `text_input` dialog: a prompt, one text field, the count of characters, and two buttons. It renames a dwarf or a squad.

```
  Rename Ketil Ironvein

  [ Ketil Ironvein___________ ]
  14/24
  [Enter] accept  [Esc] cancel
```

Printable keys append and `Backspace` deletes, up to the field's maximum. `Enter` answers with the text, trimmed; an empty text is not accepted and the count row says "Type at least 1 character." `Esc` cancels. No key reaches the screen below.
