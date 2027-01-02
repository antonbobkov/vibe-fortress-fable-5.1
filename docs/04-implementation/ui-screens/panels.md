# Wireframes: Fortress Panels

**Owner:** `ui/panels/*` · **Depends on:** [`fortress-screen.md`](fortress-screen.md), the owning system documents

All panels are `SIDEBAR_COLS` (36) wide; shown here at that width. They stand the map view's height beside it; in graphics mode one whose rows fit in `GUI_PANEL_OVER_SHARE` of the map view's rows is laid over the map, as tall as its rows (down to two rows above the boxes at the map view's bottom right at most: a taller one lays itself out in those rows, its lists scrolling; so does one taller than the share whose lists scroll, a workshop or a category's Build list, where those rows are at least `GUI_PANEL_SCROLL_MIN_ROWS`), a line of keys it draws at its foot standing a blank row under the rest ([24](../../02-systems/24-ui-and-input.md) § Fortress screen layout), so a panel keeps such a line in the lower half of its rows, under three blank rows or more, or right under its content. Each has a title row that ends with `[x]`, a button that closes the panel as `Esc` does with no tool armed (the key that opens each panel is in the Hotkey column of the fortress panels table, and Help lists it), an optional filter row, content, a separator and an action row. While a filter is in use the title row shows it, its count first so that the filter's text is what a narrow title cuts: `Units · 3 of 80 · filter: xxx` (Jobs the same with its job counts, Log with the entries of its tab, Stocks without counts, `Stocks · filter: xxx`); the filter ends when the panel closes.

A panel's own letters come before the panel letters ([`ui-keymap-and-screens.md`](../../03-content/ui-keymap-and-screens.md) § Panels, D-253): an accelerator is the bare letter, written `[w]`, and also takes the letter with `Shift`; the few actions kept on `Shift` (set a fire, dump, melt, slaughter, suspend, kill, the compost heap) are written `[S-d]` and the bare letter does not reach them. A panel letter the open panel does not bind opens its panel; `Esc` then a letter reaches any panel. Every action row is clickable: each `[k] words` piece of a key row does on a click what its key does, and a piece whose key does nothing now (no job, animal or request selected) is text with no click. A piece of two keys steps either way: the left half of `[←→] pick`, `[↑↓] item` or `[+/-]` does the first key, the rest of the piece the second; `[S-↑↓] move` moves an order up as far as its `↑`, down after it (`[+/-]` beside an order's count adds one or takes one, ten with a shift-click, as `Shift` does with the keys).

What a panel reads of the whole fortress it reads once while the world stands (`PanelContext.worldStamp`, `whileWorldStands`): the recipes a workshop can run, a missing input's step back, the food in stock, the types of a Build category and the dwarves' thoughts are worked out once a tick or command, however many rows ask. What only the content decides (a category's or an input's picture, a text's wrapping at a width) is worked out once and kept.

## Zones (z)

Zones shows one of two views (T-680): the menu, the kinds of zone to make and the fortress's zones; or a zone's inspector, its settings, in the menu's place. `z` opens the menu, from anywhere and over a zone's settings; over the menu it closes Zones.

```
│ Zones                          [x]  │
│ [s] Stockpile [f] Farm plot     │
│ [p] Pasture   [b] Bedroom       │
│ [d] Dining    [h] Hearth          │
│ [o] Hospital  [r] Barracks        │
│ [a] Archery   [m] Meeting       │
│ [t] Tomb      [u] Dump          │
│ [i] Fishing     [g] Gather          │
│ [c] Sanctum   [S-k] Compost       │
│ ─ Choose a kind, then drag.        │
│ Click a zone for its settings.     │
│ ── Zones (4) ───────────────────── │
│ /filter: [ __________________ ]    │
│ Stockpile #1 (Food)       30 tiles │
│ Stockpile #2 (Nothing)    12 tiles │
│ Farm plot #1              24 tiles │
│ Bedroom #1                 9 tiles │
│                                    │
│ Click a zone to open · / filter    │
```

A box that is nothing but rock says "Stockpile: this is rock. Dig it first, [d]." in place of the rule (T-1794). A letter or a click on a kind chooses it, and the two help lines become the tool's ("─ Drag, or click two corners.", "Usable tiles show ▒, others x."). A zone is drawn as a dig box is (24 § Input model): a drag, or a click at one corner (the status row then reads "Stockpile 1×1 (1 tiles, 1 qualify) · click the other corner, or drag · [Esc] lets go", the rectangle following the cursor) and a click at the other; one tile is two clicks on it. The list under the kinds names every zone, by kind in the menu's order and each kind by its number (14 § Names and numbers; a stockpile with its preset, as in the log), with its size in tiles at the right (a name too long for the row is cut, never the size); with none it reads "No zones yet.". A click on a row opens that zone's settings and centres the map on it; by keyboard `Tab` and `Shift+Tab` move a focus (inverted) through the rows, scrolling them, and `Enter` opens the focused one; with no zone `Tab` keeps its global meaning. The rows fill the panel down to its keys line, and the wheel over them scrolls them three rows a notch (a focus scrolled out of view is let go). A late fortress has seventy zones, its rooms under thirty farm plots, so the list has a filter, as the Log's and Stocks' do: `/` or a click on the field types into it (the kinds' letters then type, they do not choose), and the list keeps the zones whose name, as the list shows it, holds the text, any case ("hearth" keeps Hearth hall #1, "food" the food stockpiles), and the bedrooms of the dwarves whose name holds it ("thane" keeps the Thane's); each change focuses the first zone kept, `Enter` or `Esc` leaves the field, and `Enter` then opens the focused zone, so `/` `hearth` `Enter` `Enter` opens the hearth hall. The title then reads "Zones · 1 of 71 · filter: hearth", a text that keeps none reads "No zone of that name.", and the filter ends with the panel (24 § Rules, text input). The filter was chosen over jumping by kind letter (the letters choose a kind to make) and over folding kinds into header rows (one more step to every zone). With no row focused, `Enter` opens the zone at the map cursor or centre, and a click on a zone's tile on the map does the same. Opening a zone ends a kind chosen but not yet drawn.

**A bedroom in one box.** `[b]` in the menu, and `[b] 3 rooms planned, not cut yet` under the kinds while there are some, open the bedroom tool (24 § Input model, A room in one box) in the menu's place until `[y]` or `Esc`:

```
│ [y] zones menu                    │
│ Draw a box over rock. It is dug   │
│ with a wall round it, gets its    │
│ bed and its door, and becomes a   │
│ bedroom by itself.                │
│ [b] Bed: bed, 8 in stock          │
│ [w] One bed                       │
│ [d] Door: nearest way in          │
│ [g] Over floor: a zone alone      │
│ Priority [-] 5 [+]   (1 first)    │
│ [r] Another beside it (3×3)       │
│ door: 6 wait, 5 in stock          │
│ [o] order 1 (door)                │
│ ─── Planned (6) ───────────────── │
│ Bedroom 3×3       10 of 10 to dig │
│ [x] take back                     │
```

`[b]` goes through the beds (bed, stone bed, the pallets); until it is pressed the tool plans a wooden bed, or, with none in stock that is not spoken for, the other kind made at a workshop of which most lie to spare (T-1827), `[w]` one bed, two, none, `[d]` the nearest way, the four sides, no door, `[g]` what a box with floor in it means. The digits, `+` and `-` set the priority of the digging and of the furniture, not the game's speed. A line in the alert colour names the bed or the door of which more wait than are in stock and ordered, and `[o]` ("[o] order 3 (bed), 3 (door)") orders all that is short at once, beds and doors, each by the recipe of a built workshop, or with none that makes it of one being built, for which there is most material (T-1794). The planned rooms are listed with their tiles still to dig; a click or `Tab` chooses one and shows it on the map, and `[x]` takes back the chosen one, or the last given. When nothing fits beside the last room the `[r]` row says to dig the way on or to draw the next box. While Zones is open the map shows the bed and the door of every planned room as ghosts until they are planned buildings of their own. The settings of a made bedroom have `[r] another like this`.

A zone's settings replace the menu; `[y] zones menu`, a click on it, `z`, or `Esc` returns to the menu. Zones opened by a click on a zone's tile with Zones closed (24 § Inspection, the click ladder) leaves the map's clicks to the ladder; when the tile clicked is engraved, what its carving shows stands first, over the settings, in up to four lines (24 § Inspection, What a carving shows); a click elsewhere opens what is there, and `Esc` closes Zones instead of going back to the menu; `[y]` or `z` goes to the menu, which picks zones on the map again. While a zone's settings show, the kinds' letters are not keys: a panel letter the inspector does not bind opens its panel, so right after drawing a stockpile `b` opens Build and `d` Designate.

```
│ [y] zones menu                    │
│ ─── Farm plot #3 · 24 tiles ────── │
│►Spring  [ dimcap       ▼ ] (14)   │
│ Summer  [ dimcap       ▼ ] (14)   │
│ Autumn  [ sweetroot    ▼ ] (0)    │
│ Winter  [ dimcap       ▼ ] (14)   │
│ 18 growing · 4 ripe · 2 empty      │
│ 18 dimcap growing, ripe about      │
│ Summer 6                           │
│ Fertilize: on (12 in stock)         │
│ +1 yield a plant; uses 1 a sowing  │
│ (dung, compost, bone ash)          │
│ Seeds: each harvest gives one (50% │
│ of the time two); gathering wild   │
│ plants and caravans give more.     │
│ Too cold to grow: 4 of 24 tiles are │
│ under 2°C for dimcap.               │
│ 3 levels below the surface it stays │
│ warm all year. That is rock here: a │
│ farm there needs mud, from water    │
│ let in.                             │
│ Click a season to pick its crop     │
│ [a] all seasons                   │
│ [w] fertilize                       │
│ [x] remove zone  [e] resize       │
```

The kinds use names that fit a 16-cell column (Dining, Hearth, Meeting, Archery, Fishing, Gather, Sanctum, Compost); the full names stay in the tool prompt ("Dining hall · drag a rectangle, or click two corners") and in a zone's own name. After a drag the status row says what was made: "Stockpile #2 made: 12 tiles." (of a farm plot for which no season has a crop also "No crop is chosen yet: pick one for each season."), or, when tiles were left out, "Farm plot #1 made: 9 tiles (6 left out: 6 belong to another zone)." The reasons are counted per kind (another zone, not walkable, not soil, not beside deep water, and for a farm plot trees and shrubs, which stand on soil, and the other light). A farm plot is all lit or all dark (14 § Zones), so the tool keeps the light of the qualifying tile nearest the drag's first corner: the tiles of the other light show `x` while the rectangle is drawn, are not counted in its "qualify", and are left out ("Farm plot #1 made: 9 tiles (9 left out: 9 lit, the plot is dark).", or "… 9 dark, the plot is lit"). A rectangle across the edge of daylight in a dug chamber therefore makes a cave plot when begun in the dark and a surface plot when begun in the light. The line and the selection come as soon as the zone exists: at once while paused, when the `CreateZone` takes effect (24 § Input model), and at the next tick while time runs. The new zone is selected, so its settings show in the menu's place, and the tool stays chosen but idle: `Enter`, the arrows and the digits go to the inspector (a farm plot's `Enter` opens the season's crop list) until the pointer is pressed on the map again. A press on the map starts the next rectangle at once, so several zones in a row are one drag each, the menu showing while it is drawn; `Esc` drops the idle tool and goes back to the menu, and a right click drops it and keeps the zone's settings. A drag where no tile qualifies sends nothing and says why: the tiles another zone holds, counted per reason as above ("Stockpile: none of the 20 tiles qualify (20 belong to another zone)."), or, when no tile is another zone's, the rule ("Bedroom: none of the 4 tiles qualify (floor that no other zone holds)."). While a zone is selected and the tool is idle, status row 2 reads "Selected: Farm plot #3 (24 tiles)". The rule over a zone's settings names the zone and its size, `─── Farm plot #3 · 24 tiles ───`; a name too long for the rule is cut with `»`, never the size.

A cave plot whose crops the season's cold has stopped gives no day (07 § Player-facing behavior; T-1850): "25 cavewheat growing: the cold holds them back. They go on in spring." A crop that the coming winter will stop is dated after it. The advice under "Too cold to grow" is one of two, by what lies `NEAR_SURFACE_DEPTH` levels below the surface at the plot: soil to farm, or rock, where a farm needs mud from water let in.

A click on a season's name or its field opens the list of its crops. Under the season rows, the plot's tiles: those growing, those ripe (ready to harvest, 07's `plants.cropReady`: a crop in its last stage still grows until that stage has run out), and those empty, then the tiles without a crop that cannot be sown, counted apart by why (07 § Farm plots), each only when there are some: `· 9 under water (a crop drowns at depth 4)` (flooded to level 4 or more), `· 2 built over` (a built building covers them), `· 3 no longer soil` (the tile no longer qualifies). Those are not counted as empty.

A farm plot's four season rows work by keyboard as well as by mouse. `↑` `↓` move the highlight (`►` before the season) over the rows; it starts on the current season each time a plot is selected. `Enter` opens the highlighted row's crop list, in which `↑` `↓` and `Enter` choose and `Esc` closes it without a change; the list is as wide as the panel allows. `a`, or a click on `[a] all seasons`, sets the highlighted row's crop for every season in which that crop can grow (when the row is `none` it clears all four). `[y]` returns to the menu. A row's crop list holds `none`, then every crop the plot's light allows, A to Z, each in its place whatever the season. A cave plot that lamps light only in part, or any cave plot while glowcap seeds are in stock, lists glowcap too, dim and first, with "needs lamps: 4/9" (the tiles under a lamp, of all); it cannot be chosen. Under its counts a plot lit in part says, in the alert colour, "Lamps light 4 of 9 tiles. Glowcap needs a plot with every tile under a lamp: resize it [e]." A crop that cannot grow on the plot in that row's season is still listed and can still be chosen, but its name is dim and a short reason follows it in red, the first that applies, by the rules the crops grow by (07): `not in spring` (not one of its seasons; a cave crop, or any crop on a plot all under skylights, keeps no seasons), `too cold` (on the current season's row only: no tile of the plot comes up to the crop's minimum at any hour of a clear day of the season, its warmest tile at the warmest hour, 05's `seasonTempRangeAt`; the test growth makes each hour, so the list says the same at 4 am and at noon, while the cold note below reads the plot as it is now), `too hot` (on every season's row, read in any season: the season's mean on the plot, the middle of `seasonTempRangeAt(tile, season)` on its coolest tile, is over the crop's maximum, so the crop stands still most of each day; a desert summer's turnip is marked in spring), `needs ash` (a crop that grows only on ash, on a plot not all of ash tiles; the plot refuses it), `too late` (on a surface plot, a crop that cannot ripen before its seasons end, sown today on the current season's row and on the season's first day on the others, the reckoning of the late-crop note below). Such a crop has no seed note. A crop that can grow but whose maximum is under the season's midday peak on the plot (its warmest tile at the warmest hour), though not under the mean, keeps its name bright and has "hot at noon" after it in red: it stands still at midday and ripens later than its days say. A crop that can grow has under its name, dim, its days to ripen sown in that row's season on this plot and what it is for, "20 days · food" (07 § Player-facing behavior); a cave plot's list starts with a dim line that cannot be chosen, "Cave crops: grow in the dark, any season, if warm enough". A crop that can grow with no seeds in stock is listed with `(no seeds)` after its name, and the figure after a row is the seeds of that crop in stock, `(14)`, in red at 0, its tooltip "14 seeds of it in stock" (the word does not fit the sidebar beside the crop's field). The crop count under the rows reads "18 growing · 4 ripe · 2 empty", each count kept with its word when it wraps, and, dim, when its most-grown unripe crop ripens, "18 dimcap growing, ripe about Summer 6" ("…: will not ripen before frost"). When tiles of the plot are below the minimum temperature of the crop standing on them (of the current season's crop on an empty tile), a red note under the crop count says how many ("Too cold to grow: 4 of 24 tiles are under 2°C for dimcap.", for the species with most such tiles), followed by a dim line, "Rock 3 levels below the surface stays warm all year." (`NEAR_SURFACE_DEPTH`); with no cold tile the note is absent. Tiles above the crop's maximum have a note of their own under it, the same way ("Too hot to grow: 19 of 19 tiles are over 30°C for barley.", then, dim, "It grows again when the heat breaks; rock 3 levels below the surface stays mild all year."). On a surface plot a red note under it says when a season's crop cannot ripen before its growing seasons end: the current season's crop, which is not sown, and the season its seed is kept for ("Too late to sow strawberry this year: the seed is kept for spring. It needs 28 days to ripen; 9 are left.") and each other season's crop sown on its first day ("Sown in summer, strawberry … 25 are left at most."); 07 § Player-facing behavior gives the reckoning. The wireframe shows the cold note, which is not always there. Under the crop count the plot's `fertilize` setting and the units tagged `fertilizer` in stock ("Fertilize: off (0 in stock)"); `w`, a click on the line or on `[w] fertilize` turns it on or off (07 § Fertilizer); under it, dim, what it does, "+1 yield a plant; uses 1 a sowing (dung, compost, bone ash)", and where seeds come from, "Seeds: each harvest gives one (50% of the time two); gathering wild plants and caravans give more." A selected fishing zone shows the water it fishes, "Fishes a river of 40 tiles: 62 of 80 fish", and the catch, "A try lands a fish 35% of the time, +3% a fishing level" (09 § Player-facing behavior); in the alert colour "No fishable water: no tile of it faces deep, open water" when its water has gone, and "No dwarf can reach it: open a way to its banks" while its `fish` job is blocked for want of a path. A selected compost heap shows the items on it waiting to turn ("Turning: 4 items", 13 § The compost heap).

A selected hospital shows its room line, its beds against the living dwarves ("Beds: 1 for 80 dwarves (aim for 1 in 10)", or "Beds: 4 here, 8 in all, for 80 dwarves …" with several hospitals; in the alert colour while every hospital's beds × `HOSPITAL_BEDS_PER` are fewer than the dwarves, wrapped under itself), its traction benches and chests, its supplies (current in its chests over wanted, each with `[-][+]`), dim under them the orders the workshops keep for it (12 § Work orders, For the hospital: "Ordered at Clothier's shop #1: bandages.") and, with bandages wanted, none to be had, none ordered and some cloth in stock, "No bandages: cloth serves, a whole one to a wound. A clothier's shop cuts four from one.", and its patients: every dwarf under care, this hospital's own first ("Sif Coalhand: suturing"; the words are those of its view's care line), then those lying elsewhere with where ("Kari Veinspark · in a bed in Bedroom #3 (14,17,z28) · bandaging", "· lying in the halls (…)"), each wrapped under itself (17 § Player-facing behavior). One that the hearth hall does not get to with the Lock on alert doors shut says in the alert colour "Outside the Lock on alert doors: under Hearth nobody in the hall gets to its beds or its cloth." (T-1819). While no bandage and no cloth is to be had in the whole fortress, a line in the alert colour above the supplies says "No cloth or bandages: a bleeding dwarf cannot be bandaged.", wrapped over up to two rows; it goes as soon as one is to be had.

A selected tomb shows its room lines, then "Coffins ready: 1 of 2" with `[-][+]` at the right (the `-` and `+` keys do the same), in the alert colour while fewer stand ready than it keeps; when it is full (no tile can take another coffin) and fewer stand ready than it keeps, under it in the alert colour and wrapped, "Full: every tile holds a coffin or keeps the way in. Zone another tomb [z], or place a coffin [b]." (`ui.zone.tomb.full`); each standing order 12 keeps for it, dim ("2 coffins on order at Mason's workshop #1"); and, dim and wrapped, what the setting does ("Coffins from stock are placed here for the next dead, far end first; short of stock, Tomb #1 orders them at the mason's or carpenter's.") or, at 0, "Tomb #1 keeps no coffins ready: place them yourself [b > Furniture], or [+] to keep some." (14 § Burial, Coffins ready). Under them, each line wrapped: how many of the hall's dead rest in it, when any do ("Rest here: 7 of the hall's dead"); its ancestors, "Ancestors near: +1 to all" (the hall's bonus now, the best tomb's), under the tier "Ancestors: a fine tomb with 5 dead steadies the hall", or with too few coffins filled "Ancestors: 3 of 5 dead"; and "A burial here: +10 for friends", `buried_friend`'s value at its tier. Last, under a rule headed "Who lies here", the remembered who rest in it, the latest first, a row each of name, profession and the year it died ("Orm Ashbrow mason Y3"), `TOMB_NAMES` rows and then "… 2 more"; no heading for none.

A selected pasture shows its capacity (08 § Pastures and feeding) in lines that fit the panel, the verdict first so that nothing cuts it: "Feeds 0 of 6 grazers", in the alert colour when the tame grazers assigned are more than its grass feeds ("Feeds 2 grazers" with none assigned); then, dim, what it rests on, "35 grass; 64 a grazer" ("12 grass, 30 grazing shrubs; 64 a grazer", wrapped over two rows); with grazers on it, how long its grass lasts at them, "Grass for 12 days at 5 grazers", dim, in the alert colour under `PASTURE_BARE_WARN_DAYS`, or "Grass holds at 3 grazers" in the good colour; while it rests with grazers assigned (08 § Pastures and feeding, *Resting*), "Resting: its grazers graze outside until it has 32 grass" in the value colour, and before the hearth hall, when its grazers go out only once starving (*Breaking out*), "Resting until it has 32 grass: no hearth hall yet, so its grazers go out only when starving" over up to three rows; while no grazer is conceived for want of pasture (08 § Breeding, the pastures' room), the Animals panel's line, "Breeding stopped: 4 grazers; pastures feed 4 at full grass", in the alert colour over up to three rows; and, dim, while no animal is assigned, "Add animals: Animals [n], [p]." While some tame grazer of the fortress is on another pasture or none, `[m] move all grazers here` follows, and under it, indented, what the pasture would then feed, "Then: Feeds 4 of 9 grazers" (dim, in the alert colour when it is too small). `[m]` or a click on it puts every tame grazer of the fortress on the pasture (`AssignPasture` each), after asking when it would feed fewer than it holds (`c_move_all_grazers`, default No); the status row says "9 grazers to Pasture #2.", or in the alert colour "9 grazers to Pasture #2: it feeds 4 of 9 grazers."

```
│ [y] zones menu                     │
│ ─── Pasture #1 · 51 tiles ──────── │
│ Feeds 0 of 6 grazers               │
│ 35 grass; 64 a grazer              │
│ Grass for 3 days at 6 grazers      │
```

A stockpile made while paused can be configured immediately, before its `ZoneChanged` is dispatched. While its record is absent, the inspector reads the same empty filter, zero wanted containers, no links and `HAUL_PRIORITY` defaults as the item system, without creating state during drawing. Every editor action uses those defaults until a command creates the record; a deleted zone still reports that it is unavailable.

```
│ [y] zones menu                    │
│ ─── Stockpile #1 · 30 tiles ────── │
│ [p] Preset [Food ▾]              │
│ [g] tree  [q] settings             │
│ [v] materials                     │
│ ▸ Food          [■]               │
│ ▸ Drink         [□]               │
│ ▸ Seed          [▪]               │
│ Most barrels   [-]   8 [+]         │
│ Most bags      [-]   4 [+]         │
│ Most bins      [-]   0 [+]         │
│ Keeps one empty, fetches more as  │
│ goods fill them, up to this.      │
│ Priority       [-]   5 [+]         │
│ Min quality    [-]   0 [+]         │
│ Max quality    [-]   5 [+]         │
│ Materials [any]  Quality 0–5       │
│ Priority 5    Links: none          │
│ Usage 22/30 tiles                 │
│ ↑↓ select  ←→ open  Space toggle  │
│ [x] remove zone  [e] resize      │
```

The preset header names the preset the filter equals; a filter that equals none reads `Custom`, and an empty filter, which a new stockpile has, reads `Nothing`, with the line "Takes nothing: choose a Preset." under the header in the alert colour (13 § Stockpiles: a new stockpile accepts nothing). A stockpile that takes blasting powder or kegs and has a tile within 2 tiles of a fire (a burning tile, or a forge, furnace, kiln, kitchen, still, smokehouse or hearth: 03 § Blasting, the hazards) has the line "Powder is stored within 2 tiles of a fire." under the header in the alert colour. A Food stockpile (its filter takes food, and only food and drink) with no barrel lying on it, in a fortress with no empty barrel to bring, has the line "No barrels: food here rots four times faster than in the wagon. Order barrels [o]." under the header in the alert colour, wrapped to the panel's width (at most three rows); choosing a preset that makes it so says on the status row "Food on a stockpile with no barrels rots four times faster than in the wagon, so the wagon keeps its food until a barrel comes: order barrels at the carpenter's [o]." A stockpile's name in the log uses the same word ("Stockpile #1 (Nothing)"). The preset header opens a dropdown rather than cycling with the fifteen presets. Arrows highlight and Enter chooses; letters jump to the next matching preset without accelerator captions, every letter while the list is open (a panel letter such as `d` jumps to Drink and opens no panel); the help line says "letters jump". A click chooses the same option. Esc closes without applying.

The links line names source stockpiles (for example `Links: Stockpile #2, Stockpile #4`) with `[i] link` and `[x] unlink` on the following line when needed to fit the sidebar. Link enters map picking: the status says "Link Stockpile #1: click the stockpile it takes from · [Esc] cancel". Click another stockpile or press Enter at its map cursor tile to submit `LinkStockpile` with `on: true`; any other tile, the same stockpile or a non-stockpile zone explains that only another stockpile can be a source, and leaves picking active. Esc or right click cancels. Unlink opens the linked-source list; arrows or a click select and centre on a source. Enter or its unlink button submits `LinkStockpile` with `on: false` for that source only; Esc or Cancel returns without changing links. Panel letters still switch panels in both modes. An empty source list explains that there are no links.

The settings of a zone other than a stockpile (a farm plot, a pasture, a hospital, a tomb, a sanctum, a room) take the rows between the zone's rule and its action row and scroll as a whole when they do not fit (a hospital with many patients, a sanctum with many apprentices, or the panel cut above the corner boxes in graphics mode, 24 § Fortress screen layout): their last column is a scrollbar as a list's is, `PageUp` `PageDown` scroll them a page less one line, and the wheel over them three lines a notch. The action row stays at the panel's foot.

In the stockpile inspector, `[Del] remove zone` uses Delete and its clickable footer action with the usual default-No confirmation; `[x]` is reserved for unlink. Other zone inspectors keep `[x] remove zone`. Help lists all these controls.

In the category tree, arrows select and expand/collapse (Left on a collapsed child selects its parent), and Space toggles the tri-state checkbox. In numeric settings, arrows or Tab/Shift+Tab choose a field; Left/Right or +/- adjust it, just like the mouse buttons. The fields submit `SetStockpileContainers`, `SetStockpilePriority` and `SetStockpileFilter`, preserving unrelated settings. The container counts are the most the stockpile may have (13 § Stockpiles, One empty container); the dim line under them says so while one is above 0 or has the focus. Counts stay non-negative, priority stays 1–9, and quality stays 0–5 with minimum no greater than maximum; a refused adjustment explains why in the status row.

In graphics mode (24 § Graphical interface › Graphical layouts) the category tree is drawn as toggle tiles, two to a line in the tree's order, each line two rows tall: the category's picture two cells square, its name on the first row with its box as a switch at the tile's right end (a partial `[▪]` one with its knob mid-way), a blank cell between the name's last cell and the switch, and the tree's arrow on the second row under the name's last cell (in that blank cell when the panel's foot cuts the tile to one row); a tile's tooltip reads its row as the tree draws it ("▸ Food [▪]"). The tree's keys move through the tiles in that order and scroll them a line at a time; a click on a tile's name selects it and opens or closes it, a click on its box toggles it. The tiles take the lines they need, keeping at least four rows under them, when the panel has six rows (three lines) for the tiles, for `Holds:` and what lies on the stockpile's tiles now, its containers' contents too: each item type and material as its picture two cells square with its units beside its top, the most first, its name and count in its tooltip ("oak logs ×4"; a thing with a name of its own is one of its own, "the skull of Hrolf Notchbrow ×1"); `Holds nothing` when it is empty, and `+n` in the last place for the stacks that do not fit, named in its tooltip.

The materials checklist replaces the settings until Esc: arrows select, Space or Enter toggles, and a click does the same. Any toggles between all material classes and none. Each class is named by its string `ui.stockpile.class.<class>` (wardstone's `ward` is "Wardstone"), in the checklist and on the Materials line; every class of the materials table has one (`strings:check`). After the classes comes Flux stone, a material tag (13 § Stockpiles, T-665): it toggles the filter's `flux` tag and leaves the classes as they are. In graphics mode each row's box is a switch. A panel letter the inspector does not bind keeps its panel action in every state. Help lists every action, and hovering a truncated value shows its full text.

A room inspector shows current tier and score parts, its enclosure count, named missing requirements, and, once the requirements are met, the way to the next tier:

```
│ [y] zones menu                    │
│ ─── Bedroom #2 · 9 tiles ──────── │
│ Room: Modest (score 24)           │
│ tiles 9 walls 2 furn. 4 size 9    │
│ Not enclosed: 3 open border tiles │
│ Needs a bed                       │
│ Owner: nobody                     │
│ [o] owner                       │
│ [x] remove zone  [e] resize      │
```

A room line too long for the panel wraps under itself, indented two cells, each count kept with its word ("Not enclosed: 48 open" / "border tiles"). Open border tiles on the viewed level are highlighted using the room's existing same-z eight-neighbour enclosure rule; the inspector only reads and never recomputes stored room state. Open tiles that lead out only over a corner have a line of their own under it, "Open at a corner: build a wall there", or "Open at 2 corners: build a wall at each" (14 § Rooms). Under these `[g] go to the open border`, or a click on it, takes the view to the first of them, and to the next each time after. Missing requirements say Needs a bed / a table with a chair / the hearth inside / a chest / a coffin / a rune circle, as appropriate. An enclosed room's parts line ends "· ×1.5 enclosed" (`ENCLOSED_PERCENT`), so the parts times it give the score. When the requirements are met and the room is below royal, three lines follow them. The first names the next tier, its score and the gap: "Grand at 400: 104 to go"; while the room is not enclosed it is in the alert colour and reads "Grand at 400: 216 to go · enclose it for ×1.5". The second, "Raises it: …", names the best step and the third, "Or: …", the next (14 § UI has their order): "make the zone larger [e]: 28 more tiles would count (about +87)", "engrave 24 tiles (about +10)", "smooth 12 tiles (+24)", "dig it wider: 4 more tiles would count (about +12)", "statues and fine furniture (poor work adds nothing)". Their gains count the multiplier when the room is enclosed. The counts and a smoothing's gain are exact; "about" stands where the hall's engravers or the shape of the zone decide. A room missing a requirement shows its needs and not these lines: until it counts as its type, the needs come first. A bedroom's owner button or `o` opens the same Nobody/dwarf picker as the building panel; arrows and Enter or a click submit `AssignRoom`, Esc cancels. A missing built bed or pending room registration is explained in the status row.

A sanctum's inspector is 25's sanctum panel: the room lines, then "Leave [-] 20 [+] glowcap for the laboratory" (`-` `+` do the same, 5 at a time), the glowcap, the mishap chance of a new apprentice, each apprentice with its level and rune and, under it, the sessions left today and its own mishap chance, the last mishap, and the apprentice button. Each line too long for the panel wraps under itself, indented two cells. The glowcap line says what the sanctum lacks: with no glowcap available it replaces "Requirements met", in the alert colour: "No glowcap: apprentices wait. Glowcap grows in the dark under a glowstone lamp, from seeds the Mountainhome sells in spring or a glowcap patch in the caverns."; with glowcap but no glowcap crop on any plot it says how long the stock lasts, "14 glowcap: enough for 14 sessions."; with a stock no more than what it leaves, in the alert colour, "Glowcap in stock: 14. Apprentices wait for more."; with a crop growing, "Glowcap in stock: 14":

```
│ [y] zones menu                    │
│ ─── Sanctum #1 · 12 tiles ─────── │
│ Room: Bare (score 15)              │
│ tiles 12 walls 0 furn. 0 size 12   │
│ Enclosed                          │
│ Requirements met                  │
│ Glowcap in stock: 14              │
│ Mishaps, new apprentice: one      │
│   session in 17                   │
│ Urist: Runecraft 3, rune 2/15      │
│   1 sessions left today; mishaps  │
│   one session in 19               │
│ Last mishap: singed (Urist), today │
│ [o] apprentices                 │
│ [x] remove zone  [e] resize      │
```

`[o]` or a click on the button opens the apprentice picker: a title with the count ("Apprentices of Sanctum #1 (1/4):") and every adult dwarf with Wits and profession ("○ Kolbein Frosthelm · Wits 61 · Mason": the number first, so that a narrow column cuts the trade and not it), the highest Wits first, `●` for an apprentice and `○` for the rest. `Enter` or a click adds or removes the dwarf through `SetSanctumApprentices`, and the picker stays open; a fifth is refused in the status row. `Esc` closes it.

`[e] resize` waits for a drag over the zone's whole new shape: what the drag leaves out is given up. Until then the status row says so: "Hearth hall #1 · drag its whole new shape: what you leave out is given up · [Esc] cancel". The zone's settings stay in the panel meanwhile and their letters work as a click on them does.

## Units (u)

The Dwarves tab, the list of the fortress's dwarves with their marks, titles, squads and sleep hours, is drawn in [`fortress-screen.md`](fortress-screen.md) § Sidebar open. The All tab (T-678) lists every creature the map draws:

```
│ Units · all (134)              [x] │
│ [1] Dwarves (80)  [2] All (134)    │
│ /filter:                           │
│ 80 dwarves · 23 tame · 5 wild      │
│ 4 visitors · 22 hostile            │
│ Name            Doing              │
│ ▶☺ K. Ironvein  Digging            │
│  c cow          Tame               │
│  d dog Bramble  Pet · hurt         │
│  d deer         Wild, grazing      │
│  ☺ human        Merchant           │
│  g goblin       Hostile, attacking │
│ ────────────────────────────────── │
│ [Enter] inspect  [c] center        │
│ [g] show: all  [w] hurt            │
```

- **Who is listed.** Every creature the map would draw on its level: the fortress's dwarves, tame and wild animals, whoever sits in a cage of the fortress (`caged`: a prisoner, a beast; not what a caravan brings), visitors (a caravan's merchants, guards and pack animals, the `trader:*` factions) and hostiles (`Hostile`: raiders, cavern monsters, turned shades); anything else (a summons) last, as "other". A stealthed hostile no dwarf has spotted is not listed, as the map and the click ladder hide it (24 § Inspection), nor a creature on an undiscovered tile; the dead are not creatures.
- **Order.** By kind in that order (dwarves, tame, wild, visitors, hostile, caged, other), then by name, then by id. `[w]` (or a click on `[w] hurt`) puts the wounded first, as on the Dwarves tab, and the caption reads `[w] hurt ■`; the one setting serves both tabs.
- **Kinds.** The line under the filter counts each kind on the map, over at most two rows, hostiles in the danger colour; a click on a kind shows only that kind (inverted while shown), a second click all again. `[g]` steps through the kinds on the map, then all; its caption names what is shown. The title row reads "Units · all (134)" or "Units · hostile (22)", and with a name filter "Units · all · 3 of 134 · filter: xxx".
- **Rows.** `▶` marks the cursor, then the species glyph and the name: a creature's own name, its species' name for one without ("cow"), or both for a named animal ("dog Bramble"), the name column as wide as the longest name needs as far as the fact keeps 18 cells, a longer name shortened as the Dwarves tab shortens names ("K. Ironvein"), its tooltip the whole name. One in a cage reads "In a cage", and its `Enter` and `[c]` go to the cage. The `Doing` column is one fact: a dwarf's activity as the Dwarves tab gives it (an idle dwarf dim, one that is unconscious or shut in in the alert colour); "Tame", or "Pet" for a pet; "Wild" with what it is doing ("Wild, grazing", "Wild, attacking"); "Merchant", or "Caravan" for a caravan's guards and animals (in the value colour); "Hostile" with what it is doing ("Hostile, approaching", "Hostile, attacking"; a raider with no target of its own, its party's state as the Threats panel words it: "Hostile, waiting", "Hostile, leaving"; a siege breaker at its work, the work as its Look activity line gives it: "Hostile, picking a lock", "Hostile, ramming a door", "Hostile, digging a tunnel", "Hostile, gnawing a tunnel" (a rockgnaw), "Hostile, driving the rockgnaw" (its driver), "Hostile, breaking a door"; a rockgnaw that slipped its chain, "Hostile, loose"; in the danger colour); "Summoned". Any other creature that is unconscious says so in place of what it was doing, or after its fact: "Wild, unconscious", "Hostile, unconscious", "Pet, unconscious". A wounded creature's fact ends "· hurt". The facts are worked out for the rows on screen only, so the tab stays quick at a hundred creatures and more.
- **Keys.** `Enter`, a double click, or a click on the cursor's row opens the creature's view in Look and centres on it once (24 § Inspection); `[c]` centres the map on it; `/` filters by name; `↑` `↓` move. The dwarf actions (`Space` marks, `*`, `[i]`, `[t]`, `[n]`, `[m]`, `[` `]`, `[l]`) are the Dwarves tab's: on the All tab the status row says "That key is for the Dwarves tab [1].", and `Space` pauses. The tab, the kind and `[w]` are kept while the fortress is open and are not saved; the filter ends with the panel.

While somebody of the hall is out on our raid or held somewhere (27), the Dwarves tab lists under the dwarves `Not at home (3)`: one row for the raid with how many went and the day they are due, and one for each of the held, with "held at Flintholt" in the alert colour. A click opens nothing: they are not on the map.

While any of the dead linger (10 § The lingering), the Dwarves tab lists them under the dwarves, above its actions: the heading `The lingering (2 of 4)` in the key colour, then a row for each, its glyph in `lingerer_pale`, its name, and at the right in the dim text colour how long it has been here (`9 nights`). A click opens its view, by day too. The list of dwarves gives up the rows. They are not in the count of dwarves, the filter or the cursor's walk. On the All tab a lingerer in sight is one of the `other`, `Lingering`.

### Inspirations

While a dwarf has an idea (10 § Inspiration), the Dwarves tab has a section under the dwarves, after the lingering's, above its actions; with none there is nothing. The list of dwarves gives up the rows. An idea takes three rows, or more where its words wrap:

```
│ Inspirations: 3             [v] go │
│ Stormfell, a bronze great axe      │
│   Brynja Coldhammer   your answer? │
│   needs 1 spider venom     28 days │
│ Oathward, a pair of iron gauntlets │
│   Dagna Ashbrow            at work │
│   has all it takes        43% done │
│ Hearthlight, a jade amulet         │
│   Ketil Ironvein              held │
│   needs 2 jade, a jeweler's        │
│     workshop              160 days │
│ Resting: Urist Flintfoot, 40 days  │
```

- **Rows.** The name and the thing in `artifact_gold`; the dwarf, with `your answer?` in `inspired_violet`, `held` or `at work` at the right; what the hall is short of, by how many of each, and the bench when none stands ready, in the bad colour, or `has all it takes` in the good one, with the days left at the right, or how far the work is. Those that wait for an answer come first, then those at work, then those held, and of each the least time left first. Under them, dim: with `INSPIRE_UNANSWERED_MAX` waiting, that no new one comes; and who rests, and how long.
- **Room.** The section takes `IDEAS_PANEL_PERCENT` of the panel at most, never less than `IDEAS_MIN_ROWS` when it needs them; the ideas that do not fit are counted (`2 more`), and the cursor's idea always shows whole.
- **Keys.** `[v]`, or a click on the head, puts the cursor in the section, from the All tab too, and back in the table; the head then says `[Enter] read`. `↑` `↓` choose an idea, `Enter` or a click opens its page, `[c]` centres on its dwarf, `Esc` goes back to the dwarves. With no idea `[v]` says on the status row what makes a dwarf inspired.
- **The mark.** A dwarf with an idea, in whichever state, has `*` in `inspired_violet` after its name, after the `♦` of a title holder; the row's tooltip says `inspired`.

An idea's page takes the panel's place, and the map stays in view and the game runs. It is read afresh as it stands:

```
Brynja Coldhammer is inspired
Expert weaponsmith

Stormfell, a bronze great axe
Exceptional or better
Worth 2,592 ☼ or more
Strength                             4
Bloodletter                          3
  Wounds it makes bleed at twice the
  rate.
Bat-killer                           1
  +75% damage to bats.
──────────────────────────────────────
It takes                     1 missing
√ 6 bronze bars                 have 9
x 1 spider venom       have 0, 1 short
  From killing a giant cave spider
√ 2 oak logs *                 have 31
√ 2 fuel                       have 14
√ a forge                        ready
* asked for by Brynja Coldhammer, who
  likes it
──────────────────────────────────────
Answer within 28 days.
[y] Yes      held for 252 days
[n] Not now  asks once more
[x] No       it is gone
[Esc] Back
```

- A line the hall is short of is in the bad colour whole, with what it has and how many are missing; the bench is a line of the list, and counted as one when none stands ready; fuel is one too, where the work burns it. A quirk's name and sentence follow the traits, its name in the bad colour.
- Under a missing line of goods or fuel, dim, how to come by it, in the words of an order's step back (§ Add order), the recipe being one that makes it in the material the line names: `Smelt galena at a smelter (needs galena ore from mining)`, `Made at a craftsdwarf's workshop (needs skull from butchering a larger animal)`, `From killing a giant cave spider`. A line of goods that names its material names the peoples that bring it too, whatever the map holds: `Made at a smelter, or from the Mountainhome: ask for it in [c]`; a wood says so only where none of its trees may stand (§ Add order). Units that lie at the depot or are reserved are said instead (`1 totem at the depot`). At work there is none.
- `[n]` is not offered a second time. A no, or giving up a held idea, asks first (`c_inspiration_no`), once.
- After a yes the page stays, headed `Brynja Coldhammer holds an idea`: `Held for 160 more days.`, what the work waits for, and `[x] Give it up`. At work it says how far it is (`The goods are on their way to the forge.` until it has begun); while its job is blocked it says what stops it instead, in the bad colour and in the words of the Jobs panel (`Waiting: 2 yew logs, out of reach — …`), and Look says the same of the dwarf's idea. After any other answer the list comes back, and the status row says what comes of each answer.
- The page also opens from a log line about the idea: a click on its card or its row of the strip, or `Enter` on it in the log panel, while the dwarf has the idea; and from the idea's name in the dwarf's view in Look, where `Backspace` goes back. An idea that is gone closes its page.

### The midwinter feast

From its offer to its evening (10 § The midwinter feast) the Dwarves tab has a line under the Thane's, in the value colour until it is answered and dim after, and a click on it, `[f]`, or the offer's line in the log opens its page. The line says what is asked or what was answered, and what the hall is short of: `A midwinter feast in 10 days? Your answer: [f]. Short of 12 table seats.`, `The midwinter feast is in 6 days [f]. All it takes is here.`, `No midwinter feast this year [f].`

The page takes the panel's place as an idea's does (§ Inspirations), and is read afresh as things stand:

```
The midwinter feast
At sunset, in 10 days.
Shall the hall keep one? With no
answer there is none.
──────────────────────────────────────
It takes, for 17:            1 missing
√ 80 drinks                   have 142
√ 17 good meals               have 133
x 17 table seats   have 5, 12 short
  A chair beside a table, in Build [b]
It uses them up, and would leave 116
good meals and 62 drinks, about 11 days
for 17 dwarves. …
Once it is called the hall keeps its good
meals for it, and eats what else there is
first.
──────────────────────────────────────
As things stand: a good evening, and
not enough of everything.
One to remember keeps spirits up till
spring, and brings more newcomers then.
All who can come leave their work, and
are slow the morning after.
[y] Call it
[x] Let it go  costs nothing
[Esc] Back
```

- Under a part the hall is short of, dim, how to come by it, in the words of an order's step back (§ Add order).
- Good meals that will have rotted by the evening are not counted; under the count, dim: "And 3 more, which will not keep till then." A Thane's page says it too.
- What the feast would leave of the drinks and of the good meals is said, for the winter goes on after it, and how long the drink would last the hall, counted as the low-drink line counts it (24 § Announcements and the log): "62 drinks, about 11 days for 17 dwarves"; under half a day "3 drinks, not a day for 17 dwarves".
- How it would go is in the good colour for one to remember, in the bad one for a poor one.
- The winter after a great one the page has a part more, between what it takes and how things stand, of which either will do; what the other lacks is then dim:

```
Last winter had one to remember. To
outdo it, one of these besides:
                             1 missing
x 22 meals of fine quality or better
                    have 14, 8 short
  A practiced cook makes them.
x 20 drinks other than last winter's
  ale               have 0, 20 short
  Brew another crop, or ask a caravan
  for it.
```

  With neither, how it would go reads "As things stand: as good as last winter's, and no better." and "With nothing new on the table it is only a good evening, and brings nobody."; the Dwarves tab's line then ends "Last winter had one to remember: this one wants something new."
- After `[y]` the page stays, goes on counting, and offers `[x] Call it off`. After `[x]` the list comes back; the line still opens the page, and `[y]` still calls it.

### The harvest evening

From its offer to its evening (10 § The harvest evening) it has the same line, `[f]` and page: `A harvest evening in 32 days? Your answer: [f]. Still wanted: turnips, bramble berries and a drink of a new kind.` The two are never offered at once. Its keys are the feast's (`midwinter`). Under a crop of the fields that is wanting, the last day to sow it, or that it is too late, and what stands in the plots; from the day before on, the place of the fire or what keeps the hall by its hearth. Under a drink of a new kind, the crops in the store that make one the cellar had not, each with its drink; with none, those there is seed for ("There is seed for rye (black ale)."); with neither, that there is none.

From the day before a feast that is called, this one or midwinter's, while the alert is not Calm, in the bad color under its day: `Nobody sits down to it under an alert: it waits for Calm, [m] [1], until Autumn 21.` The day is the last it is put off to.

```
The harvest evening
At sunset, in 11 days.
It is called. The hall is looking at its
turnips in a new way.
──────────────────────────────────────
It asks for:                 3 missing
Only what we bring in or make from now
on counts: nothing in store, and nothing
bought.
x 9 turnips                    0 of 9
  From the fields: sow it by Summer 27.
x 9 bramble berries            4 of 9
  Off the bushes: Designate [d],
  Gather plants.
x 36 drinks of a new kind     0 of 36
  From the still, of a crop that makes
  another: bought drink does not count.
  The cellar had ale.
  The store has cavewheat (cavewheat beer)
  and sunfruit (strawberry wine).
√ fresh meat                   3 of 3
──────────────────────────────────────
It eats all of it, drinks 36 of the 154
in the cellar and burns 4 logs.
The like is wanted again at midwinter.
──────────────────────────────────────
As things stand: a good fire, and no seed
put by.
With nothing wanting, the best is put by
for seed: …
[x] Call it off  costs nothing
[Esc] Back
```

## Jobs (j)

```
│ Jobs                           [x]  │
│ 42 open · 18 claimed · 53 blocked   │
│ Dwarves: 18 at work, 9 on duty,     │
│ 4 idle, 11 resting                  │
│ /filter: ____                      │
│ [l] labor: all                      │
│ [s] state: all                      │
│ Stuck: 19 no path, 3 missing        │
│ items · 31 set aside                │
│ Pri Job              Who / reason   │
│  3  Suture           needs thread   │
│  5  Build bed ×2     waiting: 1 bed │
│  5  Dig ×19          no path        │
│  1  Dig (52,31,z30)  Ketil Ironvein │
│  3  Build bed        Orm Ashbrow    │
│  5  Haul turnip      —              │
│  5  Plant ×16        —              │
│  6  Build kiln       open 41 days   │
│  ▸  Set aside ×31    no path        │
│ Nobody takes it yet: 12 more urgent │
│ jobs come first for the 3 dwarves   │
│ with the masonry labor. Give it a   │
│ lower number (more urgent) to have  │
│ it sooner.                          │
│ ─────────────────────────────────── │
│ [Enter] center  [x] cancel          │
│ [p] sooner  [S-p] later (1 first)   │
│ [o] standing orders                 │
│ ── Labor priorities (1–9) ───────── │
│ Mining 2 · Hauling 7                  │
```

**Order.** The list has three parts, so that its top answers what is stuck that a player would care about (`src/ui/job-trouble.ts`):

1. **Stuck**, in the alert colour: every blocked job but those below, and an open job that waits for a pick or an axe that soldiers hold (*Nobody has a free pick*). First a patient's care (17), then what a building, an order or anything else waits for (a build, a craft, a burial, a tree to be felled on the site of a planned building), then the designations, hunts, plantings and hauls that nothing waits for; within each, the day it was last blocked, newest first, then priority.
2. **The work**, by priority and then in the order made: the claimed and the open jobs, a job whose every input is to be had and only waits to be brought, and a dig that the digs before it lead to. Such a dig reads `in its turn` ("It waits its turn: the digs before it open the way."). A hunt that waits for a hunter who is up to its beast is here too, and is no trouble (09 § Hunting, *What fights back*): `no fit hunter` ("Waits for a hunter who can stand up to a boar: crossbow or bow level 4. The best has 0. Deer and hares teach it. Animals [n], Wild can send any hunter."), or, with a hunter who is, `it is not alone` ("Waits until the boar is alone: 2 more of its kind are close by.").
3. **Set aside**, dim: a job with no path that nothing waits for, once it has had none for `JOB_ASIDE_DAYS`, and a hunt with no path at once, since the animal moves by itself. They are one row at the end, `▸ Set aside ×31  no path`. While it is selected the line under the list says what it holds, the most first: "No dwarf can reach these 31 jobs, and nothing waits for them: chop ×9, hunt ×9, plant ×7, dig ×6. [Enter] list them." `Enter`, or a click on the name, lists them under the row (`▾`), a row for each kind as in the other parts, and folds them again. `[x]`, `[p]` and `[S-p]` on the row itself send nothing, and the status row says to choose a kind first; on a kind's row they act on that kind. While a text filter is set there is no such row: the jobs it matches are listed at the end. The panel opens at its top with them folded.

Since when a job has had no path is the hourly clock of `hint_no_path` (24 § Hints), which leaves out the digs that wait their turn; the clock runs with the hints turned off too. A job blocked for another reason counts from when it was made.

The line under the counts says what the dwarves are at ("Dwarves: 19 at work, 9 on duty, 28 in shelter, 8 idle, 23 resting, 1 hurt"), leaving out what none is; idle is as Units counts it, and resting is any need, meal, talk or sleep. Under it, while many are idle and much waits for room (11 § Hauling), in the alert colour: "3973 things wait for room (most: seed, textile, ammo). Every stockpile that takes them is full: lay another [z].", or, where bins would help and none is wanted, "Every stockpile that takes them is full, and none has bins: give one some (Most bins), or lay another [z]."; the Units panel says the same with the count of the idle, under the filter and the lines of the whim and the feast. The summary over the list counts the stuck jobs by reason and the ones set aside ("Stuck: 19 no path, 3 missing items · 31 set aside"), in the alert colour, or says dimly "Nothing is stuck · 31 set aside". After them it counts the things that want hauling and lie where no dwarf can walk (13 `beyondReachCount`), which make no job ("Stuck: 3 missing items · 122 things lie where nobody can go: [g] shows the nearest", T-1790); `[g]`, or a click on the line, centres the view on the one of them nearest the hearth hall. Under it, while something waits for the player, a rule "Waits for you: 2" and the alerts that stand (24 § Announcements and the log), each wrapped under itself in the alert colour and a button that goes to its place, at most `WANTS_SHOWN` rows ("and 3 more"), then a rule "Jobs" over the list.

The cursor stays on its job, or its batch, as rows come and go above it and when `[p]` moves it, so `[x]` meets the row that was looked at. The list is worked out once for a world's stamp (a tick, or a command applied) and kept for the frames between.

A job blocked for its inputs names the input that is short: the first whose available units (13 `countAvailable`) are fewer than it still needs beyond the units reserved for it and delivered (`waiting: 1 stone`), never an input that is to be had while another is not. When every input is to be had, it names the first that the job's retry does not find from its retry origin (11's `jobs.unfoundInput`, the search that keeps the job blocked, so the line never disagrees with the job): it lies out of reach (`waiting: 1 barrel, out of reach`), and the selected job's line says what to do (`— none in stock can be reached: open a door, unforbid a way, or move one within reach`). When the retry finds every one, it names the first not yet delivered, which waits to be brought (`waiting: 1 barrel to be brought`). The selected job's line adds where the short item comes from, as the build tool's out-of-stock line does (`fortress-screen.md` § Build tool): the workshops that make it, leaving out one whose own building takes it unless it is built or the stock can build it (`— order at a carpenter's workshop`), and for a piece of a material asked for by name only those that work it (`waiting: 1 iron door — order at a forge`), or, for stone or blocks that no workshop at hand can make, where the rock is (`— dig down to rock: the soil here is 4 levels deep`). The building panel, a workshop's job and a work order waiting for an input (Orders, `Waiting for stone (0 available) — dig down to rock: …`) say the same; one waiting for an input of one material with enough units of several says so and names them (`Waiting for 2 thread of one material (1 flax, 1 wool, 1 nettle) — order at a loom`).

*Kept cloth.* A build that waits for the cloth kept for wounds (a pallet) has the same row as such an order (§ Orders, *Kept cloth*) under its reason; `[w]` lets the build, or every build of the selected batch, take it.

*Another kind of bed.* A bed that waits to be made while beds of another kind lie in stock (14 § Zones, Another kind of bed) has a row `[w] use the stone beds instead`; `[w]` or a click changes every bed that waits so, not only the selected row's, and the status line says how many: "8 planned beds will be stone beds." The planned bed's own panel and the page of the zone it stands in have the same row.

Below the job list, "Orders waiting (n) [Tab]" lists the work orders of the whole fortress that no job serves (whichever workshop's own list Orders last showed), three at a time, each with the reason the Orders panel shows and wrapped under itself as the Orders panel wraps it ("x1 Mail shirt · no forge", "x3 Door · waiting for log (0)", "x1 Make steel · charcoal out of reach"); the Jobs text filter applies to those rows, and a click on a row opens Orders with that order selected. By keyboard, `Tab` moves the cursor (`►`) between the job list and these rows when there are any (with none it is the sidebar key); `↑` `↓` move over them, scrolling the rest into view, the cursor staying with its order while others start or are done, and `Enter` opens Orders with the order selected, as the click does.

Jobs names a job made by a recipe by the recipe, as Orders names it (Bed, Brew drink, Stone crafts), its whole text naming the workshop too (Bed at carpenter's workshop, `ui.jobs.recipe_at`), a building target by its type (Build bed, Build carpenter's workshop), a trade by its depot's number (Trade, depot #1), an item target by its item name (Haul log), and a creature target by its own name or else its species (Hunt wild horse, Carry patient Liv Hammerfall). A job type with no name of its own in the strings reads as its id in words with a capital (Plant, Carry patient). Only bare-tile jobs show coordinates. The table keeps its columns (priority 4 cells, job 16, who or reason the rest, a cell less beside the scrollbar) and cuts names only: a job too long for its column is named by its kind alone (`Haul to depot`, `Plant`), a recipe's job by its recipe (cut with `»` when that is too long as well, never the bare kind), a reason too long for its column by the missing item (`needs thread`, `needs 3 logs`) or, when that is too long as well, by its first word (`waiting`), each with the whole text as the cell's tooltip (the selected job's reason is written in full on the line under the list); a dwarf's name too long for its cell ends with `»`. Click the job name or press Enter to centre its target. A batch is one row: two or more jobs of one type and priority, all open or all blocked for the same reason (the same words in the reason column), on bare tiles or on targets the list names alike (one building type, one item type, one recipe at one workshop type, one species of creature), show as the job's name and their count (`Dig ×19`, `Plant ×16`, `Build bed ×9`, `Haul straw ×18`, `Hunt deer ×15`) with the reason. The row stands where the first of them stands in its part of the list, and a later job of the same priority joins it wherever in that part it stands (old digs set aside and new ones that are stuck are two rows), so straw hauls made between seed hauls are one row and the seed hauls another. A claimed job never batches (its worker is its fact), nor a job on a creature the list names by its own name, a dwarf or a named animal (Carry patient Liv Hammerfall): its creature is its fact. A batch's name too long for the job column gives way before its count: the job's kind and the count (`Haul ×18`), else the kind cut with `»` (`Haul to de» ×12`), the whole in the cell's tooltip. While it is selected, the line under the list gives the box their tiles span (a building's origin, an item's tile) and the level or levels (`19 jobs over (59,51)–(63,53), z27. [Enter] list them.`, or `9 jobs. [Enter] list them.` when none is on the map) before the reason's long text. `Enter` on it opens it to its rows, each in its own place in the list and selectable on its own, and centres the first; the opened rows stay open while their jobs last (presentation state, not saved). `[p]` makes the selected job sooner, one step toward 1, the most urgent, and `[S-p]` later, one step toward 9; neither wraps, and at either end the status row says so ("Already priority 1, the most urgent."). The priority column keeps its 4 cells, so the `[p]` line says which end is first. `[p]`, `[S-p]` and `[x]` on the batch's row act on every job of it; `[x]` on a batch of hunts of one species also stops that species' hunting, as `[h]` in Animals › Wild does, so the hunts are not made again. `[x]` on a build job, or a batch of them, cancels the plan as the building's own panel does, with no question asked (`CancelBuilding`, 11 § Cancellation): the job alone would be made again at once. `[x]` on a take-apart job leaves the building standing, no longer marked. With no rows, the first table body rows say "No jobs. Designate [d], build [b] or order [o].", wrapped.

An open job (or open batch, by its oldest job) that has been open more than a day shows its age in the Who column (`open 41 days`; from a hundred days on in years, `open 2 years`, which fit beside a scrollbar), and while it is selected the line under the list says why nobody has taken it, from the dwarves 11's assignment would offer it to: those with its labor, or the one dwarf it is for. In this order: no dwarf has the labor ("Nobody takes it: no dwarf has the masonry labor. Turn it on in Labors [l]."); it is for a patient a party stands by (17 § Patients and hospitals: "Nobody takes it: 8 foes stand near the patient."); it is a lever to be pulled while they shelter under the Hearth alert, said from the first moment and not after a day (11 § Assignment, *A lever under the alert*: "Nobody goes out to it under the Hearth alert: every way there leads past a foe. It is pulled when the way is clear.", or "The first in the shelter who is free goes out and pulls it."); every one of them is on duty with a squad, hurt, or in shelter under the Hearth alert, naming which and what to do (under that alert whoever eats, sleeps or talks inside counts as in shelter too, but for a job of care that the sheltering tend to, 17 § Patients and hospitals, *Wounds under the alert*; and when some shelter and the rest are on duty or hurt it says "Nobody takes it: the 6 dwarves with the mining labor are in shelter under the Hearth alert, on duty or hurt. It waits until the alert is lowered [m]."; for soldiers, what frees one as things stand: "Set the squad to Off [m]" at Calm; under a raised alert, which keeps every squad on duty, "Lower the alert to Calm [m] [1]", with "and set the squad to Off" when no squad of theirs is; "Wait till the squad has made its kill" for an Off squad out on a kill order); every one of them has lost both arms or both legs ("Nobody takes it: it is for Dis Copperpot, who has lost both arms or both legs and works no more. Choose another worker for it [w]."); it is a hunt, and every one of them has another weapon in hand, a squad's (11's `jobs.armedOtherwise`: "Nobody takes it: all 4 dwarves with the hunting labor have weapons in hand that are no bows or crossbows. Give hunting to a dwarf in no squad [l]."); the way to it was cut after it was made, so that none of them can walk to a tile it is done from (a hunt excepted: its quarry walks), in the words of one that no free one can walk to, below; threats interrupted the job `JOB_THREAT_FLIGHTS` times or more within the day and the hostile it remembers lives (11 § Job steps: "Interrupted: dwarves flee a cave crawler at (18,29,z21).", the hostile by its species and the tile it stood on when it last interrupted the job); the job needs a tool that none of the others holds, none is free in stock, and one of them who is on duty, in a squad that is not Off, hurt or in shelter, or a dwarf out on a raid, holds it ("Unn Amberdelve, on our raid"; "Nobody takes it yet: the only axe is with Urist, in the hospital. Make another, or wait for it to come back.", or with several holders "all 3 axes are with dwarves who cannot use them now (Urist, in the hospital, and others)"; 11 puts such a tool down for the fortress after `JOB_HOLD_TICKS`, § Assignment); the job needs a tool, every one of them without it leaves the job to the dwarves who hold one (11's `jobs.leavesForTool`: no free one within its reach), and no holder is free to take it, whatever the holders are doing ("Nobody takes it yet: the only axe is with Dis Hearthborn, chopping. The other 6 woodcutting dwarves have none: make or buy another axe.", or with several holders "all 2 axes are in use (Dis Hearthborn, sleeping, and others)"; the holder's doing is its Units activity with a small first letter, a job that needs the same tool as its verb, `chopping`, `digging` or `hunting`, another job as `at work: haul log`, and a holder on duty, hurt or in shelter as above); more urgent jobs are open to them, since priority is strict and a job does not age ("Nobody takes it yet: 12 more urgent jobs come first for the 3 dwarves with the masonry labor. Give it a lower number (more urgent) to have it sooner.", counting the open jobs of a lower effective priority whose labor one of them has); jobs of its own effective priority lie nearer them, since 11 takes a priority's jobs nearest first ("Nobody takes it yet: 40 jobs of the same priority lie nearer the 3 dwarves with the woodcutting labor, and the nearest are taken first. Give it a lower number (more urgent) to have it sooner.", counting the open jobs of the same effective priority, open to one of them by labor or for one of them, whose tile is nearer that dwarf than the waiting job's by 11's distance estimate); every one of them is at another job ("… is busy with another job. It comes next."; for a haul that ages, those that have waited longer count too: "Nobody takes it yet: 40 hauls of the same priority come first for the 5 dwarves with the hauling labor, as they are nearer or have waited longer. A haul that has waited 3 days goes before nearer ones. Give it a lower number (more urgent) to have it sooner."); no free one can walk to it or beside it (with what holds it, below, where the map can tell: "Nobody takes it: no free dwarf with the woodcutting labor can reach it. No path: the door at (30,35,z32) is locked. Unlock it to open the way."); the free ones are eating, drinking or asleep; every free one keeps clear of a hostile it fled, near the job (11's `jobs.keptByThreat`: "Nobody takes it yet: 3 free dwarves with the mining labor keep clear of a cave crawler at (18,29,z21).", the first one's hostile and its last seen tile); and otherwise that a free dwarf has not taken it, which a skill, a tool another dwarf holds or a nearby danger explains. The same words are given wherever a panel says why a job waits. A job that waits for the water to fall (11 `jobs.underWater`) says so before anything else, open or blocked: "under water (3/7) at (31,45,z26)" in the column ("under water" where that is too long), and in full what lies there ("1 mechanism: under water (3/7) at (31,45,z26). Nobody stops there to pick it up. Drain the place, or make another.") or that every place to stand for it does ("Every place to stand for it is under water (3/7), as at (31,45,z26). Nobody works in water deeper than 2."). One blocked `turned_back` (11 § Job steps) reads "left alone for now", and in full "Left alone for now: 3 went, and the water at (31,45,z26) turned them back. Somebody tries again in 6 hours.", for a living hostile "Interrupted: dwarves flee a cave crawler at (18,29,z21). Somebody tries again in 6 hours." A job blocked with no path (its reason column `no path`) says what is known: "No path: no walk leads there from the hall. Water, undug rock or something shut lies between." That is the general help, for when the map cannot tell what holds it (*What holds it*, below). Where the ground round the job is joined to the hall's and a walk still failed: "No path: the ground is joined to the hall, but whoever set out found no way. They will try again." (`ui.jobs.reason_long.unreachable_walk`). When the job lies past a built bridge that lands on a grown tree (a floor somebody built over open space or over water, beside a tree on its level with the span or a way onto it straight across; the hall, which is where most of the dwarves can walk to, comes onto the bridge and not to the job's place, and the job's place walks to the tree's other side), the help names the bridge instead: "No path: the bridge at (45,10,z32) lands on a willow: fell it [d] [t]." (`ui.jobs.reason_long.unreachable_tree`). A dwarf on the bridge fells the tree. When the job has no stand tile at all (11 `jobs.standTiles`) and neither its place nor any of its eight neighbours on its level is a tile a walker could stand on (a wall planned over the drop of a slope, open air all round it on its level: 14 lets it be planned, held by the ground below, but nobody builds from a level down), the help says so instead: "No path: nothing to stand on beside it. Build a floor next to it first, or plan it on the ground." (`ui.jobs.reason_long.unreachable_footing`, T-1477). When its place and all of those neighbours are undug wall (a dig planned inside the hill, on a level no stair has reached), a floor is no help and the line is "No path: undug rock all round it. Dig to it from an open side, or cut a stair to its level." (`ui.jobs.reason_long.unreachable_rock`). Such a job can still be built: a floor built beside it, from the ground, is a place to stand. Ice designated too far from the bank to be cut from it (03 § Ice harvesting) has a line of its own: "No path: ice is cut from the bank, and this lies too far out. A Floor over it from the bank is a place to stand: [b] Constructions." (`ui.jobs.reason_long.unreachable_ice`). The line of a stuck job says first who or what waits for it when its row does not: a patient by name ("Thrain Shalemark waits for it. Waiting: 1 thread — order at a loom") or the building whose site a tree stands on. The line under the list, the reason of a blocked job (a job blocked `threatened` names its hostile and the tile it stood on: "Threatened: a cave crawler at (18,29,z21). Nobody works here until it is gone."; its reason column reads `threatened`) and the batch's box with it, wraps over as many rows as it needs, the list above giving up its rows down to its header and one row; the name of the dwarf a reason gives is never cut.

*Kept for a hand* (T-1814). An open bench job that is kept for its best hand (11 § Assignment, *A bench keeps its hand*) says so before the reasons about threats, tools and other jobs: "Kept a while for Frode, the best hand at it who can come. After that anybody takes it." (`ui.job_wait.hand`)

*Far to dig* (T-1808). A tile to be dug whose job is more than a day old and `FAR_FACE_STEPS` steps or more from the hearth hall (11 § Assignment, *The tile behind*) says so, in Look under its designation and after the line of an open job here: "It is some 18 hours' walk from the hall. A barrel of drink, beds and a table with chairs near it would keep the diggers below." Only what is not within `FACE_STAY_TILES` of it is named; with all three there it gives the hours alone. Under the Hearth alert neither says how far it is, but that its diggers are in shelter, from the first moment.

*What holds it.* For the selected job, and for a designation Look shows, the line names the thing that keeps the dwarves from it, where the map can tell. It looks from the job's stand tiles outward (from the job's own tile when it is done from there and a locked door stands on it) for the cheapest way to a dwarf with the job's labor (any dwarf for a job with none), through what stops a walker as well as over what does not: a locked door or hatch, a raised bridge, a closed floodgate or a forbidden tile costs 1, a tile of water or open air 3, magma 5, a building nobody walks through (a coffin across a door) 2, and a tree, a wall, a tile of rock, or a step from one level to another where no stair or ramp is, 6. Undiscovered tiles count as rock, so the line tells nothing the player has not seen. What that way goes through holds the job. One thing is named with its place and what opens the way:

| What | Line |
|---|---|
| a locked door or hatch | "No path: the door at (30,35,z32) is locked. Unlock it to open the way." |
| one the alert locked (`lock_on_alert`) | "No path: the door at (30,35,z32) is locked for the alert. It opens when the alert is Calm: [m] [1]." |
| a raised bridge | "No path: the drawbridge at (20,11,z32) is raised. Lower it to open the way." |
| a closed floodgate | "No path: the floodgate at (20,11,z32) is closed. Open it to open the way." |
| forbidden traffic | "No path: traffic is forbidden at (30,35,z32). Paint the traffic there normal: [d], Traffic." |
| deep water, magma | "No path: deep water lies at (20,10,z32). A Floor over it is a bridge: [b] Constructions." |
| a drop | "No path: there is no floor at (40,13,z32). A Floor there is a bridge: [b] Constructions." |
| a tree | "No path: a tree stands at (12,8,z32). Fell it: [d] [t]." |
| a built wall, a building | "No path: a built wall stands at (12,8,z32). Take it down, or go round." |
| rock | "No path: undug rock lies at (12,8,z30). Dig through it: [d]." |
| rock marked to be dug | "No path: undug rock lies at (12,8,z30). It is marked to be dug: this waits for the miners." |
| a level with no way to it | "No path: no stair or ramp leads from z32 to z30 by (52,50). Cut a stair or a ramp between them: [d]." With open air over the lower of the two, where neither can be cut: "… There is air between them: build up stairs below and down stairs right over them, [b] Constructions." when the job is on the upper, and "… cut a stair down through the rock beside it, [d] [w]." when it is on the lower, where nobody can go to build one. |

Two things are both named, the one nearer the dwarves first: "No path: the door at (30,35,z32) is locked, and beyond that the door at (32,35,z32) is locked." With three or more, with something the map does not name (a fire), or with no way found within `NO_WAY_SEARCH` tiles, the general help stands. A dig right under a stair that lies under deep water or magma says that before anything else: "No path: the stair over it, at (80,52,z16), is under water. Dig to it from another side." The lines above of a bridge that lands on a tree, a place with nothing to stand on, rock all round, ice, and a chest before a wall come before this one. The answer is worked out when the player looks, never in a tick, and kept for an hour or until the thing it names is gone.

**Nobody has a free pick.** When a job has waited a day for a pick, none lies free, and every one the hall has is with a soldier of a squad that the player set to train or stand on duty (or out on a raid beside one), nobody can dig until the player does something (`src/ui/tool-out.ts`). Such a job is stuck ("Stuck: 2 no free pick"), its row says "no free pick", and under the summary stands, in the alert colour: "No pick is free. 2 are with soldiers. Make a pick [o], or set their squad to Off [m]." An alert, which calls every squad out for a while, changes nothing in it. The same for axes and the trees to be felled. The line below says nothing of that tool then, and after some days the log says it too (24 § Announcements and the log).

**Who has the tools.** When `TOOL_LINE_JOBS` jobs or more that need a pick have been open for `TOOL_LINE_DAYS` days, and a pick of the hall is with a dwarf who is out on a raid, in a squad that drills or stands ready, in the hospital, or at work that needs none, a line in the alert colour under the summary says the sum that no single job's reason says: "160 digs wait. 3 picks: Hrolf Runebrook has one, on duty with a squad; 2 are with dwarves at other work (hauling). Put mining first in Labors, or make another pick." A click on it opens the labor manager. The same for axes and the trees to be felled. A holder who digs, eats or sleeps is at its own work and is not named; with all of them so there is no line. The line is there whatever the filters show. Picks that lie free with nobody to take them are said too, with what would help (T-1848): "Turn mining on for one more of us in Labors." With such a line the reason of a single job counts every holder in the hall, also one whose labor is off, so the two never disagree about how many picks there are.

The counts line, the dwarves' line and the summary wrap onto more rows rather than cutting. The filter controls wrap onto three rows at sidebar width: `/filter`, `[l] labor: all`, `[s] state: all`. `/` or clicking the field focuses text matching the job name or worker, ignoring case. Enter or Esc finishes typing without closing the panel. Shift-L or clicking the labor row cycles all and the labors with jobs in registry order; Shift-S or clicking the state row cycles all, open, claimed, blocked. Claimed includes fetching, travelling, working and completing. Filters combine; changing one resets selection. The summary counts all current jobs. When the filters let none of them through the list reads "No job matches the filter." Labor priorities show only non-default priorities, using full names separated by dots. With all defaults, the line reads "All labors at priority 5: change them in the labor manager ([l], Enter)."; a click on its `[l]` opens the labor manager.

## Labors (l)

```
│ Labors                         [x]  │
│            Min Woo Coo Car Mas Cra… │
│ Ketil I.   ■   ■   ■   ∙   ■   ∙   │
│ Brynja C.  ∙   ∙   ■   ∙   ∙   ∙   │
│ Orm A.     ∙   ■   ■   ■   ∙   ■   │
│ …                                   │
│ ─ click a box, or a column head     │
│   for everyone · [a] all on/off     │
│ [Enter] labor manager: all labors  │
```

`■` is on and `∙` off, as in the labor manager. The quick view's whole-row action turns every labor of the selected dwarf on unless all are on, then turns every labor off. A click on a column's head, or a `Shift`-click on a box of it, sends the column round: on for everyone, then off for everyone, then back to what it was before the first click, the trades left to better hands (11 § Labors) among them. Where all had it on, the first click turns it off and the second back; where all had it off, on and back. The round lasts while the panel is open and nothing else in that column changes (a box of it, somebody who joins or grows up, a labor the game turns on); after that the next click starts a new one. Children take no labors: neither action counts them or sends them any. The selection stays with its dwarf when others come or die. The panel is the quick view: each column head is three letters, unique among the labors (the first three letters of a one-word name, "Bre"; the first two letters of the first word and the initial of the second for a two-word name, "AnC", "AnT"), and a column is four cells wide. The columns that do not fit scroll with `←` `→`, the rows scroll with the selection, and hovering a column head names the labor and says what this click and the next ones do (`ui.labors.head_tip.*`). `Enter`, or a click on the last row, opens the labor manager.

## Labor manager

A full-window screen over the fortress (`labor_manager`), opened with `Enter` in the labors panel or with `[l]` in the units panel (on the marked dwarves, or the cursor's dwarf). The simulation keeps its speed under it.

```
 Labor manager                                                      [Esc] close
 Ranulf Ashwall, Miner · Animal training: on · priority 5 · skill 6 (Competent)
 2 of 40 marked          A A B B C C C C C F F G H H H L M M M M S S T T W
                         n n r u a l o o r a i e a e u e a e e i m m e r o
                         i i e t r e n o a r s m u r n a s c d n e i x a o
                         m m w c p a s k f m h   l b t t o h i i l t t d d
                         a a i h e n t i t i i c i a i h n a c n t h i i c
                         l l n e n i r n s n n u n l n e r n i g i i l n u
                             g r t n u g   g g t g i g r y i n   n n e g t
                         c t   y r g c         t   s       c e   g g s   t
   Dwarf                 a r     y   t         i   m       s             i
   Priority 1–9          5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5
 • Embla Ashhold         ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■     █
 • Ranulf Ashwall        ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■     │
   Orm Ironward          ■ ∙ ∙ ∙ ■ ∙ ∙ ∙ ∙ ∙ ∙ ∙ ■ ∙ ∙ ∙ ∙ ∙ ∙ ■ ∙ ∙ ∙ ∙ ∙     │
   Vigdis Bearroot       ∙ ∙ ∙ ∙ ∙ ∙ ∙ ∙ ∙ ∙ ∙ ∙ ■ ∙ ∙ ∙ ∙ ∙ ∙ ∙ ∙ ∙ ∙ ∙ ∙     │
   …
 ──────────────────────────────────────────────────────────────────────────────
 [Space] mark  [*] mark all  [Enter] toggle  [a] whole row  [c] whole column
 [-] sooner (1 first)  [+] later  [t] templates
 Miner: 7 labors changed for 2 dwarves.
```

- **Rows**: every dwarf, the cursor staying with its dwarf when others come or die, scrolling with the cursor, `PageUp`/`PageDown`, `Home`/`End` and the wheel; a scrollbar column on the right. A child's row is dim: children take no labors, an action skips them and the status line says how many.
- **Columns**: every labor under its name written downward (cut to `LABOR_HEADER_ROWS`, 9, within which every name is unique; a window of at least `LABOR_TALL_WINDOW_ROWS`, 55, rows writes each name in full, and the head area grows to the longest name). A column is 2 to 4 cells wide by the room there is; when the labors do not all fit, the columns scroll with the cursor (`«` `»` mark more). Row 2 names the dwarf and the labor at the cursor, or under the mouse, in full, with the cell's state, the labor's priority and the dwarf's skill in it ("skill 6 (Competent)", or "no skill"); on a row too narrow for all of it the dwarf's profession gives way, then the name, cut with `»` (and dropped when fewer than `LABOR_INFO_WHO_MIN`, 4, cells are left for it), so the labor, its state, the priority and the skill stay whole, and the whole line is the row's tooltip. The name column is never narrower than the head's "N of M marked" at its widest (M of M), so the count is whole. Hovering a head shows the labor's name and what a click does. In graphics mode the heads are the labors' icons under a row naming the cursor's labor, and each cell is a lamp across its column (`02-systems/24-ui-and-input.md` § Graphical interface › Graphical layouts).
- **Cells**: `■` on, `∙` off. A cell's colour shows the dwarf's skill in that labor's skill (the best of the skills the content table ties to the labor): `text_dim` for none, the normal colour for levels 1 to 4, `text_value` from `LABOR_SKILL_VALUE_LEVEL` (5) to 9, `text_good` from `LABOR_SKILL_GOOD_LEVEL` (10); the colourblind palette uses the same four names. A child's cells stay dim. `Enter` or a click toggles the cell; `[a]` the cursor's whole row; `[c]`, or a click on a head, the whole column round, on, off and as it was (§ Labors), for the marked dwarves, or for everyone when none is marked; other marks start a new round. The status line says when the column is as it was.
- **Letter jump**: a typed letter moves the labor cursor to the next column whose name starts with it, wrapping (`m` goes to Masonry, Mechanics, Medicine, Mining in turn). `a`, `c` and `t` keep their meanings; their jump is `Shift` and the letter.
- **Marks**: `Space` or a click left of a name marks a row (`•`), a shift-click on a name marks the range from the last mark, `Shift`+`↑`/`↓` mark the rows they pass, `*` marks all or none. An action on a marked row applies to every marked dwarf.
- **Priority row**: the labor priorities 1–9. `+`/`-` or a digit set the cursor labor's priority; a click on a number adds one, a shift-click takes one (`SetLaborPriority`). At a limit nothing is sent and the status line says the range.
- **Templates** (`[t]`, then `1`–`6`, or `↑↓` and `Enter`, or a click): Miner, Hauler only, Farmer, Crafter, Soldier, Everything off. A template turns exactly its labors on, and every other labor off, for the marked dwarves (or the cursor's dwarf); only the cells that differ are sent (`SetLabor`), and the status line counts the labors and the dwarves they changed for. The menu shows what the highlighted template turns on; the exact labor sets are in 11's Player-facing behavior.
- The last row says what the last action did, or why it did nothing. While it has nothing to say it is the legend of the cells: "■ on, no skill   ■ skill 1 or more   ■ 5 or more   ■ 10 or more   ∙ off", each beside a cell of its colour. A change shows at once and is confirmed by the simulation at the next command phase; a pending value is removed when its reader agrees or a tick has passed.
- Every key row is a row of buttons, so each action has a mouse path.

## Orders (o)

```
│ Orders                         [x]  │
│ [n] new order  all workshops      │
│ ── Carpenter's workshop #1 ──────── │
│ ▶×3 Bed · in progress               │
│  ≥10 Barrel · stocked (12)          │
│  ×5 Door · waiting for log (0)      │
│ ── Any workshop ─────────────────── │
│  ≥40 Brew drink · no still          │
│ ── Finished ─────────────────────── │
│  ×2 Chair · done                    │
│ ─────────────────────────────────── │
│ In progress: a dwarf is at work on  │
│ it.                                 │
│ Count [-] 3 [+] [+/-] Shift ±10     │
│ [m] once  [p] priority 5 (1 first)  │
│ [f] any material ▼                │
│ [x] remove [r] repeat [S-↑↓] move   │
│ ── Standing orders ──────────────── │
│ [■] Harvest                         │
│ [■] Collect Products                │
│ [■] Butcher                         │
│ [■] Haul Refuse                     │
│ [■] Rearm Traps                     │
│ [■] Melt Marked                     │
```

Beside `[m] keep in stock` a narrow panel has no room for "(1 first)" and the row reads `[p] priority 5`.

- Opened with `o` the list shows every order in the fortress under its workshop's name ("Any workshop" for the global orders); opened from a workshop (`[o] its orders`) it shows that workshop's orders only.
- Status comes from the workshop's current job and `isRunnable` per candidate workshop. A keep threshold compares `orderStock`, the count the workshop itself compares (12 § Work orders): the output type of the material its recipe sets, else of the order's material filter, so "stocked (n)" is what stops the order.
- A row is the count (`×N` for `once`, `≥N` for `keep ≥ N`), the recipe (a tomb's standing coffin order adds its tomb: "×2 Coffin for Tomb #1", 12 § Work orders; a slab's its name: "×1 Memorial slab for Gloin Runepick", which `+`/`-` and `[m]` leave as it is and whose `[r]` opens Add order for another name) and the order's status: `in progress`, `set aside` and `not safe there` (its job waits for a beast to be gone, 11 § Blocking and retry; in full as Jobs says it), `queued`, `behind <recipe>` (an order that could run and has waited a day or more for the orders before it, 12 § Work orders, Turns; in full "Has waited 64 days, behind ×1 Smelter. …", or "Has waited 12 days, behind ≥30 Easy meal, which is not full yet. [S-↑] moves it up.", or, for a standing order behind a `once` one no less urgent, which moving does not help, "A once order goes first: [p] priority.", or, behind one of a more urgent priority, "A sooner priority goes first: [p] priority.", or, for a global order behind one of the workshop's own of the same priority, "At the same priority, an order given at the workshop goes first."), `waiting for <input> (<available>)` (the input named as the recipe takes it, by the order's own material filter, and the units counted are those the recipe takes; an input of a material property is named with it, `waiting for brewable plant (0)`, and the full status line says how many of the item lack it: "Waiting for brewable plant (0 available; 98 plants not brewable)", with the kinds in stock that do not brew and some that do: "Turnip and cabbage do not brew; barley, dimcap and berries do."; for the container a brew goes into, `waiting for empty barrel (0)`, the empty ones counted, and in full "Waiting for an empty barrel (9, all in use)"; with some in stock, or units held, the Add order note's words: `needs 5 iron or steel bars, 3 in stock`, `4 glowstone rough gems at the depot`, `… reserved (Jeweler's workshop #1)`; for an input of one material, `sameMaterial`, with enough units but too few of any one material, the materials there are, most first: `needs 2 thread of one material (1 flax, 1 wool, 1 nettle)`, a material's name without the item's own word), `waiting for fuel`, `<input> out of reach` (its inputs exist but none within its worker's reach, so the workshop skips it for a while, 12 § Operation 2; each order by its own material filter, and the log has said so once), `cloth kept for wounds (<cloth in stock>)` (an order that would take the dressings the fortress keeps, 12 § Cloth kept for dressings; its full status says how many are kept, and names the recipe that makes the same without cloth, "Order Bed (straw) instead, which takes no cloth.", or else how to free them), `food kept for eating (<food in stock>)` (a keep order that would take the food the fortress keeps for eating, 12 § Food kept for eating; its full status says how much is kept, and that an order to brew once takes the last), `<material> kept for <recipe>` (an order whose input's only units are kept for another order, 12 § Materials kept for orders: `glowstone kept for Glowstone lamp`; its full status says that setting the order's material to it takes it anyway, and Add order's note reads `· glowstone kept for Glowstone lamp`), `no <workshop type>`, `suspended`, `stocked (<in stock>)` (a keep order at its level; for a container, `stocked (<empty> empty of <all>)`, the empty ones counted against its level, 12 § Work orders; unless another order waits on its output for want of one material: then it runs on and reads as any order that runs, 12 § Work orders), `done`. Counts of 1,000 or more have their commas (`stocked (4,648)`, `stocked (3,090 empty of 3,168)`, 24 § Input model). A row too long for the panel wraps under itself, two cells in, a count in brackets kept with its word (`×1 Brew drink · waiting for` / `plant (0)`). The selected order's status is written in full on the two lines under the rule, with where to get a missing input.
- Under the list, what the selected order waits for stands in full; the list gives up a row for each line past the second.
- `[p]` brings the order one nearer the front: 5, 4, 3, 2, 1, and then 9, which reads `[p] priority 9 (last)`.
- *Ore seen.* An order that waits for an ore seen in the rock and not marked (03 § Discovery, Ore seen and not marked) reads "limonite seen on level 26: designate it"; its reason names the tile, "There is limonite at (16,19,z26): designate it with Dig [d].", and a row under it, `[Enter] go to the limonite`, centers the map there by the key or a click. The panel stays open.
- *Kept cloth.* An order that waits for the cloth kept for wounds (12 § Cloth kept for dressings) has a row under its reason, `[w] use the kept cloth all the same`; `[w]` or a click lets that one order take it, the status row says so, and the row then reads `[w] leave the cloth kept for wounds` for as long as the order stands. On any other order `[w]` is not this panel's key.
- `[x]` and `Delete` ask before removing an order, and the game keeps running behind the question. The answer removes the order that was asked about, found again by its serial (a global order) or by its recipe, mode, threshold, priority and material (the nearest such order to its old place; its count is not compared, because it falls while the order runs). If it has finished or is gone, the status row says "That order has finished." and nothing is removed.
- `+`/`-` (and `=`) change the selected order's count by 1, with `Shift` by 10, within 1–999: `remaining` of a `once` order, the threshold of a `keep ≥ N` order. While an order is selected they are not the game-speed keys. `[m]` toggles `once` / `keep in stock`, `[p]` steps the priority, `[f]` opens the material list (12 § Work orders, *Material filters*: any, the classes where the input takes more than one, what is in the store A to Z with its units, "lanternwood (12)", in a brew's order each crop with its drink, "sunfruit (105): strawberry wine", what the order leaves because the site lacks it marked "dolomite (5) · scarce here", then the rest A to Z; the list stays as it was opened while the stock changes, and closes, saying so, when its order is done; an order with no filter that leaves a scarce material of the store for the rest reads "any material but dolomite", with several "any material but the scarce", and while the store holds deepsilver "any material but deepsilver", its line in the list marked "deepsilver (3) · only by name", 12 § Scarce materials), `Shift+↑↓` reorder within the workshop's queue. A transform order (setting a stone, 25) shows `set in: any` beside the material: a click steps its target type through the recipe's input 0 alternatives and back to `any`. Its mode stays `once`: `[m]` says "Setting a stone is a once order: there is nothing to keep in stock.", and the picker adds it as `once`. Its material list offers what those alternatives can be made of.
- `[n]` opens "Add order" (below). `[r]` adds the selected order again with the count it was placed with; on a `done` row it orders the finished order again. `[x]` removes the order after `c_remove_order`; on a `done` row it clears the row.
- The last `ORDER_FINISHED_MAX` (3) finished `once` orders stay as `done` rows, each with the count it was placed with (an order removed before it finished is forgotten, so a later order of the same recipe keeps its own count), and the last `ORDER_RECENT_MAX` (5) ordered recipes lead the picker. Both are presentation state: not saved, and empty in a new or loaded fortress.
- With no orders: "No work orders. [n] adds one, or click a workshop on the map."
- An order added from this panel's Add order is selected in the list once it stands in its queue; so is the order a workshop's Orders rows light (§ Workshop) when `[o] its orders` opens the list there.
- `PageUp` and `PageDown` move the selection by the orders in view less one, and the list scrolls with it, in both modes.
- In graphics mode (24 § Graphical interface › Graphical layouts) each order is a card one row tall, so a big fortress's orders are read many at once (about twenty at 1920 × 1080): its output's picture one cell square at its left, the row's words two cells in on that row; a row too long wraps under itself as in glyph mode (its status and count are facts, never cut), so that card is two rows tall. Its inputs by name are in its tooltip. The card is edged in brass while the order is queued or in progress, grey when it is stocked or done, and red while it waits (for an input, fuel, a workshop, a worker, or suspended); it has no lock. The selected order's card is brass. The headings and the selected order's lines are as in glyph mode, which keeps its rows (an order's row wraps under itself there).
- In graphics mode the standing orders fold to their rule's line, which says how many are off: "Standing orders: all on ►", "Standing orders: 2 off ►". A click on it shows the six switches under it, as in glyph mode, and the line reads "Standing orders ▼"; a click on it folds them again. The panel opens with them folded. Glyph mode always shows the switches.

- A study's order (12 § Studies) reads "Research: Craftsdwarf's workshop 20/30 points · in progress", its points out of its size and the status of its trials; finished, "Research: Craftsdwarf's workshop · done". Chosen, its detail is what one trial uses, with the cheapest material in stock that it would take now ("A trial uses 1 stone.", "A trial uses 1 lead bar."), `[p]` priority, `[x]` remove and `[S-↑↓]` move: it is ordered once and of nothing, so `+`/`-`, `[m]`, `[f]` and `[r]` say "Research is ordered once, for all its trials: only its priority and place change." In graphics mode its card has the picture of what it opens (the workshop, or the first thing its recipes make) and its trial's inputs.

### Add order

```
│ Orders                         [x]  │
│ Add order                           │
│ Find [ doo____________________ ]    │
│ ── Recent ───────────────────────── │
│ ● Bed                               │
│ ── Furniture ────────────────────── │
│ ▶● Door · carpenter's workshop      │
│  ○ Door · forge                     │
│  ○ Door · mason's workshop          │
│ ─────────────────────────────────── │
│   Quantity [-]   5 [+]              │
│   Mode     once: make 5             │
│   Material any material             │
│ ▶ Where    any carpenter's          │
│            workshop                 │
│ [Enter] add [Tab] next [Esc] back   │
```

- Letters type into `Find` (a filter on the recipe names; `Backspace` deletes). A few words no recipe is named for find what they mean, by item category: "beer" and "ale" the brews, "food" the meals, "plant" and "crop" the recipes that take one (T-1643); three letters or more also find a recipe by the one material it makes its thing of: "deepfire" finds "Distil spirits" (T-1740), and by the beginning of a word in the name of a thing it makes: "rune vial", as an order that waits for one names it, finds "Grind glowstone", and "amulet", which a craft may turn out to be, finds "Stone crafts". Three letters or more of "research" list every study the hall may research. The first time a search of three letters or more highlights a recipe whose note says that ore is needed, `hint_ore` is shown (24 § Hints). `↑↓` and `PageUp`/`PageDown` move in the list. Recipes are grouped by the top category of what they make, "Recent" first; `●` marks a recipe some workshop can run now, `○` one it cannot. Two recipes of the same name say which workshop type makes them ("Door · forge"); one whose note is its missing workshop says it once, in the note ("Buckler · no forge", "Buckler · forge not built yet").
- Digits type the quantity; `+`/`-` step it by 1 and with `Shift` by 10 (1–999). A first digit `0` does nothing, so the quantity is never 0. `PageUp`/`PageDown` move the list by a screen.
- Within a filter's matches the recipes are ranked: those a built workshop can make now, then those whose workshop exists but lacks an input, then those with no workshop; inside each group the order is the category order. A magma variant (12) is a workshop of its base type here, as everywhere in this panel: with a magma kiln alone, nothing is "· no kiln", and the kiln's orders and studies have the status it gives them. A recipe with no workshop is dim with "· no forge" after its name, or "· kiln not built yet" while a workshop of its type is placed and not yet built. When the placed workshop's build job (the one waiting longest, while none of them is being built) has waited more than a day unclaimed, the note says how long and why, in the words of the Jobs panel's reasons (§ Jobs) cut short: "· kiln not built: waiting 41 days for a builder" (every dwarf with its labor busy, at a need, or free and not taking it), "… waiting 41 days, no dwarf has the masonry labor", "… waiting 41 days behind more urgent jobs", "… waiting 41 days behind nearer jobs", "… waiting 41 days, its builders are on duty" (hurt, in shelter), "… waiting 41 days, no builder can reach it", or for a blocked build its short reason, "… waiting 2 days (no path)". A placed workshop whose build is not yet offered because grown trees stand on its site (14 § Placement) has no build job: when every placed one waits so, the note counts the trees of the one with fewest, "· carpenter's workshop not built: 2 trees to fell first" ("a tree to fell first"); the Jobs panel lists their `chop` jobs and no row for the waiting build.
- A `○` recipe whose workshop is built names what it lacks after its name, from the workshop's waiting reason ("· no fuel"), and a missing input one step back, from the recipe table: the one recipe that makes it and where, and which of that recipe's own inputs are not in stock (available) and where each comes from: "○ Soap · no tallow: render fat at a kitchen (needs fat from butchering)", "○ Wax candles · no beeswax: press honeycomb at a farmer's workshop (needs honeycomb from a hive)"; with the maker's inputs in stock, "· no tallow: render fat at a kitchen". A recipe named for what it makes reads "made at" ("· no charcoal: made at a wood furnace"). An input that several recipes make names their workshops ("○ Weave cloth · no thread: made at a loom"); in a fortress that studies, a workshop it has not worked out says where it is worked out, here and in the one-maker note ("○ Bed (straw) · no fiber or straw or reed: made at a farmer's workshop (researched at the kitchen)", 12 § Studies); one that no recipe makes says where it comes from when it is one of the raw goods the strings name (butchering's fat, meat, hide, bones, skulls, shell, horn and feathers; a hive's honeycomb; milking, shearing, fishing, felling trees and mining; a glowcap's caverns; what a slain beast leaves; blasting oil's trader; a nitre bed's nitre; gathered brightleaf and reed; dug soil): "○ Press honeycomb · no honeycomb (from a hive)". One step only, as the Thane's whim counts what is *at hand* (10 § The Thane's whim): the maker's inputs are named, never what makes them. "From felling trees" is said of logs only where such a tree may stand on this site (10 § Inspiration, *What can come*): else "from felling trees in the caverns", the peoples that bring it, "from the Wildwood: ask for it in [c]", both joined with "or", or "no such tree grows here, and no caravan brings it".
- A recipe that turns food into what is not food (12 § Food kept for eating: a brew, a draught) says so after its name, whatever else its note says, while the hall has dwarves: "● Brew drink · takes plants you could eat (69 food, the hall eats 49 a season)", the edible units and a season's eating counted as 24 § Alerts' food lines count them; while the food is less than that season's eating, the row is in the alert colour (orange).
- The missing input is named as the recipe takes it, by 12's input filter (the materials the recipe names, and the order's material filter on the input it binds): "○ Anvil · no iron or steel bar: made at a smelter", never "no bar" while copper bars are in stock. While some of it is in stock (available) but fewer units than one craft takes, the note gives the shortfall: "○ Anvil · needs 5 iron or steel bars, 3 in stock: made at a smelter". While units of it exist that cannot be used, the note says why instead, and names no maker: the fortress's own at the trade depot ("○ Glowstone lamp · 4 glowstone rough gems at the depot"), or reserved, with the building whose job holds the first of them ("· 4 glowstone rough gems reserved (Jeweler's workshop #1)"); units out of reach of the workshop say so ("· glowstone rough gem out of reach"). Merchants' goods at the depot are not the fortress's and are not counted. An input of any item of a class marked for the smelter is named so, and with none marked says where to mark it: "○ Melt metal item · no metal item marked to melt ([S-m] in Stocks)", "· 2 metal items marked to melt reserved". When the stock holds enough of it and the workshop still waits (one material for every unit, distinct items), the note is the plain "· no …". Of two inputs of one item (an alloy's two bars) it is the one that is short: "Make bronze · no tin bar", though copper bars lie in stock.
- A row too long for the list wraps at the list's width, its later lines indented under the recipe's name, rather than being cut; the highlight covers all its lines.
- Each change to the filter highlights the first listed recipe of the best rank, so a recipe a workshop can make now is highlighted before one with no workshop whose category comes first; of one rank, a recipe whose name begins with the typed letters comes before the others, in the list and for the highlight ("table": Table before Bone table). `Enter` adds the highlighted recipe only after the player has typed a filter or moved the highlight with a key or a click (or the picker opened on a recipe); a click on the row lit as the picker opens chooses it, and a second click adds it, as on every row (T-1794); otherwise the status row says "Type a name or choose a recipe."
- The order is accepted even when nothing can make it yet, and the status row says so in the same line: "Ordered: x1 Mail shirt. No forge is built yet: [b] Build > Workshops."; when a workshop of its type is placed and not yet built, "Ordered: x1 Bed. The carpenter's workshop is placed and will be built once time runs." while the game is paused and "… is placed and waits for a builder." while it runs; or, when a workshop exists but an input is missing, "Ordered: x5 Barrel. Waiting for log (0 in stock).", named as the recipe takes it ("Waiting for iron or steel bar (0 in stock)."), and with the words of the note above when some is in stock or held: "Ordered: x1 Anvil. Waiting: needs 5 iron or steel bars, 3 in stock."
- `Tab` / `Shift+Tab` move the `▶` between the fields; `←→` change the focused one: the quantity, the mode (`once: make N` / `keep ≥ N in stock`), the material (any, a class, or one material the recipe takes) and, for a global order, the workshop (any of the recipe's type, or one of them). A click on a field changes it. A value longer than its 22 cells (`any craftsdwarf's workshop`) wraps under itself, the list giving up the row.
- **Who makes it** (T-1920). With a material chosen that costs as much as steel or more, for a recipe whose output has a quality, a line under the fields says how well it may come out and how to have the best hand at it: "Made by anyone, Masonry 0 to 6. Best: Torfi Oakdelve, [w] at the workshop.", the lowest and the highest level of the dwarves with the labor, and the best of them. At a workshop with a worker set, or with one dwarf alone who has the labor, it is "Torfi Oakdelve makes it, Masonry 6.", and with nobody better than the others "Made by anyone, Masonry 0.".
- A memorial slab's order has a field `For` over the others: whose name is cut in it (14 § Burial, A name on a slab). One dead dwarf who can be named is chosen already; with several it reads `whose name? (2 to choose from)`, in the alert colour, and `Enter` moves to it and says "Whose name? [←] [→] choose it, [Enter] adds the order."; the last choice is `nobody yet: a blank slab`. With a name chosen there is no quantity and no mode: one name, one slab.
- Opened from a workshop the picker lists that workshop's recipes, in the Workshop panel's order (its locked `○` recipes toward the bottom, § Workshop), and `Where` is fixed to it. When every `○` recipe listed, two or more, lacks the same input with the same step back, the note is said once on a line above the list, as the Workshop panel says it ("No log (from felling trees)"), and each row keeps its short note on one line ("○ Barrel · no log"); the list gives that line's rows. A filter that leaves one such recipe gives it its full note again. The picker opened from the Orders panel lists every workshop's recipes and keeps each row's note.
- `Enter` (or a second click on the selected recipe) submits `AddWorkOrder` and closes the picker; the status row confirms ("Ordered: ×5 Door · Carpenter's workshop #1"), and for a recipe that takes more than one kind of thing says what each one takes ("Ordered: ×5 Shield · any carpenter's workshop · 1 log and 1 bar each"). `+` and `-` on an order of the list say its new line there, in the same words. Closed so, a picker the Workshop panel opened goes back to that panel while the workshop stands, its Orders rows lighting the new order (§ Workshop); one the Orders panel opened goes back to the Orders list with the new order selected. `Esc` (or `[Esc] back`) closes it without ordering: back to the Orders list, or, when the Workshop panel opened it, back to that panel.
- In graphics mode (24 § Graphical interface › Graphical layouts) Add order draws as the Workshop panel does: a workshop's own order has the workshop's picture before `Add order`, and each recipe is a card as the Workshop panel's (§ Workshop), its row's words three cells in, its output's and inputs' pictures, brass edged or grey and locked, the whole note and the inputs by name in its tooltip, the selected card brass. `PageUp` and `PageDown` move by the cards a screen holds (its rows over three). The focused field is a brass row in place of its `▶`, and the mode's, the material's and the workshop's values are plates as a closed dropdown is, a fixed workshop's greyed. The material list (`[f]`) has the order's picture before its title and before each option the order's picture in that material's colour (a class's, or any material's, in its own colours), each row a list row.

- In a fortress that studies (12 § Studies) the picker lists only the recipes the fortress knows; after the recipe groups, "Research" lists the studies not done (opened from a workshop, those of its type), each by its trial: its inputs, `●` when a trial could be made now, "· being researched" when ordered already, "· after Fine cooking" while its `after` study is not done. `Enter` orders the study (`AddWorkOrder { studyId }`) at the workshop `Where` names, or as a global order. Quantity, mode and material do not apply to a study: while one is chosen their rows give way to one dim line, "Research is ordered once: dwarves make its trials until the hall knows it.", wrapped in the same rows so the list keeps its height, and `Tab` steps between the list and `Where` alone. The status row confirms "Ordered: research the craftsdwarf's workshop at Mason's workshop #1.". While a filter is typed, a last group "Not researched yet" lists the recipes it matches that the fortress does not know, dim and never chosen, each with the study that opens it and where: "Floodgate · opens with Fittings at the mason's workshop". `Enter` with nothing else to order says the one of them whose name begins with the filter, else the first, in the status row.

## Workshop

Opened by a click on a finished workshop.

```
│ Workshop                            │
│ Carpenter's workshop #1             │
│ Worker: any, Frode B. first         │
│ Suspended · magma powered           │
│ ── Recipes ──────────────────────── │
│ ── Container ───────────────────── │
│ ● Barrel                            │
│ ── Furniture ───────────────────── │
│ ● Bed                               │
│ ○ Door                              │
│ …                                   │
│ ── Orders (2) ───────────────────── │
│ ×3 Bed · in progress                │
│ ≥10 Barrel · stocked (12)           │
│                                     │
│ [n] new order  [o] its orders   │
│ [f] material  [w] worker          │
│ [S-s] suspend  [x] take apart       │
│ Needs fuel — order at a wood        │
│ furnace                             │
```

- The recipes use the Add order picker's output-category headings and alphabetical category order, with the recipes A to Z by name inside each category, but the locked (`○`) recipes go toward the bottom: the categories with a recipe this workshop can make now come first, then those with none, each part in alphabetical order, and inside a category the `●` recipes come first, then the `○`, each part A to Z by name. Add order lists its recipes the same way, A to Z inside each category (a filter's matches by its rank first, then those whose names begin with the typed letters, then A to Z). The order follows what the workshop can make as it changes. The picker alone adds its Recent group. The studies not worked out yet stand under "Research" after all of them. A `○` recipe names the input or fuel this workshop lacks for it with the picker's step back (§ Add order): "○ Soap · no tallow: render fat at a kitchen (needs fat from butchering)". When every `○` recipe, two or more, lacks the same input with the same step back (a carpenter's workshop with no log), the note is said once, capitalized and without its `·`, on the state row under the worker when that row is empty, else on the row under it ("No log (from felling trees)"), wrapping onto more rows (at most three) and moving the Recipes rule down when it is too long; each of those recipes keeps only its short note on one row ("○ Barrel · no log"). Said in one line on an empty state row, the note takes none of the list's rows. When one of them lacks something else every row keeps its own note, and a note with no step back ("· no fuel") is not repeated above. A row too long for the list wraps as the picker's do, its later lines indented under the recipe's name and the highlight over all of them; the orders, actions and idle reason below keep their rows, and only the recipe list shows fewer recipes. `↑↓` selects a recipe and scrolls the list; `Enter` opens Add order on it. Clicking the scrollbar browses the list.
- The Orders rule keeps three rows for this workshop's orders, each wrapped under itself as the Orders panel wraps it. When they do not all fit, the last of the three rows says how many are not shown and where they are, dim with its key ("+3 more: [o] its orders"), and the orders before it fill the rows above, as many as the two rows hold whole; a click on it opens the Orders panel on this workshop's orders, as a click on an order does.
- After Add order opened here adds an order (`Enter`), the panel shows again with that order lit (inverted, in graphics mode a brass row): the newest order of its recipe in this workshop's queue. When the orders do not all fit, the first of the three rows says how many are not shown ("+4 more: [o] its orders") and the newest orders, as many as the two rows under it hold whole, fill the rows below it, the new one last. The order stays lit while the panel, Add order and the Orders panel opened from here take turns; a workshop opened afresh (a click on the map) lights none.
- `[n]`, or a click on a recipe, opens "Add order" for this workshop (on the clicked recipe). `[o]` opens the Orders panel on this workshop's orders; `[f]` opens the material list of its first order. The Orders panel opened from here (`[o]`, `[f]`) goes back to this panel on `Esc` while the workshop stands, with the panel's way back to Look (24 § Inspection) kept; Orders opened any other way closes to the map.
- The Worker row names the worker set, or, with none, who its work is offered to first (11 § Assignment, *A bench keeps its hand*): the best of the worker picker's dwarves, when his level is 1 or more; "any" alone while nobody has a level.
- `[w]`, or a click on `[w] worker`, replaces the panel under its name with the worker picker: `Anyone` first, then every dwarf with a labor the workshop's recipes use, the best at the workshop's skills first (a dwarf's level is its best among the skills of the workshop's recipes; equals keep the Units order), each as "Frode B. · Crafting 8 · Thane": the dwarf's short name, the skill and level, then where else it is busy, its squad and its titles, a row too long for the panel wrapped under itself four cells in, so the level is never cut. Its caption reads "Worker: ↑↓ · Enter set · Esc back". The assigned worker (or `Anyone`) is marked `●`. `↑` `↓` move, `Enter` or a click sets the worker (`SetWorkshopWorker`, which cancels the current job, 12 § Operation) and closes the picker, `Esc` closes it unchanged.
- `[S-s]` suspends after `c_suspend_workshop` and resumes without asking; `[x]` takes the workshop apart after `c_deconstruct_workshop` (it has orders) or `c_deconstruct_building`.
- The last lines, as many as it takes, say why the workshop is idle (`12` § Operation 3): "Skipped: charcoal out of reach. Tried again later, or when a door opens." for an order whose inputs lie out of reach. A `○` recipe whose inputs are out of reach says so: "○ Make steel · charcoal out of reach".
- In graphics mode (24 § Graphical interface › Graphical layouts) the workshop's picture stands before its name, and each recipe is a card three lines tall at least: its output's picture two cells square at its left, its row's words three cells in, and on two lines of their own under them each input's picture two cells square, its count past one after it on its first line. An input that names a material (`plant_food` of hops, `ore` of halite; of several, the first) is drawn in that material's colour; one that names none, a class or a property (a carpenter's "any wood" log, fuel) keeps its greys. A card that can be made is edged in brass; one that cannot is grey with a lock over its `○`. A card's tooltip gives its row's words with the whole note (the shared one too) and its inputs by name ("○ Bed · no cloth or wool: … · 1 log, 1 cloth or wool"). The selected card is brass. The worker picker's rows are two lines each, or more: the dwarf's portrait at the left, the `●` or `○` and the name above, the skill and where else it is busy below, wrapped under itself when it does not fit; `Anyone` has no portrait; the chosen row is brass and the assigned one marked.

- In a fortress that studies (12 § Studies) the recipe list holds only the recipes the fortress knows, and ends with "Research": the studies done at the workshop's type that are not done, those a trial could run for here now first. A row is `●` and the study's name with its points out of its size ("20/30 points"), or its size before any ("30 points"); `○` with what the trial lacks here as a recipe row names it ("○ Jeweler's workshop · no rough gem"), or "· after Fine cooking" while its `after` study is not done. In graphics mode it is a card with the picture of what it opens and its trial's inputs. Four rows under the orders explain the chosen study: what it opens ("Lets the hall build a craftsdwarf's workshop." or "Opens hatch, cabinet, chest."), what one trial uses and the points it adds by the dwarf likely to make it (the best at the study's craft of those with its labor; "Nobody has crafts enabled." when none) and how many more trials that dwarf would need ("A trial uses 1 stone and adds 10 points. Urist Tunnelbeard would need 2 more trials."), and where it is ordered. The action rows are then `[n] new order  [o] its orders`, `[t] research  [w] worker`, `[f] material`, `[S-s] suspend  [x] take apart`. `[t]`, `Enter` or a click on the chosen study orders it here (`AddWorkOrder { studyId }`), and its order is lit in the Orders rows; a study already ordered ("Already being researched at Mason's workshop #1."), or one waiting for its `after` study ("Fine cooking must be researched first.") says so and adds nothing. With the cursor on a recipe, `[t]` moves it to the first study under Research that can start (or the first study, when none can), the list scrolls it into view and the rows under the orders explain it, and the status row says "[t] again researches the craftsdwarf's workshop."; a second `[t]` orders it. A workshop with nothing left to research has no `[t]` in its action rows. A fortress that knows everything has no such rows and no `[t]`.

## Building

Opened by a click on any building that is not a finished workshop or the depot (those keep their panels), where no creature or loose item stands (a loose item does not hide a door, hatch, lever, plate, floodgate or trap: 24 § Inspection), or from its row in Look's tile list. Right click on a building opens the tile list.

```
│ Building                            │
│ Door #3                             │
│ Oak · built                         │
│ Open now: it locks when the alert   │
│ is Hearth.                          │
│ ── Mode                             │
│ ○ Open                              │
│ ○ Locked                            │
│ ○ No pets                           │
│ ● Lock on alert                     │
│ Look at the tile                    │
│ [x] take apart                      │
│                                     │
│ Open until the alert is Hearth,     │
│ then locked once the civilians are  │
│ in, until the alert is Calm.        │
```

The panel is a list (a check box's words wrap under themselves): `↑` `↓` move the cursor over the lines that act, `Enter` or a click activates one, and the last three rows explain the cursor's line. The first two lines are the name with its ordinal and the material and state (`built`, `planned`, `being built`, `to be taken apart`). What follows depends on the building:

- **Planned or being built**: why it waits, in the words of the Jobs panel (`Waiting: 1 door — order at a carpenter's workshop`, `Waiting: 1 stone — dig down to rock: the soil here is 4 levels deep`), or, while grown trees stand on its site and its build is not yet offered, `Waiting for 2 trees on its site to be felled` (14 § Placement), which ends `: no dwarf can reach them` (`… a tree …: no dwarf can reach it`) while the `chop` job of every one of those trees is blocked with no path, the step that keeps it waiting; `Priority 5 · 1 2 3 4 5 6 7 8 9` (`1`–`9` or a click on a digit, planned only: `SetBuildingPriority`; the help line says what the digits do); `[x] cancel the plan` (`CancelBuilding`). Nothing else is offered until it is built.
- **Door**: above its modes, dim, how long its material holds against a ram (14 § Doors and hatches, breaking): `A ram breaks it in half a day, a metal one in two days.`, `A ram breaks it in a day, a metal one in two days.`, or `A ram breaks it in two days. No picklock opens it.`
- **Door, hatch**: the modes as a list with the current one marked `●` (`SetDoorMode`: Open, Locked, No pets, Lock on alert; `SetHatchMode`: Open, Locked, Lock on alert). Each mode's help line says who passes, as 14 § Doors and hatches has it: an Open door lets dwarves, pets, traders and the raiders who open doors (the goblins) through, and the rest must break it down ("Dwarves, pets, traders and the goblins, who open doors, pass. Others must break it down."); No pets is Open without the tame animals; an Open hatch lets anyone up and down. A door or a hatch set to lock on alert says whether it is locked now: "Open now: it locks when the alert is Hearth.", "Locked now: it opens when the alert is Calm.", or, under a Hearth alert while it waits for dwarves outside, in the alert color: "Still open: it waits for dwarves outside, up to 8 hours. Locked shuts it now." One that stands open for one who is brought in (16 § Squads, Brought in) says "Open for a wounded soldier. It locks again once they are in."
- **Doors, floodgates and water** (04 § Player-facing behavior): a door has the dim line `Water runs through it. A floodgate holds water.`, and a floodgate `Mud for a farm: let water into the room for about an hour per 10 tiles, then shut it. Deep water does not dry up.` Its second row says whether it is open, `Granite · built · closed`, and a drawbridge's whether it is up, `Oak · built · raised` or `lowered`.
- **Trap**: `Trap: armed` (or spent, jammed) and the modes Enemies only / Everyone (`SetTrapMode`). Between them, for a weapon or spike trap, what it strikes with (`Weapon: steel great axe`), and for a cage trap while the cage it sprung stands on its tile with its catch, `Caught: a goblin axeman`; a click opens it. Under it, for a spike trap or a blast trap that nothing is linked to, in the alert colour: "Does nothing yet: link a lever or a pressure plate to it."
- **Lever**: `Lever: off`, `[y] pull` (`PullLever`), then the links.
- **Pressure plate**: `Plate: not pressed`, the trigger as a list (Enemies and wild creatures / Any creature, dwarves too / Water / Magma) and `← → smallest size 0 (a dwarf is 60)` or `← → depth 1 of 7 or more`; `←` `→` or a click on an arrow change the number (`SetPlateTrigger`). Then the links.
- **Links** (lever, plate): `── Linked to (2)`, a line per target with its state (`→ Drawbridge #1: lowered`; `Enter` centres the map on it), a dim line per link a mechanic has still to make (`… Door #2: to be linked`, what blocks its job, or `needs a mechanism: 0 free` while there is none to take), under a plate what it does (`Pressed: opens. Let go: shuts.`), `[i] link` and `[r] unlink` (the target under the cursor, or the only one: `UnlinkMechanism`). A linked target's own panel lists what works it (`← Lever #1`).
- **Cage**: `Holds a wolf` or `Empty`, and under it `It carries Mirebrow, an iron mace` for an artifact its creature has on it; `[r] release` (`ReleaseCage`, after `c_release_cage`) and, for a creature that can be tamed, `[g] tame` (`TameCaged`); on another `[g]` says "A goblin archer cannot be tamed." The Build menu's material line of a Cage is `Caged: [x] goblin captain (1)`, and under it `It carries Gnashpick, a steel breastplate`: `[x]` steps through who sits in the full cages and `any`, beginning on the first of them. A Cage chosen by its creature is placed by a click, not a drag.
- **Bed** (any building tagged `sleep`: a bed, a stone bed, a pallet): `Owner: Urist (Bedroom #2)`, and `[w] owner`, which assigns the bedroom zone the bed stands in (`AssignRoom`). A bed in no bedroom says so and how to make one. Then, for a wooden bed, `Made up: linen bedding, feather pillow` or `Not made up` with `Wants: bedding, pillow` for what it lacks (a featherbed's pieces are named after their feathers, the rest after their cloth), and for every bed `Rests at 110%` (14 § Beds).
- **A `container` building** (the wagon, a chest): `Holds:`, then one line per top category of the stocks tree, in its order, with the units it holds there by item type, counting what lies inside the barrels and bags it holds and those containers too: `food 60: easy meal ×10, plant ×40, raw meat ×10`, `container 16: barrel ×5, bag ×9, bucket ×2`; a category whose one type has the category's name reads `drink 60`. A line wraps over as many rows as it needs, the list scrolling, and breaks only between entries, never inside one (`splint ×4`). With nothing in it, `Holds nothing`. While it holds anything, `[v] see the items` opens Look's tile list on the tile where they lie (the wagon's centre), the goods under the building's row, each stack opening its item view with its digit. While goods in it want hauling, a line before it says why they wait, in units by reason (T-681): `{n} goods wait:` then, in this order and only those that apply, `{n} have no stockpile that takes them ({categories})`, `{n} wait for room in a stockpile`, `{n} wait for a barrel, bag or bin`, `{n} wait for a hauler: nobody has Hauling on`, `{n} out of reach`, `{n} wait for a dwarf to come` (the haul is open or about to be made), `{n} are being hauled`; in the alert tone when goods have no stockpile, wait for room, for a hauler or are out of reach. A container that has no home and whose goods go by their stack (drink to a stockpile's barrels) counts by its goods' state. When some have no stockpile and a stockpile takes nothing (no category: a new one whose preset was never chosen, 13 § Stockpiles), the line names the first such by number after the reasons, `; Stockpile #1 takes nothing: choose its Preset [z]`, or with others `; Stockpile #1 and 2 others take nothing: choose their Presets [z]`, so "no stockpile" does not read as "you have none". The hover line over the building's tiles ends with the short form: `· {n} goods wait: {n} no stockpile, {n} no room, {n} no container, {n} no hauler, {n} no path, {n} to haul, {n} hauling`, and `; Stockpile #1 takes nothing` (`; Stockpile #1 and 2 others take nothing`) after it the same way.
- **A building with wants** (14 § Building wants): `Holds: …` or `Holds nothing yet`, and `Wants: …` for what it lacks. While it holds anything, `[h] take out what it holds` (`ReleaseHeld`): it drops on the tile, and haulers bring the nearest again unless it is forbidden.
- **Lamp** (a built statue of glowstone, 14 § Special buildings): `Glowstone lamp: lights its 3 × 3 for glowcap.`
- **Coffin**: `Kept for anyone` / `Kept for Urist` / `Holds a body` / `Holds Hrolf Notchbrow, a stranger` (`Holds a stranger` when it had no name), and, while it holds nobody, `[w] keep for` (`AssignCoffin`; pressed on one that holds a body, `w` says so).
- **Memorial slab**: the epitaph of the dwarf it remembers; else whose name it bears, or that it has none and `[w] cut a name` / `[w] do not cut it` (`NameSlab`, 24 § Inspection, A slab's name).
- **A named piece** (13 § Artifacts, Furniture), its name before the building's ("Stormward, statue"): whose likeness it is, and each trait and the quirk with what it does.
- Every built building: `Look at the tile` and `[x] take apart` (after `c_deconstruct_building`).
- The hearth, while dwarves live: "The hearth is home while dwarves live. It is not taken apart." in place of `[x] take apart`, and how the fire may be moved, or why not now; a cold hearth says whether it waits for the fire or has lost it (14 § Carry the hearth). The Build list greys the hearth's row while no hearth can be placed, with the reason in place of the count.

`[i] link` replaces the list with the buildings that can be linked, and the status bar reads `Link Lever #1: click a door, hatch, floodgate, drawbridge, spike trap, blast trap or cage · [Esc] cancel`:

```
│ Link Lever #1 to:                   │
│ Drawbridge #1: lowered · z32        │
│ Door #3: locks on alert · z30       │
│                                     │
│ Click the target here or on the     │
│ map. Esc cancels.                   │
```

Each row ends with the level its building is on, and while the pointer is on a row its building is marked on the map as the cursor is, on its own level; so it is on the rows of what a lever or a plate works, and of what works a door. A left click on the map picks the building there; `↑` `↓` move the cursor (the map centres on each candidate) and `Enter` picks it; `Esc` or a right click goes back. A wrong pick says why (nothing there, not a kind that links, not finished, linked already, the lever itself) and the choice stays open. A link is made by a mechanic with one mechanism; with none in stock the message says where to order one.

`[w]` replaces the list with `Nobody` and the dwarves, the current owner marked `●`; `Enter` or a click chooses, `Esc` goes back.

Every action that cannot be done says why on the status row (an empty cage, a coffin that holds a body, a mode that is set already, a building not finished).

In graphics mode (24 § Graphical interface › Graphical layouts) a line about a thing has its picture in its first cell and its words two cells in: the building's own picture before its name, the creature in a cage, the first held item and the first wanted one, a rack's items and its drying rows' outputs, a candle stand's candles, a hive's combs, and each `Holds:` line its category's. Each line with an action is a row, the cursor's brass. A drying row's `[x]` or `[ ]` box is a switch over its three cells, on as the row is, never a key cap.

## Stocks (s)

```
│ Stocks                         [x]  │
│ /filter: ____                       │
│ ▸ food             8,570  43,928 ☼  │
│   ▸ meal              96   2,400 ☼  │
│   ▸ plant/raw        210     240 ☼  │
│ ▸ drink              184     420 ☼  │
│ ▸ stone            1,340     560 ☼  │
│ ▸ soil                19       0 ☼  │
│ ▸ bar                 38     870 ☼  │
│   ▸ metal  iron 30 · copper 8       │
│ ▸ weapon               9   1,120 ☼  │
│ …                                   │
│ 52 rot within 3 days                │
│ Usable 396 of 412: 12 reserved,     │
│   4 carried                         │
│ Wealth 141,671 ☼                    │
│   (buildings 13,200 ☼)              │
│ [f] forbid  [S-d] dump            │
│ [S-m] melt  [t] to depot          │
```

The tree is 13's category tree, each node named in words ("nest box", "cut gem", "rough gem", here and in a stockpile's tree; `nodeWord`), with two changes. Soil loads (13's `stone/soil`) are a row of their own at the top level, `soil`, right after `stone`, so the stone row counts only what a mason can cut. Bones (13's `textile/bone`) are one too, `bone`, right after `textile`, with shells, skulls, horns and tusks as rows under it: a skull is no textile. A bog body (13's `refuse/bog_body`) is shown there too, `bog body`: it never rots, and like a named skull it is remains to bury. Their actions and their usable lines act as any category's. Look's item view and a container's `Holds:` lines name these rows too (`Bone · 1 ☼`); `Holds:` lists a thing with a name of its own by it, after the rest (`bone 3: skull ×2, the skull of Hrolf Notchbrow`). Stockpile filters, their presets (Cloth and leather takes bones and skulls, none but Everything a bog body), recipes and trade preferences keep 13's tree.

A statue of glowstone is a lamp (14 § Special buildings) and its stack is called so, "glowstone lamp ×4" under `statue`, which `lamp` finds. What a hostile at large carries, its own gear or what it has just taken, is not in stock and not counted; a caged one's gear is. A type opens to its stacks. A full cage's row says who sits in it, and with which artifact: `goblin captain with Gnashpick, a steel breastplate (steel) ×1`, or the creature alone where the whole does not fit. A category that holds only the one type of its own name (`log` under `wood`, `figurine` under `craft`, `seed`; `bog body`, whose category is `bog_body`) is that type's row, not a category over it (`log`, never `log ▾ log`): it opens straight to the stacks, and keeps the category's place, so what was opened or picked under it stays so; its actions and its depot pick act as the type's. Stacks of the type that read alike are one row: the same material (with its cellar stage and years, and its enchantment), quality where the type has one, rot stage and alert colour, and the same forbid, dump and melt marks. The row is named by what they share (`barley`; a corpse or a stranger's named remains by whose it is, `goblin warrior`, `Hrolf Notchbrow`, never its material, 24 § Inspection; any other thing with a name of its own by that first, `Grimsong, deepsilver`), its count and value are the sum of its stacks, and it opens (`Enter`, or a click) to its stacks, one per row. A stack unlike every other of its type (a stale one among fresh ones, a forbidden one, one of another quality, an aged one with its years) is a row of its own, named with its units, `barley ×4`. Each row stands where its first stack stood. A row of a type with quality (12's tiers) names its tier before the material, in the words Look's item view uses (`poor steel`, `masterwork steel ×1`), except the plain tier, common, which goes unnamed (`steel`): so two rows of greaves of two qualities read apart. The count and the value columns are as wide as the widest row drawn needs, and the names have the rest. A stack row whose name does not fit its cells with its units drops them, as the count column gives them (`barley`, five levels down, where `barley ×1` would not fit); a name still too long is cut with `»` at its end, which keeps the tier and cuts the material, and the line under the tree names the stack whole. Selecting a row of like stacks selects all of them: the actions, the usable line and the depot pick act on every stack in it, as on a type.

Each row gives its units and their value, both with thousands separators (`8,570  43,928 ☼`), in a column of 15 cells that holds six-character counts and five-digit values with `☼`; a longer value takes its cells from the row's name, which is cut with `»`, never the value. The wealth line, `Wealth 18,450 ☼   (buildings 3,200 ☼)`, puts the buildings' part on a second row, indented two cells, when it does not fit one.

The line under the tree speaks of the selected row (24 § Panels): a stack by its whole name, with its tier and units, `masterwork steel ×1`, and of a perishable one its stage and days left, `turnip ×20 · stale, rots in 4 days`; a type or category that holds perishable stacks by the units under it that rot within `ROT_ALERT_DAYS`, `52 rot within 3 days`, in the alert colour when there are any; a row of like stacks by how many stacks it holds, `13 stacks`, after their tier when it is named, `fine · 13 stacks`, and of perishable ones what rots, `13 stacks · 52 rot within 3 days`; empty for anything else. A line too long for its row wraps under itself, indented two cells, and the tree gives up a row for it. A stack that is stale or rots within `ROT_ALERT_DAYS` has its name in the alert colour.

The `STOCKS_USE_ROWS` rows under it, up to `STOCKS_USE_ROWS_MAX` for a long line, say how many units of the selected row (a stack, a type, or every type under a category) a build, an order or a workshop can have now, which is 13's available count, and why the rest cannot, each reason with its units: `Usable 4 of 21: 11 at the depot, 3 forbidden, 1 carried, 2 reserved`. The reasons are, in this order, at the trade depot (`11 at the depot`), forbidden, in use (installed furniture, a cage that holds a creature), owned, carried, reserved and not recovered (foreign loot; where that is for want of a stockpile, `no room in a stockpile for 3` or `no stockpile takes 3` stands at the end); a unit with several counts under the first. The line wraps with a two-cell indent; one longer than its rows ends with `»` and has the rest as a tooltip. It is dim, in the alert colour when none of the row can be used, and empty when all of it can. It reads the items as they are now, so a forbid made while paused shows at once, while the tree's counts and values are taken once a tick.

`/` or clicking the filter field focuses a case-insensitive search of category paths, item names and material labels. Enter or Esc finishes typing. `Ctrl+A` selects the field's text, drawn inverted in place of the caret, so the next character replaces it and `Backspace` clears it; the same holds in every panel's filter field (Jobs, the Log, the requests editor). A row whose name or path matches is listed with everything under it; matching descendants keep their ancestors visible. While the filter is set every row is open down to the rows of like stacks, which stay closed until the player opens one. At each level a category or type that matches, or holds one that does, comes before one that holds only stacks matching by their material, so `bar` lists the `bar` category first and `seed` (its barley) after it; otherwise the tree keeps its order. Clearing the filter restores the saved tree expansion. Filtering changes visible rows, while category actions keep applying to their selected category.

Stocks actions apply to the selected category, type, row of like stacks or individual stack; a row of like stacks sends one command per stack. Forbid and dump toggle all applicable items; turn on when any selected item lacks the mark, otherwise clear all: one key does one thing to everything under the row, never on for one type and off for another. Melt considers only eligible metal items and uses the same consistent toggle. A mixed-material type sends individual metal-item commands, while an all-metal type sends one type command. Nonmetal stacks cannot be marked for melt. Marking for dump or melt goes through the default-No confirmation, which names the units the marks cover and the row ("Mark 119 units of plant for dumping?"); clearing marks and forbidding do not ask, but for a barrow's good allowed from its own row (`c_grave_good`; 24 § Inspection): a row above it leaves the forbidden goods that lie in their graves as they are, and the notice counts them (T-1618). A forbid says in the status bar what it did, with the units it covers, all of a type's whatever a filter hides of its row: "Seed forbidden: 412 units. [f] again allows them.", and when it clears the mark, "Seed allowed again: 412 units." Every action has a key caption and a clickable row.

Once the hall holds an artifact, has seen one lie on the map that is not brought in, or has lost one (13 § Artifacts), the panel has two tabs over the filter, `[1] Goods`, everything above, and `[2] Artifacts (5)`, the number of those in the hall. With none of them there are no tabs, and none while goods are picked for the depot. The cursor stays with its artifact while others come, go or change hands.

```
│ Stocks                         [x]  │
│ [1] Goods  [2] Artifacts (3)        │
│ Here (3)                   strength │
│ Mirebrow, iron mace               7 │
│   borne by Asa Forgehall            │
│ Emberhelm, steel helm             5 │
│   in a chest, Stockpile #1          │
│ Coldward, iron helm               3 │
│   in the stockpile (53,58,z24)      │
│                                     │
│ Not recovered (1)                   │
│ Grubdelve, steel war hammer       5 │
│   (47,29,z27), stockpiles full      │
│                                     │
│ Away (2)                            │
│ Deephand, steel pick              3 │
│   with the goblins since Year 6     │
│ Grimsong, deepsilver maul         6 │
│   sold to the Mountainhome, Year 5  │
│ ─────────────────────────────────── │
│ [Enter] look  [c] center            │
```

Each artifact has two rows: its name and its strength, in `artifact_gold` here and dim when away, and under them, two cells in, who bears it (in the value colour), who carries it, or where it lies: standing in a room ("stands in Dining hall #1", a piece of furniture), in a stockpile, on the ground, or in a container, with the zone's name or the place. Those here are the borne first, then by strength. Those not recovered lie on the map in no hands, where the hall has seen them, and have not been brought in, a fallen captain's from the hour he fell: by strength, with the place, and after it `stockpiles full` when every stockpile that takes the piece is, or `no stockpile for it` when none does. Those away are the ones that are on the map again in a foe's or a merchant's hands, or out of sight (in the bad colour: who carries it or where it lies, `on the map again, out of sight` when the map does not show it), then those a thief or a raider carried off (`with the goblins since Year 6`, in the bad colour), then the sold, the given and the destroyed (dim), the latest first. `Enter`, or a click on the selected one, opens an artifact's view and `[c]` centres the map on it; for one away both keys are dim and do nothing. In the goods tree an artifact stays among its type's stacks, its name in `artifact_gold`, cut to its own name where the whole does not fit. In graphics mode each has its picture before its name.

The panel opens on its first row, the food, with the tree scrolled to its top, every time it opens (24 § Rot is shown where the food is): the row it was closed on is not kept, so a one-key action never lands on a row the player did not pick. The rows opened before stay open. It opens on the Goods tab.

## Depot

The selected built depot keeps its goods list and action row (`[m] move`, `[r] remove`, `[t] trade`) while a trade request waits. When a caravan is at the depot, requesting trade by key or click says who the trade will wait for and why, in the words of the waiting line below ("Geir Ashsong, the Broker, is on the way to the depot."); while paused it adds "· [Space] resumes". The request sends `TradeOpen`; the modal opens only when the broker reaches the depot. A refused request keeps its specific refusal message; while a caravan waits at its edge and cannot reach the depot, the refusal is the waiting caravan's line ("The Hillfolk caravan cannot reach Trade depot #1 from the west edge: …", 20 § Movement step 2).

The goods list groups the stacks at the depot as the trade session's merchant column does: one row per item type, material and quality, with the summed count and value ("11 barley straw  11 ☼"), named in the plural above one; an item with a name of its own is a row by itself, named as Look names it, with no count (`the skull of Hrolf Notchbrow`). `[r] remove` takes every stack of the selected row back. Under the title, in the alert colour, a line says when caravans cannot reach the depot: the waiting caravan's line while one waits for it in vain, else "Hillfolk caravans from the west edge cannot reach it: a caravan needs a way on foot, with no deep water or drop." naming each civilization whose edge reaches none of its tiles (20 § Movement step 6). The warning wraps over at most `DEPOT_WARNING_ROWS` rows (24 § Tuning constants); a longer one ends with `…` and has its full text as a tooltip.

Over the action row stand the goods to send, a digit key each: what a hall makes to sell (`DEPOT_OFFER_CATEGORIES`), at most `DEPOT_OFFERS` kinds, the one worth most first, by what the people here pay for it ("To send, at Hillfolk prices") or by its value with no caravan here ("To send, a key a kind"). `[2] 56 dimcap ale  112 ☼`: the digit, or a click on the row, sends every stack of it (`MoveToDepot`), and the status line says "56 dimcap ale marked for Trade depot #1." While the panel stays open a digit keeps its kind, whatever is sent, made or repriced: a kind of which nothing is left to send stays in its place, dim, "[2] dimcap ale: none left" (a long name gives way, and the whole is in the tooltip), and its digit sends nothing and says so; new kinds come after the others while there are digits. The digits are given out afresh when the panel is opened. A kind is an item type, for food and drink of one material, and it needs `DEPOT_OFFER_MIN_VALUE` marks in all. Not offered: an artifact, what cannot go to a depot, what is on its way there, what has begun to rot, what the people here take offence at, and what the hall needs itself; of what is over, whole stacks. What it needs is the food and drink of `DEPOT_OFFER_DAYS` days (24 § Alerts' count); of bandages and cloth together, `DEPOT_OFFER_DRESSINGS_PER_DWARF` for each dwarf and no fewer than its hospitals keep (12 § Cloth kept for dressings), the cloth in a hospital never being offered; and, of any kind, what its work orders and planned buildings still take, what a held idea keeps (10 § Inspiration), the good meals and the drink of a feast that is called (10 § The midwinter feast), what the Thane's wish for something in stock asks for until it is met, and the price asked for one of the hall whom a people holds (27). What is marked for the depot and not fetched yet counts as gone. The tooltip of each row says so: "Sends 12 amulets to Trade depot #1. The hall keeps food and drink for 28 days, 22 cloth and bandages for wounds, and what its orders, buildings and wishes wait for." Tools, seed, fuel, coffins and a medic's things are no kinds of this list at all. Over the heading a dim line counts what is on the way: "14 stacks on the way here." The goods at the depot keep six rows at least; in a panel too low the last kinds are left out. Everything else goes by `[m] move`.

While a trade request waits (the depot's `trade` job exists and no session is open, 20 § The session), a line under the title in the key colour, wrapped as the warning is, says who the trade waits for and why. While a session is open with its screen hidden (`Esc`), the same line says so: "The trade is open, Geir Ashsong, the Broker, trading: [t] shows it.", and `[t]` shows the screen with no new trip.

- a dwarf on the way, only when a dwarf has claimed the job: "Geir Ashsong, the Broker, is on the way to the depot."; one standing in for a Broker adds ", trading in place of the Broker";
- the Broker the job is for, and what keeps them: asleep, going to bed (on the sleep errand before it lies asleep, 10 § Sleeping), eating, drinking or another need ("Geir Ashsong, the Broker, is asleep: on the way after.", "…is going to bed: on the way after."), finishing another job, sheltering from the alert, fleeing, a patient or unconscious ("…: the trade waits until they are well, or appoint another Broker [u]."), or unable to reach the depot;
- no Broker holds the job: the Broker is asleep, going to bed or far off at a need while another dwarf can trade ("Geir Ashsong, the Broker, is asleep: another dwarf with the trading labor trades instead."; "…is going to bed: …"; "…is far from the depot: …"), the Broker is on duty with a squad ("Geir Ashsong, the Broker, is on duty with the Gate Guard: another dwarf with the trading labor trades instead. Set the squad to Off [m] for the Broker."), or has the trading labor off; and when no other dwarf free to trade (an adult, not on duty) has the labor, the line says so and what to do ("…, and no other dwarf has the trading labor: set the squad to Off [m], or turn on trading for another dwarf [l]."; what frees a soldier is said as § Jobs says it);
- otherwise, no dwarf has taken the job yet: "No one has taken the trade yet.", or, while goods are still being carried to the depot (`trade.depotHauls`), "No one has taken the trade yet: 150 goods are still being carried to the depot."; with no Broker appointed it adds "No Broker: appoint one in Units [u].".

In graphics mode each goods row has the goods' picture after the cursor's `▶` and its words two cells further in, and the selected row is brass.

The request's notice at `[t]`, before its job exists, reads the Broker it will be for as on the way when nothing keeps them. While the caravan is still walking to the depot, `[t]` asks for the trade ahead (20 § The session): the notice and the depot's line say "Trade asked for: Thurid Ironhand, the Broker, goes when the Wildwood reach the depot. [t] again forgets it." ("a dwarf with the trading labor" with no Broker free to trade), and the trader sets off when the caravan arrives. `[t]` again forgets it: "No trade asked of the Wildwood: [t] asks again." With every merchant at the depot unconscious both say "No trade yet, the Wildwood merchants lie unconscious: Thurid Ironhand, the Broker, goes when one wakes. [t] again forgets it." A caravan that nothing was traded with says the day before it leaves: "The Wildwood caravan leaves tomorrow: [c] [t] to trade."

A caravan whose stay ends with the request still waiting (`TradeMissed`) raises an alert in the same words, read as it leaves: "The Hillfolk caravan is leaving without trading." and then the line for the Broker on duty, the labor off or nobody to trade, or "Geir Ashsong, the Broker, did not reach the depot in time." ("No dwarf with the trading labor reached the depot in time." when any trading dwarf could have come and none took the job; "No one took the trade: 150 goods were still being carried to the depot." while goods were still on their way). The log wraps the line whole (24 § Announcements and the log). While the panel is open, the map marks where the way breaks (20 § Movement step 6: the waiting caravan's gap, else the gap of each civilization named) with `x` on the alert colour, on both sides of the gap, on their own level; a click on the warning centres the map on the caravan's side of the first gap.

## Military (m)

```
│ Military                       [x]  │
│ Alert: (•) Calm ( ) Watchful ( ) Hearth │
│ Calm: everyone works but 3 in The   │
│ Hearthguard (Train) and 2 in The    │
│ Cold Bolts (Active).                │
│ Squads                              │
│ ▶ The Hearthguard  3/6  train       │
│   The Cold Bolts   2/6  active      │
│ [+] new squad  [x] disband          │
│ ── The Hearthguard ─────────────── │
│ Leader  Halvar Grimshield (Warden)  │
│         [l] pick  [n] rename    │
│ Mode    [off] [train] [active]      │
│ 3 dwarves off work: they drill at   │
│   the barracks.                     │
│ Members Halvar G., Einar R., Tova E.│
│         [a] add  [r] remove       │
│ Now: 3 at post                      │
│ Armed 2 of 3 · unarmed: Tova E.     │
│ No free axe: order one at a forge   │
│   (click or [Esc] [o]) or buy one.  │
│ Gear [w] weapon [axe ▾]             │
│   [g] armor [metal ▾]               │
│   [j] ranged □                   │
│   [u] one kind for all □         │
│     Halvar G. keeps to the mace. │
│   [S-d] draughts: draught of mending│
│ Station (60,28,z31)                 │
│         [s] set  [c] clear      │
│ Patrol none [p] add [y] clear     │
│ Orders [S-k] kill [f] follow      │
│        [q] cancel orders            │
│ Barracks #2  [b] change           │
│ Stance [i] hold: keep the post      │
│   For a gate: they meet together    │
│   whoever comes up to the post, and │
│   leave it only for one of the hall │
│   attacked close by.                │
```

A kill order given to a squad that is off duty (mode Off under the Calm alert) puts it on duty until its kills are done (16 § Squads): the status line says "The Hearthguard goes on duty for the kill, and back to work once it is done.", and the squad's Now line counts its members as for a squad on duty instead of "Off duty: at work.". A squad on hold is not called from its work: the line says that hold keeps it, and that `[i]` pursue lets it go. Only the armed go for a kill that calls the squad from work (16 § Squads): when the order is given while members who are not down hold no weapon, the status line names them instead, "2 unarmed members stay back from the kill (Gunnar O., Baldr R.).", or, with none armed, "No one in The Hearthguard holds a weapon: no one goes for the kill until one is armed.". A squad already on duty takes the order whole, and the line warns: "The Hearthguard is on duty, so its 2 unarmed members go for the kill too (Gunnar O., Baldr R.).".

While the squad has a kill or a follow order, the Orders row names it in the value colour, wrapped, and the keys move to the row under it: "Orders kill: a goblin captain", "Orders kill: a goblin captain and 2 more; follow: Liv H." (the first kill target by its name or its species with an article, and how many more are queued; the dwarf followed by the short name). While some members who are not down are unarmed, the kill says who goes: for a squad called from work, "Orders kill: a boar (Orm O. goes; 2 unarmed stay)", or "Orders kill: a boar (all unarmed: no one goes)", and the status line counts a member that stays back at its work ("Now: 1 on the way · 2 at work"); for a squad on duty, "Orders kill: a boar (2 unarmed go too)". Of a squad that goes for a beast by itself (16 § Squads, *A beast at one of ours*) it says how many keep the post for want of a weapon or armor: "Orders kill: a bear (2 stay at the post)", and how many of those go for it after all because they see it from there (on `pursue`): "Orders kill: a bear (1 stays at the post; 1 poorly armored goes too)", or "1 unarmed goes too" for one with no weapon; the status line counts those as it would without the order. Those whose launcher has nothing to shoot are named in the same brackets (T-1597), "Orders kill: a wolf (Ragnvald O. goes; no arrows: Vigga O., Gloin R.)" or, on duty, "(no arrows: Vigga O., Gloin R.)", and the status line says it when the order is given, while none is unarmed: "No arrows to shoot, so back from the kill: Vigga O., Gloin R.", "No arrows to shoot, and sent all the same: Vigga O., Gloin R.", or, with nobody left to go, "No one in The Cold Bolts has arrows to shoot: no one goes for the kill until there are some.". A target gone from the map is not named. `[q] cancel orders` clears them.

While nobody of a squad that would go for its first kill can, a row in the alert colour under the Orders says why, wrapped, and the status row says it when the order is given: "The Hearthguard cannot reach the dawn troll: the west door (pine) is locked until the alert is Calm [1]." (without "until …" for a door the player locked; a locked hatch is named as a door is, "the east hatch (oak)"), "…: no way leads there." (of one that stands higher or lower than the nearest ground the squad does walk to, within 24 tiles and 4 levels of it, else than the squad itself, with what would do: "…: no way leads up there, and nobody shoots upward. A ramp or a stair would do.", "…: no way leads down there. A ramp or a stair would do."), "The Hearthguard is on hold and does not go for the old root: [i] pursue lets it go.", or "The Hearthguard waits for the black hound, which is gone until dusk." (16 § Squads).

When they do go, but the last of them has `ONE_BY_ONE_STEPS` (24) steps or more to go farther than the first, the same row says so, in tens of steps: "They come one by one: the last is about 60 steps behind the first. To gather them first: a post [s] and Hold [i], and Pursue when all are there." (`ui.military.one_by_one`). Squads sent at the same creature, or at others of its party, count together: "The 4 squads sent there come one by one: …" (`.squads`). The steps are the way's length over the regions (22 `wayLength`), read as the panel draws; who is down, in his sickbed or in flight is not counted. No row for a squad on `hold`, nor where the squad gathers by itself (16 § Squads, Going together). While a squad gathers before it sets out to a monster of the caverns (16 § Squads, Gathering first) the row says, in the value color, "They gather first, then go in together." (`ui.military.gathers_first`); while those who gathered walk in as one it says nothing; once they have come there, the words about one by one stand there if they are so far apart, without how to gather, which they have just done (`.gathered`, `.gathered.squads`).

Choosing a station, a patrol point, or the creature or dwarf of a kill or follow order waits for the map: a click picks the tile, or the arrows move the map cursor and `Enter` picks the tile at it. A kill or follow order's click on a creature the map draws on a level below the view, through an open tile (a raider at the foot of a cliff), picks that creature's tile, as the click ladder does (24 § Inspection): in graphics mode a click on any creature's picture picks its tile (23 § Graphical mode › Picking). `Enter` on a tile with no creature says "No creature there." ("No dwarf there." for a follow order). A kill order on a tile that holds several creatures takes the most hostile: a raider or monster before a wild animal, a wild animal before any other, and a fortress creature (the dog fighting the raider it stands on) only when nothing else is there.

`1` `2` `3` (and a click on a level) set the alert. Lowering it asks first, default No, while a hostile party is on the map, one the Threats panel's Active line shows: `c_lower_alert`, "Active: goblin siege, 30, waiting with loot. Lower the alert to Calm?", naming the first such party as that line does. From Hearth it also asks while a warning has announced a party coming (18's `threats.coming()`), with no party yet on the map: `c_lower_alert_coming`, "Coming: a goblin siege, a horde, from the north, in 2 days. Lower the alert to Watchful?". While a door or hatch set to Lock on alert is locked, the question says what becomes of it: "Lower the alert to Watchful (the doors stay locked)?", "Lower the alert to Calm (the locked doors open)?". Watchful to Calm with a party only coming does not ask, and raising the alert never asks, so the alert goes up in one key. `y` lowers it; `n`, `Esc` or `Enter` leave it.

The line under the alert row says what the current alert does, wrapped whole over as many rows as it needs: "Calm: everyone works.", "Watch: squads stand to; civilians work." or "Hearth: civilians stop work and shelter in the hall or behind a door; Lock on alert doors shut until Calm." While the fortress has a built door or hatch set to Lock on alert, the Calm and Watch lines also say what those doors do: "Calm: everyone works; Lock on alert doors stay open.", "Watch: squads stand to; civilians work; Lock on alert doors stay open.", or, while the Hearth alert's lock still holds some of them under Watch (14 § Doors and hatches), "Watch: squads stand to; civilians work; Lock on alert doors stay locked until Calm [1]." Under a Calm alert the members of a squad on `train` or `active` are on duty and work no job (16 § Squads), so while any squad with members is in one of those modes the Calm line names each such squad, in the squads' order, with its members and its mode: "Calm: everyone works but 3 in The Hearthguard (Train).", "Calm: everyone works but 3 in The Hearthguard (Train) and 2 in The Cold Bolts (Active)." (with the doors' clause after the list: "…(Train); Lock on alert doors stay open."); a squad that is off, or has no members, is not named. Under a Hearth alert, while a squad with members is on the stance `pursue`, a line in the alert colour under it names each: "Under Hearth The Hearthguard still chases the foes it sees outside: [i] holds it at its post. It goes out to nobody who is fought there: [S-k] kill sends it." (for more, "… The Hearthguard and The Cold Bolts still chase the foes they see outside: [i] holds them at their post. They go out to nobody who is fought there: a kill order sends them, [S-k]."); `[i]` sets the stance of the selected squad (the Stance row below). Under a Hearth alert, while some civilian has no shelter (10's `dwarves.unsheltered()`: 19 § Hearth alert retreat found no hearth hall, no indoor tile behind a door and no bedroom for it), a line in the alert colour under it says how many and what to do: "No shelter: 7 dwarves keep working in the open. Make a Hearth hall [z] or a room behind a door.", or, when the fortress has a hearth hall (14's `hearthHallTiles`), "No shelter: 2 dwarves keep working, unable to reach the hall or a room behind a door." (such dwarves work as under a Watchful alert, 10 § Behavior selection step 2). Below it, in the alert colour, while the locked doors keep dwarves from the fortress's drink or food (24 § Announcements and the log, Shut in, counted as they are now: sheltering civilians under Hearth, civilians working under Watch behind a lock the Hearth alert still holds, and soldiers on duty), one line for each: "Thirsty: 8 cannot reach drink behind the locked doors." and "Hungry: 3 cannot reach food behind the locked doors."; when soldiers are among them, a second line under it names their squads, in the squads' order: "3 of them are soldiers of The Gate Guard.", "1 of them is a soldier of The Gate Guard and The Cold Bolts."; neither shows when nobody is cut off. With no squad, two dim lines under "No squads yet: [+] makes one." say what a first squad needs: "A squad of three with iron spears and a kill order, against beasts." (a club does not stop a boar).

*Cloth in the shelter* (T-1819). While no bandage and no cloth that is free to take lies where the hearth hall gets to with every Lock on alert door shut, a line says so, dim at Calm and in the alert colour under Watch and Hearth, so that it is read before the doors are locked: "No bandage or cloth in the shelter: whoever bleeds behind the shut doors cannot be bandaged. Keep some in a hospital inside them."; while those doors are locked (under Watch or Hearth: at Calm they are as good as open) "No bandage or cloth in the shelter: it lies outside the locked doors, and whoever bleeds in here cannot be bandaged."; with no such door, and some lying where no way leads, "No bandage or cloth where the hall can get to it: whoever bleeds cannot be bandaged."; and with none to be had at all "No bandage or cloth to be had: whoever bleeds cannot be bandaged." No announcement goes with it. Without a hearth hall, or when the search from it comes to `GATE_SEARCH_LIMIT` tiles, it says nothing. It is looked up anew each game hour, and when the doors or the amount of cloth change.

`[+] new squad` makes a squad (`CreateSquad`, named from the preset names not yet in use) and selects it as soon as the list holds it, so the section under the list and the next `[a]`, `[w]` or `[s]` are the new squad's; at `SQUAD_MAX_COUNT` squads the status line says so instead.

`[a] add` and `[r] remove` open a multi-select list in place of the squad's details; `[l] pick` (the leader, among the members) and `[b]` (the barracks zones, with "None" first) open a single-choice list:

```
│ ─── Add: 2 marked, 4 free ───────── │
│ • Ketil Ironvein                    │
│ • Brynja Coldhammer                 │
│   Orm Ashbrow                       │
│ [Space] mark  [*] all               │
│ [Enter] add  [Esc] cancel           │
```

- The add list gives each dwarf's best combat skill after the name, the highest level among the skills with a military profession, ties by the skill table's order (`Hrolf Stonehold  Crossbow 3`); of one with none, the strength and the profession (`Aud Pineward  Str 61, Brewer`). A name that leaves no room for them is shortened as in the units list (`A. Pineward`), down to twelve cells; past that the end of the profession is cut. The remove list gives each member's weapon after the name, named as the inspector names it (`Liv Hammerfall  iron spear`), or `unarmed`.
- `Space` or a click marks a row (`•`), `*` marks all (as many as the squad has room for) or none, and `Enter` adds or removes every marked dwarf in one `SetSquadMembers`; with none marked, `Enter` takes the cursor's row, and the button `[Enter] add` (`remove`) is dim and takes no click. An add list takes no more marks than the squad has free places, and a full squad, an empty squad or no free adult says so on the status row instead of opening an empty list.
- A removal says on the status row what becomes of the squad's kit (16 § Equipment): "Skarde B. out of The Hearthguard: the gear lies where they stood, free for the next soldier.", or, naming those who do not hand it in yet, "The gear of The Hearthguard stays with Skarde B. until they are out of danger: behind locked doors, or with the alert at Calm." For a patient in its bed: "Skarde B. out of The Hearthguard: the weapon and shield lie by the bed, free for the next soldier. The armor stays on until they are well." Where one of them bears an artifact by order, "An artifact stays with its bearer." follows. The question before a squad is disbanded says it too.
- A member who can use the channel it holds (`runecraft` 1 or more) has the channel's glyph after its name in the members line: `Tova E. ⌠`. The members line wraps under itself with a two-cell indent, so every name is read.
- Under the members' keys, a squad with members has its status line: how many stand at their post and what the others are doing now, each counted once, in this order: `on our raid` (out with a raid of the hall's own; such a one is in none of the lines below), `at post` (on its post, or within one tile of it on its level), `in cover` (its squad gave ground and its post is under fire, 16 § Squads), `fighting` (it holds a hostile target), `striking with their bows` (the same, with a bow, a crossbow or a sling in hand and the target at arm's length, where nobody shoots: `1 striking with the bow`, `3 striking with their bows and crossbows`), `at the foot of the stair, waiting for what comes down` and `at the head of the stair, waiting for what comes up` (16 § Squads, The end of a stair), `shut in` (its kill order's target is beyond a locked door), `on hold` (its stance keeps it from the kill), `waiting` (the kill's beast is gone until dusk), `near it, waiting for the others` (16 § Squads, Going together), `gathered, waiting for the others` and `on the way to gather` (16 § Squads, Gathering first), `standing by Ragnvald` and `carrying Ragnvald home` (the wounded by name; then `with the wounded`, a medic who left the drill, 16 § Squads; 16 § Squads, Standing by the wounded), `going to help Runa M.` and `too few to go to Runa M.` (16 § Squads, To a comrade), `on the way` (on duty and not at its post), `with no way there` (the same, and no walk leads to its post from where it stands: water, rock or a shut door lies between; or no way leads to its kill order's target), `eating`, `drinking` (its brain serves hunger or thirst, walking to the food or the drink included), `going to bed` (on its way to bed), `asleep` (lying where it sleeps, 10 § Sleeping), `on a break` (any other need), `wounded, outdoors` (a patient under the open sky and not in its bed), `in hospital` (any other patient), `down` (unconscious or carried, 17), `in the shelter` (gone there under the Hearth alert; once the alert is over such a one is read by its post), `fled` (fleeing). What a member is doing is read first from whether it is down, then a patient, then fleeing, then serving a need, then fighting, and only then from its post. A member's post is the one the squad's positioning gives it (16 § Squads, `combat.postOf`): its tile at a `station` order's point or the squad's station, its station shift's tile or anywhere in its barracks while the squad trains, or its barracks tile. Under a patrol, a follow or a kill order a member that is not fighting is `on the way`; with no post at all (no station, no barracks, no order) it is `standing`, and the line adds that they stand where they are. The members who are down are named: "Now: 2 at post · 1 on the way · 1 eating · 1 down (Fundin F.)", "Now: 2 standing · no post: they stand where they are". A squad that is off under a calm alert reads "Off duty: at work." The line wraps with a two-cell indent, and is in the alert colour while any member is down or fled.
- Under the status line, while a squad on hold gives ground (16 § Squads), a line in the alert colour says to whom and until when: "The Hearthguard is out of the way of the hill giant, which nobody in it can strike from the post. It goes back when it can, or when the hill giant is out of sight."
- Under that, a squad with a member who is not down has its armed line, which counts only those members: how many members hold a weapon and, for a launcher, something to shoot, with how many of those hold a training weapon whenever any does (`Armed 6 of 6 (6 wooden)`), then who holds none, whose launcher has nothing to shoot (`Armed 1 of 4 · no arrows: Vigga O., Gloin R., Magnhild I.`, T-1597) and who holds one that is not of the squad's choice, wrapped under it: `Armed 1 of 3 · unarmed: Liv H., Hrolf S.`, `Armed 3 of 3 · not the spear its gear asks for: Hrolf S.` (a member holds a weapon of another class: the squad's `[w] weapon` row says which class it asks for, and changes it); and who fights with a training weapon, a member holding one with a hostile target, who found no real weapon free to take up (16 § Training): `Armed 6 of 6 (6 wooden) · wooden weapon, no harm done: Liv H., Hrolf S.`. The weapon a member holds is its `Equipment` weapon, or else the tool it works with when that is a weapon of a class (16 § Equipment: a miner fights with the pick). A weapon is of the squad's choice when the preference is `any` or names its class, and, for a ranged squad, when it is a launcher; a ranged squad whose class has no launcher takes any launcher (16 § Equipment), so its choice is any launcher; a channel is always of the choice. The line is in the alert colour while any member holds no weapon, has nothing to shoot, holds a weapon not of the choice or fights with a training weapon, or holds a training weapon while no real weapon is free that it would take up in a fight (16 § Training: a weapon type that is neither a training weapon nor a channel, a launcher for a ranged squad and not for a melee one, and a pick or an axe only past those kept for the workers), and in the normal colour otherwise: a squad drills with wood by design, and the colour says when it has nothing else to fight with. While it is in the alert colour and no weapon of the choice is free in stock but training weapons, and picks and axes kept for the workers (16 § Equipment, *Tools and soldiers*), a line in the alert colour under it says what to do: `No free spear: order one at a forge (click or [Esc] [o]) or buy one.` ("free", as the rule above counts it: Stocks' weapon row also counts the weapons held, owned or forbidden, and loot not yet recovered), naming the workshops that make the class, training weapons aside, as the block messages name them (24 § Announcements); for `any` (`weapon`, or `ranged weapon` for a ranged squad) and for a class made in more than three places, `No free weapon: order one (click or [Esc] [o]) or buy one.` When picks or axes lie there and all are kept, the line says that instead, and for whom: `5 axes lie in store, kept for 3 woodcutters who have none: order more (click or [Esc] [o]), or turn Woodcutting off for some.` (`2 picks lie …, kept for 3 miners …, or turn Mining off for some.`); for `any` it is `Only 3 work tools: order a weapon (click or [Esc] [o]) or buy one.` When nothing free is left for a squad set to `any` but launchers, which it takes only as a ranged squad (16 § Equipment), the line says so: `Free in store: only 2 ranged weapons. [j] arms the squad with them; else order one (click or [Esc] [o]) or buy one.` A click on its `[j]` does as the key. A click on the line opens Orders. It names `Esc` before `o` because Military binds `o` itself (`[o] Off`) and a panel's own letters come first: `Esc` backs out of Military, and `o` then opens Orders. A click on its `[Esc]` or its `[o]` opens Orders. While someone has nothing to shoot and none of it is free, a like line says where it is made: `No free arrows: order some at a bowyer's workshop, a craftsdwarf's workshop or a forge (click or [Esc] [o]) or buy them.`
- Under the armed line, in the alert colour and wrapped, the green archers (16 § Ranged resolution, Held shot; T-1626): the members with a bow or a crossbow whose skill with it is below `CARELESS_SAFE_SKILL`: "Green archers (below skill 10) may hit your own who cross their line. Post them on a wall: Bodil E., Ivar M.". No line with none.
- Under that, in the alert colour, each member who holds one of the hall's last `TOOL_LINE_FEW` picks or axes: "Hrolf Runebrook keeps one of our 3 picks.", or "keeps our only pick".
- `[w] weapon` and `[g] armor` (or their dropdown captions) replace the squad details with a single-choice list. The weapon list offers `any` and every weapon class in content but a channel's (25); armor offers `any`, `metal`, `leather`. Each row counts what is in stock and free for it (13's available count: not forbidden, reserved, owned, carried or at the depot): the weapons of the class (`any`: of every class, launchers only for a ranged squad and no launcher for another), saying how many of them are kept for the workers (16 § Equipment, *Tools and soldiers*: `axe (1, for work)`, `pick (2, all for work)`, `axe (3, one for work)`, `axe (4, 2 for work)`) and which are training weapons (16 § Training: `sword (1, wooden)`, `sword (2, all wooden)`, `sword (3, one wooden)`, `sword (4, 2 wooden)`), the kept ones first when a row has both (`any (4, 3 for work, one wooden)`), so a spare training sword does not read as a sword to fight with while the stock line says there is none; the armor pieces of the preference, shields aside (`metal`: of a metal; `leather`: of leather, and the scale pieces; `any`: all). The current value adds `current` (`spear (0, current)`) and is selected initially. `↑↓` moves, `Enter` or a clicked row sends `SetSquadEquipment`, preserving the other preferences; `Esc` or the cancel caption leaves them unchanged.
- `[u] one kind for all`, there while the squad has a class of its own and not `any`, puts every member on that class. While it is off, a member much better with another class keeps to it (16 § Equipment, His own weapon), and a dim line under it names each: "Katla B. keeps to the axe.", or, while he holds none, "Katla B. is best with the axe, and none is free." The armed line does not count a weapon of his own class as one not of the squad's choice.
- Under a calm alert, a squad that is still on duty for a foe who is about (16 § Squads, Standing down) has a line in the alert colour under its mode: "On duty while a foe is about, then as before the alert.", and the alert's line counts it: "Calm: everyone works but 4 in The Hearthguard (a foe is about)."
- `[S-d] draughts` (or its caption) opens the squad's draught checklist (25 § Draughts): every draught a soldier drinks, in content order, each `■` with its place in the list or `□` ("draught of quickness (2)"), and under the list, wrapped in two rows, the selected draught's trigger in words ("Drunk when a raid or an ambush arrives.", "Drunk when hit while below half blood."). `Enter` or a clicked row adds the draught at the end of the list or takes it out, through `SetSquadEquipment`, and closes the checklist; `Esc` leaves the list unchanged. The line reads `none` while nothing is listed, and wraps under its caption when the list is longer than the panel.
- The leader list sends `SetSquadLeader`; `[n]` opens the text input and sends `RenameSquad`.
- The squad's lines, from its rule to its Stance row, take the rows under the squads table and scroll as a whole when they do not fit (a squad with many members, a long Now line, kill orders, or the panel cut above the corner boxes in graphics mode, 24 § Fortress screen layout): their last column is a scrollbar as a list's is, `PageUp` `PageDown` scroll them a page less one line, and the wheel over them three lines a notch, while `↑` `↓` keep choosing the squad. Another squad's lines start at their top.
- Under the barracks row, last, the Stance row says the squad's stance (16 § Squads): "Stance [i] pursue: chase foes" or "Stance [i] hold: keep the post". `[i]` (or a click on the row) sends `SetSquadStance` with the other stance, at once and without asking: a squad on hold keeps its posts, meets together whoever comes up to one of them, goes to the rescue of one of the hall attacked close by, and shoots only what comes within reach (and gives ground to what it cannot answer, 16 § Squads), and one on pursue chases what it sees. Under the row, dim and wrapped with a two-cell indent, a line says what the stance is good for: "For open ground: they go out to any foe they see, archers too." or "For a gate: they meet together whoever comes up to the post, and leave it only for one of the hall attacked close by."
- The barracks list sends `SetZoneSetting { key: squad }`: the zone the squad had lets go and the chosen one takes it; "None" clears it. Without a barracks zone the status row says to make one in Zones. Changing the assignment moves training to that barracks, including for a squad that has already trained. The barracks row shows the assigned zone; with none assigned, the zone the squad trains at by default (16 § Training: the one it last trained at while that zone stands, else the first barracks) marked "(default)", read from the zones, so a barracks made while paused shows at once. With no barracks zone at all the row reads "No barracks  [b] assign", in the alert colour for a squad on `train` (which trains nothing) and dim otherwise; the warning in words is the mode line's alone (below).
- Setting a squad with members to `train` with no barracks zone says "No barracks: the squad cannot train. [z] Barracks, then [b]." on the status row; with a barracks, while a member holds no weapon, it says "Unarmed members train dodging only: see the Armed line." (16 § Training: an unarmed member gains no weapon skill).
- Under the mode's keys, a squad on `train` with members says what Train costs, wrapped with a two-cell indent: "3 dwarves off work: they drill at the barracks." (dim), or, with no barracks zone at all, "3 dwarves off work, and with no barracks they cannot drill: [z] Barracks, then [b], or [o] Off." in the alert colour, its wrap keeping each key with the word after it (`[z] Barracks`, `[o] Off`) as 24 keeps a number with its word. A squad that is off, active or empty has no such line.
- Under a Watch or Hearth alert every squad is treated as `active` (16 § Squads), so a squad set `off` or `train` reads `off→act` (`trn→act`) in the squads table's Mode column, which has eight cells, and its Mode line says it in words, wrapped with a two-cell indent: "Mode: off · active while the alert is Hearth" ("… is Watchful"). Under Calm, and for a squad set `active`, both read the mode as set.
- Under the Station row's keys, dim: "Archers need axes or spears in front of them.", for a squad with a station whose members' weapons all shoot, while no other squad with somebody who strikes hand to hand is stationed within three tiles of it on its level, and no built fortification stands beside the station.
- While the squad is on duty (under Watch or Hearth, or set `active`) and has a station to stand at (a `station` order's point, else its station while it carries out no other order; on hold a kill order waits, and the station counts), a line in the alert colour under the Station row's keys says when that point is out of the members' reach: its walker region (22's connectivity labels) is not the one most of the members who are not down stand in (with as many at the station as elsewhere it is in reach). "Out of reach behind the locked doors: the squad waits where it is until Calm [1] opens them." when the alert's locked Lock on alert doors explain it (the two regions meet across those doors, through one door or several, so the point would be in reach with them open; Watch keeps them locked, 14 § Doors and hatches), else "Out of reach: no path from the squad." It is read from the labels when the panel draws, not by a path search, and no line shows while the squad has no station or nobody stands.
- The new keys are on `Shift` because `l`, `b`, `n` and `d` are panel hotkeys.
- A key of the squad panel with no squad does nothing but say "No squad yet: [+] makes one." in the status row. A mode of work (`train` or `active`) set on a squad with no members is set, and the status row says "The Hearthguard has no members: [a] adds them."
- While a station, a patrol point, a kill order or a follow order waits for the map, the status row says what to do ("Station: click or press Enter on a floor tile · [Esc] cancel", "Patrol point: click or press Enter on a floor tile · [Esc] cancel", "Kill order: click or press Enter on a creature · [Esc] cancel", "Follow order: click or press Enter on a dwarf · [Esc] cancel") and drops any older line. A tile the squad cannot stand on sends nothing, says "The squad cannot stand there: pick a floor tile." and keeps the pick armed; the prompt returns when the pointer moves.

## Animals (n)

```
│ Animals                        [x]  │
│ [1] Tame (94)  [2] Wild (23)        │
│ [3] Bestiary  9 of 17 known         │
│ Animal       Pasture Fed Trained    │
│ ▶ chicken ×23  —     —              │
│   cow ×8       #1    ▓▓▓            │
│   cow ×13      —     ▓▓░            │
│   cow ×2       —     ░░░            │
│   +dog Bramble —     —   war        │
│   goat ×23     #2    ▓▓▓            │
│ 8 cows · pasture #1 · fed ·         │
│ 2 pregnant                          │
│ ─────────────────────────────────── │
│ [p] pasture  [S-s] slaughter      │
│ [c] cap [a] assign [n] name   │
│ [t] train  [d] to the depot       │
```

`[S-s]` on a row of several animals asks first how many ("How many of the 6 cows?", typed as the cap is, 1 to all of them), then once for them all (`c_slaughter_herd`); on a row that is marked it takes every mark off, and each animal goes back to the pasture it was marked in (if no game was loaded since, and the pasture is there).

The three tabs stand on two rows, the same on each tab, the open tab's name in the value colour and the count of known kinds dim. `1` `2` `3` or a click chooses one.

The Tame tab has a row per kind of animal: unnamed animals of one species, pasture, hunger, training, owner, slaughter mark, sale mark, wounds (bleeding, wounded or unhurt) and whether it is shut in are one row with their count (`cow ×8`); an animal with a name of its own is a row of its own, its species then its name (`dog Bramble`). A row of wounded animals starts with `+`, the status bar's mark for the wounded (`+dog Bramble`, `+cow ×2`), where no cut reaches it. Rows go by species, the groups before the named animals, then by pasture (none last), the best fed first. The columns are `Animal`, `Pasture` (its number among the pastures, `—` for none, `crate` or `cage` for an animal still shut in one, which the line under the list says beside its pasture: `1 cow · in a crate · pasture #1`), `Fed`, a bar of three cells for a grazer's hunger (08's condition: `▓▓▓` fed below 34, `▓▓░` hungry below 67, `▓░░` very hungry below 100, `░░░` starving; `—` for an animal that does not graze, whose condition does not change) and `Trained`. The line under the list, over up to four rows, says the selected row in words: how many and of what (`8 cows`, `2 sheep`, `1 cow`, `Bramble the dog`; the plural from `creatures.md` § Plurals), the pasture, how fed, how many are pregnant, the training (`in training`, `trained for war`, `trained for hunting`), the dwarf it is with, `marked for slaughter`, and for one that is for sale what it waits for (`for sale: goes when merchants come`, `for sale: to the depot`, `for sale: at the depot`, `for sale: needs a cage, [o] orders one`); a wounded row's words say `bleeding` (a wound bleeds unbandaged) or `wounded` (any other wound) right after how many and of what (`Bramble the dog · bleeding · no pasture · trained for war`), and a bleeding row's are in the alert colour, not dim. An animal's view says which wound and what its care waits for (`fortress-screen.md` § Inspection panel). On a group, `[p] pasture` opens a picker in the actions' place, as a tame grazer's view in Look does (24 § Inspection), for every animal of it: `Pasture for 2 cows:`, `Off pasture`, then every pasture with, at the right, what its grass will feed with the row's animals on it (`Feeds 3 of 5 grazers`, in the alert colour when it is too small), the row's pasture now chosen, and `[Enter] choose  [Esc] cancel`; the list gives up rows to it when the pastures are many. `↑` `↓` move the choice, `Enter` or a click on a row moves the row's animals there, and `Esc`, `Backspace`, `[p]` again or another row chosen close it; the choice stays on its pasture while others are made or removed, and an animal that has died, been sold or gone wild since is left out, the picker closing with the last of them; a row that does not graze is refused on the status row as `AssignPasture` refuses it. The move says so on the status row: "2 cows to Pasture #1.", "2 cows off the pasture.", or, in the alert colour when the grazers the pasture will then hold are more than its grass feeds, "2 cows to Pasture #1: it feeds 0 of 6 grazers." (08 § Player-facing behavior); slaughter, assign, name and train act on its first animal, which a slaughter mark or a name takes out of the group to a row of its own; training says so in the status row, "1 of 12 dogs will be trained for war." (of a row of one, "Bramble will be trained for war."). The Wild tab has a row per species, in the order they were first seen, with its count (`cave crab ×6`; a name too long is cut before the count, `glow beet» ×6`; `Where` and `Doing` are as wide as their longest, 9 and 6 cells at least, and the name has the rest), of the wild animals the map draws (on a discovered tile; one on a tile not yet discovered is in neither the row's count nor the tab's, so `[2] Wild (11)` and Units › All's `11 wild` agree), `Hunt` (`yes` or `no`, from 09; for a species that fights back `no`, `fit` or `any`), `Where` one of them is and what it is doing. That one is the first of them attacking a dwarf or a tame animal, else the first hunting one, else the first. `Doing` is `attacking` or `hunting` for a beast after the fortress, else its state, `graze`, `sleep`, `flee` (its `hunt` and `attack` are of other game), or `down` while it is unconscious, as the Military panel says of a soldier; Units' `unconscious` does not fit the column's nine cells. `Where` is its distance in tiles from the hearth (from the wagon while there is no hearth) and the compass point it lies toward, north up the map, then the levels it lies above (`↑`) or below (`↓`) them: `31 SW`, `12 N ↓3`, `here`. A click on a Wild row, or `Enter`, chooses it and centres the view on its animal, on its level, as a click on a dwarf in a list chooses the dwarf; the keys under the list say so, `[h] hunt toggle  [Enter] go to it`. A tab with no rows says so in one dim line under its header, wrapped as it needs: "No tame animals. Buy them from a caravan, or build a kennel, then cage wild ones and tame them." (`ui.animals.empty_tame`) or "No wild animals seen yet." (`ui.animals.empty_wild`); its actions, with no row to act on, are dim words, with no key caps and no clicks. `[n]`'s name field begins with the animal's own name, or empty (T-1677). While the hall has no bow and no crossbow the Wild tab's Hunt column says `bow?` for a kind that is hunted, and a line under the list why: "Nobody hunts: the hall has no bow and no crossbow."

*What fights back* (09 § Hunting). `[h]` on a species that fights back goes from `no` to `fit` to `any` and back to `no`. While it is selected the line under the list, over up to seven rows, says who goes. `no`: "A boar fights back. With its hunt on, only fit hunters go: crossbow or bow level 4." `fit`: "A boar fights back. Only fit hunters go, crossbow or bow level 4, and only when it is alone." and then who that is, the best shot first, three by name: "Now: Norna Wolfpick, Orm Ashbrow, Solveig Amberdelve and 2 more."; "Nobody yet: the best has 0. Deer and hares teach it."; or "Nobody has Hunting on: Labors [l]." `any`: "A boar fights back. Any hunter goes after it, and the unskilled may be killed."

The Tame tab offers a clickable `[t] train` row below the existing actions, visible at the normal sidebar width. It opens War/Hunting; arrows select and Enter submits, or click a choice: the row's first animal goes to training ("1 of 12 dogs will be trained for war."). With more than one animal in the row a last line reads `[Shift+Enter] train all 12`: `Shift+Enter` or a click gives one `TrainAnimal` for each ("12 dogs will be trained for war."), and they are trained as the trainers have time. Esc or its Cancel button returns to the list. The Trained column shows training while a job exists, including retraining an animal that already has a role, otherwise war, hunting or blank. With no selected tame animal, or a non-trainable species, the normal message path explains the refusal. All panel letters keep their usual behavior inside both choice rows; Help lists this action and its controls.

`[d] to the depot` puts every animal of the row up for sale that is nobody's own, and pressed again takes the mark off them (`SellAnimal`; 08 § Cages, *Sold*). The status row says what comes of it: "3 dogs for sale: to the depot in cages when merchants come. 2 stay: somebody's own. 1 cage short: [o] orders more.", in the alert colour when cages are short; with merchants here "3 dogs for sale: to the depot in cages."; and "3 dogs not for sale any more."

The clickable `[c] cap` action opens an inline number field for the selected species. Digits replace its initial value and then append; Backspace removes the last digit. `+`/`-` step by one, or ten with Shift, clamped to 0–100 without wrapping. Enter or Set sends `SetBreedingCap`; Esc or Cancel discards the edit. The field's minus and plus controls are clickable. Letters still open panels, cancelling the cap edit when leaving Animals; the editor never changes game speed or tabs with its numeric keys. Help lists its controls. Above the actions the selected species' cap reads "Breeding cap: 12"; for a grazer, while the pastures have no room for young (08 § Breeding, the pastures' room), the line under it says so in the alert colour, over up to two rows: "Breeding stopped: 9 grazers; pastures feed 9 at full grass", with young on the way "Breeding stopped: 8 grazers and 1 unborn; pastures feed 9 at full grass", and with no pasture "Breeding stopped: no pasture feeds the grazers".

*Who it goes with.* `[a]` opens a list in the place of the actions, "Who gets the dog?": `Nobody`, then the hall's dwarves as Units has them, for a war dog the soldiers before the others; at the right, dim, `soldier` and the animals a dwarf has already. The cursor stands on who has it. `↑` `↓` and `PageUp` `PageDown` move, `Enter` or a click gives the row's first animal to the one chosen (`AssignAnimal`), `[a]` again, `Backspace` or `Esc` closes it.

`[p]` opens the pasture picker for the selected row's animals; after a choice the highlight stays on those animals wherever the list sorts their row now, until another row is chosen (`↑` `↓`, a click, or a tab).

*Bestiary* (08 § Bestiary):

```
│ Animals         Temper      Seen    │
│ ▶ wolf          aggressive  Y1      │
│ b boar          territorial Y1      │
│ d deer          timid       -       │
│ Great beasts    Stays       Came    │
│ G hill giant    3 days      Y3      │
│ B iron boar     2 days      -       │
│ ─────────────────────────────────── │
│ hill giant · stays 3 days           │
│ It takes food, drink and animals    │
│ left under the sky.                 │
│ Leaves if nobody fights it.         │
│ Leaves, if killed: a giant tooth,   │
│ what it carried.                    │
│ Autumn, Y3: driven off. It took     │
│ 1 goat.                             │
│ ─────────────────────────────────── │
│ [Enter] go to it                    │
```

Up to three blocks: Animals, the surface kinds, aggressive first, then territorial, then the rest, each A to Z, and after them the vermin seen; Below, the kinds of the caverns broken into; Great beasts, those the region can send (18), left out in a region none comes to. A row is the kind's glyph or picture, its name, its temper and the year it was first seen, a dash before that; a great beast's its stay ("3 days", "3 nights") and the year it last came. A kind not seen yet is dim, but a great beast's stay is not. A temper is in the bad colour when aggressive and in the alert colour when territorial. The arrows pass over the heads; the list scrolls with a scrollbar.

Under a rule, the entry of the chosen row. An animal's: "wolf · aggressive"; its habit's line (08 § Habits), or, with no habit, a line by its temper ("Attacks dwarves on sight."); "Not seen yet.", or "First seen 4 Spring, Y1. Killed 2, caged 1."; from the first sight, what it is beside a wolf: its size, the hardest of its bites, its armour and how soon it flees, each from the species' own row; and, once one has been butchered, milked, shorn or has laid, "Gives 6 meat, 1 hide, 4 bone, 2 fat, a skull. Alive: milk." ("Gives nothing." from the first sight for a kind that gives nothing). A great beast's: what it takes and that it leaves if nobody fights it; once one has been warned of, what keeps it off or sends it home and what it leaves if killed; then its last three visits, the newest first, each by its end and what it took. `Enter`, or a second click on a row, centres on the nearest of the kind that the map shows, by the hearth or the wagon.

## Threats (t)

```
│ Threats                        [x]  │
│ Peril 2                             │
│ Renown 48: goods 30, trade 6,       │
│ people 12                           │
│ Active: none                        │
│ Coming: a horde of goblins from the │
│   north, tomorrow.                  │
│ Goblin raids from Spring, Y2        │
│ Breakers: picklocks from Spring,    │
│   Y3; rams from Spring, Y4; sappers │
│   and powder crews from Spring, Y5; │
│   rockgnaws from Spring, Y6.        │
│ Ambushes from Autumn, Y1            │
│ Bandits from Autumn, Y1             │
│ Thieves: frequent                   │
│ Great beasts: about 1 in 3 years    │
│   hill giant, iron boar             │
│ ── Wildlife ────────────────────── │
│ bear ×1  near the hall              │
│ wolf ×3  far                        │
│ ── Caverns ─────────────────────── │
│ 1: open at (84,73,z22)              │
│    4 monsters, 1 can reach the halls│
│    Goes on: 2 floors at (70,24,z17).│
│    Across the water: 3 cave         │
│    crawlers.                        │
│ 2: sealed, its floor some 7 levels  │
│ under the last                      │
│ ── Sealed vaults ───────────────── │
│ (31,40,z12): a treasure vault,      │
│   opened                            │
│ (47,71,z8): a king's tomb, sealed   │
│   its carving names a weapon, cut   │
│   by a master's hand                │
│ (62,18,z9): its carving unread      │
│ An engraver of skill 3 beside the   │
│ wardstone reads what a vault holds. │
│ ── The Deep ────────────────────── │
│ Pressure ▓▓▓▓▓▓░░░░ 60 / 150        │
│   (level 1)                         │
│ "The Deep stirs. Something has      │
│  noticed the pale metal being       │
│  taken."                            │
│ 3 hollow crawlers at the vein       │
```

When its lines do not fit (a short window, or the panel cut above the corner boxes in graphics mode, 24 § Fortress screen layout), the panel scrolls as a whole: its last column is a scrollbar as a list's is (a press on the track jumps there, a drag follows the pointer), and `↑` `↓` scroll a line, `PageUp` `PageDown` a page less one line, and the wheel over the panel three lines a notch. In graphics mode a raider's portrait half out of view shows as its glyph, with no picture. While every line fits, the arrows pan the map as with no panel.

When nothing is known of a raid but that the ravens gather for one (08 § Habits, `signal`), a line in the alert colour stands in the Coming lines' place: "Ravens gather at the edge of the map. They know when a battle is near." It goes when a party is warned of or stands on the map, and when the day the ravens knew of is past.

Under the Coming lines the fortress's spent traps have theirs (19 § Player-facing behavior): "5 cage traps to the west are spent: no empty cage."

Under the Coming line of a party whose captain carries an artifact (18 § Artifacts in captains' hands), two cells in and in `artifact_gold`, "Their captain carries Mirebrow, an iron mace.", and four cells in each sentence of what it does, in plain text; under an active party's makeup and portraits, while the captain stands and is in view, the same with "The captain carries …". The Coming line lists the parties announced and not yet come, and after them the revenant (18 § The revenant) from the sunrise he is warned of until he has risen: "Coming: Hrolf Notchbrow, tomorrow night, on the old field.", then "tonight".

A raid with an aim of its own (18 § What an old hall is worth) says so at the end of its Coming line, "They mean to lie on the Hillfolk road." or "Their captain means to call out Gunnar Stonebrook.", and a click there goes to the place; under its Active line, in the alert colour, what it is there for and for how long: "They lie on the Hillfolk road for its caravan, 4 days more, and do not come to the hall.", "Skulk Miregrub calls out Gunnar Stonebrook, alone. They hold their hands for 14 hours more, unless one of ours strikes." Of a dwarf who is called, both lines go on, until the two are at blows, when he holds a weapon he is worse with by five levels or more than with his best: "Gunnar holds a warhammer (hammer 3) and is better with the sword (20): [m] [w] sets the squad's." Under a call stands the button `[s] Send Gunnar out alone`, and once he is sent `[s] Call Gunnar back`, until they are at blows; for a dwarf in no squad the line says that he cannot be sent. The Military panel counts him as "1 going out alone".

Under the peril line, the renown line wraps to say renown and what it is made of, in whole points (18 § Renown): "Renown 48: goods 30, trade 6, people 12", and ", deeds 10" after them once a deed has earned renown. Where the goblins owe the hall a raid for a camp of theirs, or keep away because one is taken (18 § The answer), a line each says so: "Owed for Ash's Knuckle: one goblin raid, not before Day 23 of Summer.", in the alert colour; "Ash's Knuckle is taken. No goblin raid comes before Day 1 of Winter." So does one after a siege (18 § Schedule, After a siege): "The siege is over. No goblin raid comes before Day 4 of Summer. An ambush, thieves or bandits still may."; of the two only the longer. A raid that comes for a camp has that after its line. A line each says whom of the far dead the hall owes and what they want (18 § What a grave wants back), in the alert colour before he comes, while he walks the hall, and by day between his nights, with the place where he lies in the ground. Under it, a dim line wraps to say what renown does to the schedule (18 § Schedule peril, § Player-facing behavior): "Wealth and population draw attention: at renown 60, the goblins come as at peril 3." before a step, "Wealth and population have drawn the goblins: they come as at peril 3, and at renown 120 as at peril 4." after one, the plain "Wealth and population draw attention." where renown cannot move the schedule, and "A quiet region: no armed party comes here, whatever the hall is worth." in a region of peril 0; where the goblins owe such a hall a raid, that line says both and stands in place of the "Owed for" lines, in the alert colour: "A quiet region: no armed party comes here but the one we have called upon ourselves: one goblin raid for Ash's Knuckle, not before Day 23 of Summer." The schedule preview lists raids, then sieges, then the breakers, then ambushes, then bandits, each once it is possible at the schedule peril ("Sieges from Spring, Y4"), and thieves always. Bandits have no row while the Hillfolk's reputation is `BANDIT_REPUTATION_LIMIT` (18) or more, since none come then. The breakers' row (18 § Siege breakers, § Player-facing behavior; 18's `threats.breakerPreview()`) names when each breaker role can first come, from the year before it can, soonest first, the roles of one date together, with a role's renown floor beside it while the fortress's renown is below it, and wraps under itself with a two-cell indent: "Breakers: picklocks from Spring, Y3; rams from Spring, Y4; sappers and powder crews (renown 25) from Spring, Y5; rockgnaws (renown 30) from Spring, Y6." It is absent where no breaker can come. Under it, two cells in, while it names sappers and a room of the hall lies in soil (18 § A hall in soil): "In soil: Farm plot #1, Stockpile #1 and Barracks #1.", wrapped, the room with the most tiles beside soil first, `SOIL_ROOMS_NAMED` of them and the rest counted ("and 3 more").

Under the line of a party shut in on its way home (18 § Party AI, Shut in) are lines of its own: how it is with it ("3 raiders shut in with us at the north door (oak) for 2 days, with nothing to eat.", "Shut in, and breaking down the north door (oak): 40%."), and, while its offer stands, the offer ("They offer all they took, and their arms, if we open.", "No answer is a no.") and the two answers, `[y] let them go` and `[x] let them starve`, by key or click. After a yes: "We said yes. Open the north door (oak) within 24 hours, and they lay it all down and go.", with `[x] take our word back`. `[Enter]` on the offer's line in the log, and a click on it, opens this panel.

Under the bandits' line, and under an Active line of bandits or a thief, a dim line says who they are (T-1794): "Hillfolk turned robber. Their people would rather have them caged than killed.", "A snatcher is a thief. It takes the dearest thing that lies outside, or a small animal, but no children. It comes in only if it finds nothing there."

The Great beasts line stands under the thieves' in every region, in the text colour (18 § Player-facing behavior), and two cells in under it, dim, the beasts the region can send, unless its words say that none comes. A beast warned of has a block in the Coming section, after the warned parties: "Coming in 3 days: a hill giant, from the south." in the alert colour, and two cells in what it takes and what keeps it off or sends it home (the bestiary's words), in the text colour, and that it leaves if nobody fights it, in the good colour. One on the map is an Active line with the same two and when it leaves two cells under it, in the good colour, or, once struck, "It was struck. It leaves in 2 days, or when it is hurt enough." in the text colour. One that hides has the line "Active: black hound, somewhere in the dark", in the bad colour, with no picture and no click, for as long as nobody has spotted it. By day, while it is away, the line is "Active: black hound, gone until dusk". A beast robbed in its lair has a line that it is angry and will come. A beast that comes by night is told in nights: "It leaves after 2 more nights." While the black hound is on the map a line says whether its dwarf is behind a shut door now, "Ketil Ironvein is behind a shut door now." in the good colour, or "No shut door is between it and Ketil Ironvein now." in the alert colour.

In a region of peril 0 the line on what renown does is in the text colour, not dim, and the schedule preview is two rows: "Thieves: one, now and then." and "Great beasts: none come to a quiet region.".

The Sealed vaults section shows once a vault's wardstone has been seen (03 § Sealed vaults): a row a vault found, in the order generation laid them, at the tile first seen, "(31,40,z12): its carving unread" (dim) until an engraver of skill 3 has read its carving or it is opened, then its kind, "a treasure vault, sealed" or "… opened", wrapped under itself; under a sealed one, dim, what its carving names of the artifact in it; a click on a row centres the view on its tile. While a vault's kind is unknown a dim line wraps under the rows: "An engraver of skill 3 beside the wardstone reads what a vault holds. Only a deepsilver pick or a blast opens one."

The Deep section shows once deepsilver has been found (18 § Player-facing behavior). Its pressure line ("Pressure ▓▓▓▓▓▓░░░░ 60 / 150 (level 1)") and the Deep's quote for its level wrap rather than cut. Under them, the Hollow-born on the map are named by species as the Active line names hostiles (one hiding and not yet spotted is left out), in the bad colour: "3 hollow crawlers at the vein" while every one stands within `HOLLOW_AT_VEIN_RADIUS` of the emergence base (18's `threats.emergenceBase()`, on its level or two above or below), else "… in the halls"; a click centres on the first. Where no way is open to them (18 § The Deep, Behind a shut door) a line for each door follows, two cells in and in the alert colour: "They make for the south door (granite).", "They are breaking the south door (granite): 40% broken. It holds for about 14 hours more." (at the pace of those in view that strike it now), "The south door (oak) holds them: their kind breaks no doors.", or "They find no way in. Rock, walls, locked hatches, raised bridges and closed floodgates hold them." A breached cavern's row counts that cavern's own monsters, never the Hollow-born.

The Wildlife section lists one row per dangerous species on the map (08 § Registrations) with its count and "near the hall" when one of them is within `NEAR_DWARF_RADIUS` of a dwarf on its level, else "far"; it is absent when none is on the map. With a row there, "Active: none" reads "Active: wildlife" (a hostile creature in view still reads as the hostiles it names).

A hostile in view that is no raiding party's and cannot walk to the fortress (18's reach rule, as the cavern line counts "none can reach the fortress") is not on the Active line and not in the status bar's `!n`: under the Active line a dim line names such hostiles the same way, "10 cave crawlers (no way in)", and a click on it centres the view on the first. A dig that opens a way to them counts them again at once. With no party in view, a hostile creature in view makes the Active line name what is there, by species in the order first seen ("Active: 3 cave crabs", "Active: 2 goblin warriors and a blind stalker"; three kinds and then "and 2 more"), wrapped under itself; a click on it centres the view on the first. A party in view has a line of its own, wrapped under itself: the party named as the log names it ("goblin raid", "goblin siege", "bandit raid", "ambush", "thief", "restless dead"), its members still on the map (alive and not in a cage; "7 of 10" when some are gone, the count alone when none is; a member the map hides, stealthed and not yet spotted, is in neither number, so a thief pair with one spotted reads "thief, 1, coming"), and what it is doing, in words: `approach` "coming", `engage` "attacking", `loiter` "waiting", or "waiting with loot" while a member on the map holds some of its loot, `retreat` "leaving". "Active: goblin raid, 7 of 10, attacking", "Active: bandit raid, 4, waiting with loot", "Active: goblin siege, 18 of 22, leaving". The party's morale in words is on the line under it ("  Morale: wavering") until it retreats. A click on a party's line centres on its leader, or on its first member still on the map, whichever first the map shows. Under a party's line, before its morale, a row says what the party is made of, by species, counted, the kinds with the most members first (kinds of as many in the creature table's order), each named without the party's civilization: "  6 warriors, 3 archers, 2 trollkin, a captain, a hexer". It counts the members the party's line counts, on the map and shown, so a hidden member is not in it, and it wraps under itself with a two-cell indent. A party with a bone-caller in view has two rows more under that, in the alarm colour (18 § Player-facing behavior): "  Bone-caller: can raise 3 more. 1 risen stands." and "  Bodies in the open: 7". Under the Active lines, each party a warning announced is listed in the alert colour until it arrives (18's `threats.coming()`), wrapped: "Coming: a horde of goblins from the north, tomorrow.", "Coming: a goblin siege, a horde, from the east, in 2 days." (a raid by its size band, "a few goblins", "a band of goblins", "a horde of goblins"; a siege with it, "a few", "a band", "a horde"; today, tomorrow, in n days).

## Our raids (r)

```
│ Our raids                      [x]  │
│ ○ Our raid on Cinder Hole           │
│   The Iron Shields (6) and 2 mules  │
│   storm; turn back when a third     │
│   are down                          │
│ ▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │
│ 26 Spring     there       19 Summer │
│ Home by 19 Summer, in 15 days.      │
│ Nothing can be sent after them. If  │
│ it goes well, a runner comes two    │
│ days sooner.                        │
│                                     │
│ ── Places ───────────────────────── │
│ We lack: brimstone (for Tova's      │
│ staff), clay                        │
│                                     │
│ ○ Salt Hollow     brimstone 5 days S│
│   beast cave: a band of wolves      │
│   Said to hold horns and brimstone. │
│   [Enter] send  [s] send scouts     │
│ ○ a cave                  7 days E  │
│                                     │
│ [↑↓] choose  [w] far map            │
│                                     │
│ ── How the last ones went ───────── │
│ ○ Our raid on Salt Hollow           │
│   won: 6 of 6 came home     9 Spring│
```

Once they are past their day the line reads "They should have been home by 19 Spring. They are 3 days late.", in the alert colour. What the runner said is by how it went: "the place is taken", "they were in there and out again", or "nobody was there"; then how many are hurt and how many dead, or that nobody is hurt.

One page in four parts, each left out while it has nothing to say; with nobody out the places have no heading. It scrolls as a whole, as Threats does, and follows the chosen place.

- **Who is out** (27 `current()`). What it is and where, who is with it, its orders. While it musters or walks to the edge: how many have come in all, how many of them are gone again, who is missing and why, that it can still be called off, and `[c]`, which submits `CancelSortie`. Once it has left: a bar from the day it left to the day it is due, both dates and the days still to go, and that nothing can be sent after it. Then, as they come: the runner's word with the hurt and the dead, that they are late, that they wait in the hills for a battle at the hall to end, with `[c]`, which asks `c_call_in` and submits `CallInSortie` (the view goes to where they step on), that they are back on the map. In graphics mode the place's mark and the portraits of the party.
- **Held** (27 § The taken), while a people has one of the hall's: his portrait, where he is and since when, then what can be done: the price asked and what the hall has of it, in the alert colour while it falls short. Each has his own line to click: "pay for Arne Coalhand" (`PayRansom`), or "4 linen cloth short." with "order 4 linen cloth", which opens Add order on what makes it, where a workshop makes it (of several ways, the first the store has the makings of), for as many batches as are short and of that material. `↑` goes from the first place to the held, a click on one chooses him while he is held, and his place is then the one `Enter`, `[s]` and `[w]` mean. `[p]` and `[o]` stand in the lines of the one they act for: the chosen one, or with none chosen the first asked for that the hall can pay for, else the first asked for. `[p]` where the price is short says so in the status row; that no word has come yet; or that goblins sell nobody. Last how many days the hall will still hope, or, once he is on his way, the day he is due.
- **Places** (27 § What the hall knows), the nearest first, a line each: the mark, the name, the days and the way. Over them, what the hall lacks: what its open ideas are short of and for whom (10 § Inspiration), then the rare goods it has none of (27 § What the hall lacks), five at most, then what its site lacks. What the traders told of a place for stands first among its goods. A place said to hold one of them names it in its line, in the good colour. The chosen place is opened: its kind and when it was scouted, who holds it ("nobody while it is here" for the lair of a beast at the hall), for one the hall has emptied "Nobody is there now. Goblins may come back from autumn.", what lies there ("Nothing is left there.", or "Nothing else is left there." over what is ours and wanted back), and `[Enter] send  [s] send scouts`, or that it is too far to walk. With none heard of: "The hall has heard of no far place yet. Traders talk of them while they are at the depot."
- **The grudge book** (27 § The grudge book), once it has a line: its three newest open lines, each under its date and the mark of the place that has the thing, and how many older ones there are. The chosen place's own part names what of ours lies there, and a place in the list that has a line against it says "owes us". `↑` `↓` go on from the last place to the lines; a chosen line shows the way to its place, `Enter` and `[s]` send there, and `[w]` opens the far map on it. `[g]`, or its button, turns to the book on a page of its own: `GRUDGE_PANEL_LINES` (20) lines, the open ones first, then the closed ones dim with the day they were struck, and how many small things were lost that no line names. With every line struck: "Every line is struck. The pen is kept sharp."
- **How the last ones went**: the last three the hall has been told of, the newest first, each with its day, its outcome, how many came home, what they brought and its worth. A click on one, or `[t]` for the last, opens its tale (`menus-and-world.md` § A tale).

`[w]` opens the far map on the chosen place, `Enter` and `[s]` the send screen (both `menus-and-world.md`). The keys are § Our raids panel of `ui-keymap-and-screens.md`; its icon is the footprints. The words of a raid are `src/ui/sorties/words.ts`, of the grudge book `grudge-words.ts`, of what the hall lacks `wants.ts`, of a place `src/ui/place-lines.ts`.

## Civilizations (c)

```
│ Civilizations                  [x]  │
│ Mountainhome  rep +12  spring       │
│ Hillfolk      rep  +4  here!        │
│ Wildwood      rep  −6  autumn       │
│ Goblins       (raiders)             │
│ ── Hillfolk ────────────────────── │
│ Trade and gifts raise reputation;   │
│   at 5: now and then old work to    │
│   sell.                             │
│ Last brought: cheese, wool cloth,   │
│  seeds, 2 sheep                     │
│ Requests [+]                        │
│ ▶ bar: iron                    high │
│   seed: dimcap               medium │
│   wool cloth                    low │
│ Reputation log                      │
│  +3 trade (Summer 1) · −2 wood…     │
│ [d] depot  [t] trade now        │
```

The panel opens on the civilization whose caravan is here, or else on the one it was left on.

The reputation log lists the civilization's changes newest first, as many as fit above the footer, each with its reason in words and its date as the log writes it: `-50 caravan member killed (Sp 3)`, `+3 a year passed (Sp 1)`, `+3 trade (Su 2)`, `-2 offered wood`, `no depot`, `gift`, `bandit killed`, `bandit caged`, `caravan lost`; a reason with no words reads `other`. The changes of one reason on one day fold into one line, in the newest one's place, with their total, their count and the newest one's date: ten wooden items offered on one day read `-20 offered wood ×10 (Au 3)`. The saved history keeps every change; only the panel folds. A standing and each change read as whole numbers, rounded (`rep +2`, `+1 gift`); the sim keeps the fraction (20 § Reputation effects).

Under the request rows a dim line, at most three rows, says roughly what the chosen request costs (20 § Requests, `requestEstimate`): "anvil: about 270 ☼.", for a lot "bar: iron: about 90 ☼ for 5."; when that is more than the fortress can afford (`trade.affordable()`, its trade of the last year), it goes on "More than our 255 ☼ of trade this year: one lot comes." It is not drawn while the editor is open. A good that is on no list of theirs never comes, however long the request stands (powder kegs, from anyone): the line then says so in the bad colour, "powder keg: no Hillfolk caravan brings it.", under the chosen request, and in the editor under the good it would add (`everBrings`; a good that hangs on the site, the Hillfolk's honey and camels, is not said to be off the list). Under a grazer, in the same places, it says when it would starve: "A mule lives on grass, and ours lies under snow: it would starve before the thaw." ([`trade-session.md`](trade-session.md)).

Under the civilization's header (and the caravan's line below) a dim line, at most four rows, says what raises its regard and what the next band opens (20 § Reputation effects): "Trade and gifts raise reputation; at 50: horses, fine meals, no more bandits."; with every band open it reads "They keep nothing back from us." (`ui.trade.regard.*`, `ui.trade.band.*`). Under it, dim, what they pay more for than others do (`caravan-goods.md` § Preferences): "They pay well for cut gems, cloth, clothes and caged beasts. They dislike wood." (`ui.civ.pays.<civ>`).

Under the civilization's header, while its caravan waits at the map's edge for a depot it can reach (20 § Movement step 2), a line says where and how long it waits: "Waiting at the north edge for a trade depot: leaves in 3 days." (`ui.civ.waiting`, wrapped as below). While it has lost its depot and found no other (step 4) the line is "Their depot is gone: waiting for another they can reach, leaves in 2 days." (`ui.civ.depotless`), and shut out of one that stands (step 3) "The way to the depot is shut: waiting outside, leaves in 5 days." (`ui.civ.shut_out`); `[t] trade` says the like. Otherwise, while its caravan is here and a trade request waits, the depot's waiting line (§ Depot) says who the trade waits for and why, wrapped over at most `DEPOT_WARNING_ROWS` rows.

"Last brought" names the goods of the civilization's last caravan, each kind once by its name and with its count when it came more than once ("leather ×4, goat, dung ×3"); an animal is named by its species. The goods wrap over at most `CIV_BROUGHT_ROWS` rows. A people whose caravan is here has "here!" in the place of its season.

Depot panel (from a selected depot): items at the depot with values, `1` to `9` send a kind of goods (§ Depot), `[m] move` opens the stocks tree in selection mode, `[t] trade` (enabled when a caravan is present). In selection mode `Space` or `Enter` marks the eligible stacks under the tree row, `[t]` submits one `MoveToDepot` command for everything marked, and `Esc` discards the selection. Where two cells a level would leave a deep row fewer than 8 cells for its name beside its box, count and value, the list steps in by one cell a level. A category's row leaves its rot behind unless it lies under `refuse` itself: refuse (rotten food, corpses, skeletons, parts) and any stack that has begun to rot (stale, which would rot at the depot) are not marked. A type's row, a row of like stacks and a stack's row name their goods and mark them whatever their state. What a dwarf wears or carries is never marked, and the status line says how much of the row that is: "None picked, 108 carried: what dwarves wear or carry cannot go to the depot." A category's row also leaves behind the parts of works: the furniture that no piece of furniture is built of, and some workshop, trap or other building is (an anvil, a mechanism, a floodgate, a spike). The status line names them, at the pick and again after `[t]`: "Kept 1 anvil and 5 mechanisms, which workshops and traps are made of. Their own row sends them." A row over the rows of like stacks (a category, or a type's row such as `seed`) also keeps back the seeds a farm plot is set to sow (07 § Farm plots): for each such species, its stacks under the row stay, whole and in ascending id, until the seeds of it that stay in the fortress (those not at the depot already, nor marked) reach its next sowing, one seed for each tile of the plots that sow it then (the next sowing as the trade screen reckons it, `trade-session.md`); a row of like stacks or a stack's row names its seeds and marks them all. The selection line counts the units marked and, when a category left rot behind or kept seeds or parts, their units: `[t] move 152 (12 rotten left)`, `[t] move 140 (12 rotten left, 14 seeds kept)`, `[t] move 9 (6 parts kept)`. Over it stands `[Space] pick  [Esc] back`, each a button of its own: a click on the one marks the cursor's row, on the other discards the selection, and only the line of `[t]` sends the goods. A selection line cut by the panel's width is whole in its tooltip. A stack marked and since used up, forbidden, taken by a dwarf for his own or carried to the depot is no longer counted, nor sent; when none is left, or the depot itself is gone, `[t]` sends nothing and the status line says so. After `[t]` the status line also names the seeds kept: "Kept 14 turnip seeds for Farm plot #1." Each row shows its pick in a box after its name: `■` when everything under it that may go is picked, `▪` when some is, `□` when none is; in graphics mode a row with any pick is ticked. A click on a row puts the cursor on it (and leaves the filter field, so `Space` picks that row); a click on its box picks it as `Space` does. Under a filter a row counts, and its pick takes, only the stacks of its matching rows: with `/willow`, `wood 10` over the 10 willow logs, and `Space` on it marks those 10, not the 61 logs. Leaving the filter field with `Enter` or `Esc` keeps the cursor where it is; changing the text puts it on the first row. After `[t]` the status line says what went: "33 goods marked for Trade depot #1." Each request is a row of its item and, when it names one, its material (`bar: iron`, `seed: dimcap`; a material that already says the item is the whole name, `wool cloth`), an animal by its species (`cow`), with its priority as a word at the right: `high` (3), `medium` (2), `low` (1). Two requests of one item and material are one row, at the higher priority, and the panel's next change sends them as one. The requests editor lists the goods of the content registry (the UI never invents an id): the selected civilization's own goods first, each item or animal of its list (20 § Requests) once, in the list's order, then every other item in registry order, and it opens on the first. `/` or a click on its `/filter` field focuses a filter, as in Jobs and Stocks: while it has focus letters are text, `Backspace` deletes and `Enter` or `Esc` finishes typing without closing the editor; only the goods whose name or its plural holds every word of the text, in any order and ignoring case, or whose category in Stocks a word is that names no item, are listed (`bar` leaves `bar` and `barrel`, `oak log` leaves `log: oak`, `food` all that is eaten), and after them those the civilization brings in a material whose name contains it, offered in such a material alone (`yew` leaves `log: yew` and `bow: yew`), each change chooses the first of them, the title reads `Civilizations · 2 of 167 · filter: bar`, a filter that matches nothing reads `Add: no good matches the filter` and adds nothing, and the text is cleared when the editor opens again or the panel closes. `↑` `↓` choose the item, `←` `→` its material, from any (`Add: bar: any`) through each material the selected civilization's list (20 § Requests) brings it in, never a never-sold one, and `Enter` adds it at `low`; a request of an item and material already asked for is not added again. The keys of the request rows (`[←→]` pick, `[p]`, `[x]`) are not shown while the editor is open, for `←` `→` are the material there. It submits only on `Enter`. `Esc` closes the editor and leaves the panel open; `[d]` and `[t]` keep their panel meaning there, closing the editor and opening the depot or the trade; and the editor closes with the panel, so the panel opens again on its list of peoples. An item the civilizations never sell (20 § Never sold) is refused on `Enter` with the status line "The {civ} do not trade in that." (`ui.trade.not_traded`), and nothing is submitted.

## Population (p)

```
│ Population                     [x]  │
│ 23 dwarves (2 children)             │
│ Cap [-] 80 [+]                      │
│ Hall spirit: Content (71)           │
│ Next evaluation: Autumn             │
│ Eligible: yes                       │
│ Last wave: 6 in Summer, Year 2      │
│ Waves so far: 3                     │
```

While somebody of the hall is away, a dim line under the portraits says how many: `Not at home: 3`. The portraits and ages above are of those at home.

While a wave waits on the road (`immigration.waiting()`, 21 § Arrival) a line above the eligibility line says so: "12 newcomers wait on the road until the goblins have gone." (`ui.population.waiting`), or, with no way in, "12 newcomers wait outside: nothing leads from the edge of the map to your hall." (`ui.population.shut_out`). The eligibility line answers for the evaluation to come (`immigration.eligibility()`, 21 § Reader), the one the line above names: before Year 1's guaranteed summer and autumn waves it reads `Eligible: yes · the cousins are coming` (`ui.population.eligible_guaranteed`), or `Immigration paused by cap` when the cap holds them back. A hall below a founding party (`KIN_POPULATION`, 21 § Evaluation), which calls its kin whatever its spirit, reads `Eligible: yes · below 7 dwarves, kin come whatever the spirit` (`ui.population.eligible_kin`) when nothing else holds the wave back, so the player who has lost most of the hall sees that help is coming and why (play-test 32: the bare `Eligible: yes` at a spirit of Fine (42), below the line that keeps a whole hall's wave back, read as a mistake). It wraps under itself, indented two cells, when the reason does not fit ("Eligible: no · hall spirit below" / "55"), as does the last skip. The last skip names its reason in words (`ui.population.skip.<code>`): `Last skip: no one set out` (the season's roll), `hall spirit below 55` (the bar, `IMMIGRATION_SPIRIT_MIN`), `population cap reached`, `winter pass closed`, `raiders were on the map`; a code with no row shows as it is. The hall spirit's figure is rounded down, so a spirit just short of the bar reads 54, not 55. When the hall's spirit is one of the reasons for no wave and any of the dead linger (10 § The lingering), a line below says so and names them: "They have heard who still walks here: Baldr Grimfoot and 3 more." (`ui.population.dead_walk`; both names of two).

While the fortress's wealth is below what the evaluation to come asks (`immigration.wealthBar()`, 21 § Reader), whatever the eligibility line's reason, a line under it names the bar and the wealth Stocks shows: `Next wave asks 6,000 ☼ of wealth (now 4,100 ☼)` (`ui.population.wealth_bar`, wrapping as the eligibility line does). The last skip, when it was for wealth, carries the figures it was made with: `Last skip: wealth (4,100 of 6,000 ☼)` (`ui.population.last_skip_wealth`); without them (an older save) it reads `Last skip: wealth too low`.

Under the bar's line stand the reasons why less is asked, a line for each room that is spoken of (`Word of the Grand dining hall: 500 ☼ less`), or the great feast's (`Word of the feast: newcomers will come this spring, whatever the wealth`; while something else keeps them away, `Word of the feast: no wealth asked this spring, and a spirit of 50 will do`); and while a wave can come, `About 4 would come. The food lasts 22 days for 19.`, in the alert colour when that is under `NEWCOMERS_FOOD_DAYS` (21 § Player-facing behavior).

## Mood (e)

```
│ Mood                           [x] │
│ Hall spirit ♥ Fine (49)            │
│ Thoughts held by most              │
│  -15 My friend is dead.        ×31 │
│  +10 Had a lavish meal.        ×28 │
│  -3 I am tired.                ×12 │
│  -4 I have not sat down in      ×9 │
│     comfort for days.              │
│     Helps: a chair at a table in a │
│       dining room, or a hearth hall│
│       [b > Special]                │
│  -2 The food was stale.         ×4 │
│ Name                Tier           │
│ Ragnhild Brightvein Unhappy        │
│   -15 My friend is dead.           │
│   -3 I am tired.                   │
│   -1 I have not talked to anyone   │
│     in a while.                    │
│     Helps: a hearth hall or a      │
│       meeting area [z], where      │
│       dwarves meet and talk        │
│ Ragnhild Brimhammer Content        │
│   +10 Had a lavish meal.           │
│ ────────────────────────────────── │
│ [Enter] holders  [s] sort tier   │
```

The panel opens on a summary. Under the hall spirit, the `MOOD_SUMMARY_THOUGHTS` thoughts held by most dwarves, each with its weight and the number of dwarves who hold it (`×31`) at the right of its first row, the thought wrapping under itself, indented two cells, when it does not fit, most held first, then by the larger total weight, then by text. Under each of the first three summary rows with a negative weight whose thought says what helps, a dim line `Helps: …` (`ui.mood.helps_line`, the remedy `ui.mood.helps.<thought>`), two cells in and wrapping under itself, part of its row: `uncomfortable` "a chair at a table in a dining room, or a hearth hall [b > Special]"; `lonely` "a hearth hall or a meeting area [z], where dwarves meet and talk"; `bored` "a hearth hall to visit; fine meals"; `restless` "work: dig, chop or order goods; or a squad on Train"; `slept_outdoors` "a bed indoors: a dug hall with beds or pallets"; `slept_on_floor` "a bed or a pallet for each dwarf [b > Furniture]"; `hungry` "food they can reach; see Stocks [s]"; `thirsty` "drink they can reach; see Stocks [s]"; `unburied_dead` "a coffin [b > Furniture] in a tomb zone [z] for each body, or a memorial slab for one who is lost"; `in_miasma` "clear rotten food and corpses: miasma spreads from them; a refuse stockpile outdoors, or a dump, takes them away" (10 § Needs, § Social, comfort, joy; 14 § Burial; 13 § Rot). Another thought says nothing. Two of them say what the hall shows now (`ui/panels/mood.ts`, checked as the panel draws). While the alert is Hearth, `restless`, `bored` and `lonely` lead with the alert, since the civilians in shelter can neither work nor meet: "Helps: the Hearth alert keeps civilians in shelter: [m] [1] Calm; then work: dig, chop or order goods; or a squad on Train" (`ui.mood.helps_alert`, the usual remedy after it), or, while the hall can work behind its doors (18 § Player-facing behavior, *The hall can work*), "[m] [2] Watch, and the doors stay locked; then …" (`ui.mood.helps_alert_watch`); under Watch the civilians work, and the lines are the usual ones. `in_miasma` names the rot it comes from when some lies loose within two tiles of a dwarf who holds it, as the miasma line of the log names it (13 § Rot): "Helps: clear the rot: 4 rotten sweetroot in Farm plot #12" (`ui.mood.helps.in_miasma_from`), the summary's row by the first holder near some. A thought is counted by its text; its weight is its holders' mean, rounded to a whole number; a thought whose weight rounds to 0 for a dwarf is not counted for that dwarf, and a dwarf holding one text twice counts once, at the stronger. "No dwarf holds a thought now." when none is held.

The cursor runs over the summary's rows and then the dwarves. `Enter` on a summary row lists only the dwarves who hold that thought, its row marked `•` and the cursor on the first of them; `Enter` on the marked row, `Esc` or `Backspace` lists every dwarf again (`Esc` closes the panel only when every dwarf is listed). A click on a summary row does what `Enter` does. The listed thought stays in the summary while anyone holds it, in place of the fifth; when nobody holds it any more, the list is every dwarf again. The key row reads `[Enter] holders  [s] sort tier` on the summary, `[Enter] inspect  [Esc] all` while one thought's holders are listed, and `[Enter] inspect  [s] sort tier` otherwise.

Under the summary, each dwarf has its name and its tier on one row, and under them its three strongest thoughts (those that round to a whole point or more), one to a row, indented two cells and dim, a thought too long for its row wrapping under itself two cells further in; no thought is cut. Under the strongest of those three that is negative and says what helps, its `Helps: …` line, two cells further in. A dwarf's own line differs from the summary's in one case: a dwarf *shut in* from its food or drink (its hunger or thirst at 10's critical mark, not on its way to serve it, and the fortress storing some that a dwarf could take with none of it on the dwarf's side of the walls, `ui/shut-in.ts`) reads, under `hungry`, "Helps: a way out: food is stored but none is on this dwarf's side (a wall, a coffin or a locked door)" (`ui.mood.helps_shut_in.hunger`), and under `thirsty` the same with drink (`ui.mood.helps_shut_in.thirst`), in place of the stocks. The check runs as the panel draws, and only for a dwarf at a critical mark. The name column is as wide as the longest name listed, as far as the tier column leaves room, and a name that does not fit is shortened as the Units list shortens it ([fortress-screen.md](fortress-screen.md) § Sidebar open), its tooltip the whole name. The cursor's dwarf is inverted over all its rows, and a click selects it. `Enter` on a dwarf inspects it, as Units does; `[s]` sorts the dwarves by mood, lowest first, or back to list order, the cursor on the first dwarf.

## Log (a)

```
│ Log                            [x]  │
│ [1] All [2] Alerts [3] Combat       │
│ /filter: ____                       │
│ Su 12 ! A band of goblin raiders  █ │
│ Su 12 ☼ Wild beasts will come. Dig│ │
│       a hall into rock, put a door│ │
│       on it, click the door and   │ │
│       choose Lock on alert. Make a│ │
│       squad in [m] and arm it with│ │
│       iron spears: clubs lose to  │ │
│       boars. Order a kill when a  │ │
│       beast comes.                │ │
│ Su 11 ! The cow is starving       │ │
│ Su 10 Stockpile #2 is full ×3     │ │
│ …                                 │ │
│ [Enter] go  [v] Ketil Ironvein      │
```

`[1] All` lists every entry but the combat notes (blows and kills); `[2] Alerts` the alerts and dangers, the fortress's engagement line among them; `[3] Combat` every combat line, blows, kills, the engagement line and a dwarf's death by a creature (16 § Combat log).

Each entry starts with its day in the dim text colour: the first two letters of the season and the day of the season ("Sp 8"), with the year before them ("Y1 Sp 8") for a line of an earlier year than the present one. The dates are padded to the width of the longest one on the screen so that the texts line up. An entry wraps under its own text, never under the date column, over as many rows as it needs: the hint above is one entry of eight rows. The log never cuts an entry: one that the rows left at the foot cannot hold whole is not drawn, and the scroll brings it into view (only an entry taller than the whole list is shown from its top, its last row ending with `»`). The panel opens on the newest entry. `↑` `↓` select an entry and `PageUp` `PageDown` move a page of entries; a chosen entry is inverted over all its rows (none is until the first key or click), a click on any of its rows centres the map on its focus and marks that tile, and `Enter` or a click on the chosen entry goes there: the map centres on it, marks it and opens Look's tile list on it. `[v]` opens the view of the creature or item the entry names while it exists; the last row names what the selected entry offers (`[Enter] go there`, `[Enter] go  [v] Ketil Ironvein`, `[Enter] read the idea  [v] Brynja Coldhammer` for a line about an idea a dwarf still has, which `Enter` opens (§ Units), `[v] Ketil Ironvein` or "No place to go to."), each a button, and `Backspace` from Look's first view, or `a`, comes back to the log with its choice and filter (24 § Announcements and the log). When the entries do not all fit, the last column is a scrollbar over the entries. The log strip at the bottom of the fortress screen shows no dates.

`/` or a click on the `/filter` field focuses it; while it has focus letters, digits and `Space` are text, `Backspace` deletes, and `Enter` or `Esc` finishes typing without closing the panel, as in Jobs and Stocks. The list keeps the entries of the chosen tab whose text, as the panel shows it (with the `!` prefix and the `×n` count), contains the typed text, ignoring case; the title reads `Log · 2 of 41 · filter: wolf`, counting the tab's entries. Each change to the text selects the newest matching entry, unmarked. With no match the list reads "No entry matches the filter." The text is cleared when the panel closes.

## Overlays (f)

```
│ Overlays                       [x]  │
│ [■] designations  [□] priority digits│
│ [■] zones         [□] fluid levels  │
│ [□] temperature   [□] jobs          │
│ [■] squad stations                  │
│ [□] stockpile usage  [□] light      │
│ Debug: [□] connectivity [□] paths   │
│        [□] chunks                   │
```

The panel lists the overlays the compositor draws, in the order of 23 § Compositor step 8, with the debug overlays under the `Debug:` label. `↑` and `↓` move the selection and `Enter` toggles the selected overlay; a click toggles too. In graphics mode each overlay's icon stands before its row and its box is a switch (24 § Graphical interface › Marks).

## Help (?)

Four tabs: `Keys` (first **Mouse**, what the mouse does: click, right click, drag, middle drag, wheel, a tool's box, holding a number's button down, the status bar's fields, the speed, the messages and the Log, `[≡] more`, `ui.help.mouse.*`, with a left drag and the messages as the display mode has them; then the keymap table grouped by context, live from the keymap; under a panel's heading, after its rows, come the few lines that say what the rows do not: the mouse's way, typing in a field, the keys inside a dropdown or a list, ranges and limits, so a panel is listed once and a key appears once, as its binding has it now), `Legend` (glyphs and colors by category, generated from content: terrain, fluids, creatures, items, buildings, overlays; in glyph mode **Colors and marks** comes first, one row for each thing the map says by colour or by a sign that is in no content table: a dwarf's states, one out cold, one with an idea or at work on it, an artifact and its bearer, a foe, one with an artifact, a great beast, one above, one that hides, a spot where a miner noticed ore, a line of fire, a locked door, and that a building has the colour of its stuff; each row, and each overlay's, begins with one to three cells of the map drawn by the compositor itself (`legendCells` over the samples of `src/render/legend-marks.ts`), so no colour is written twice; Terrain has a row for each tree glyph naming the species drawn with it ("↑  tree: ash, birch, stalk fern"), the outdoor grass `'` `` ` `` beside the `"` row, and "`*` flowers on grass (outdoors)" just before "`*` web (white)", each drawn in a typical colour of its thing; in graphics mode the noticed ore's mark is a row of Overlays; under Overlays three lines say what a designation's blink means: blinking, waiting for a worker; pulsing brighter, a worker is on it; steady, blocked, or Reduced motion is on), `Start` (how to begin) and `Later` (what the first year does not need). `1` `2` `3` `4` or a click choose the tab; four tabs too wide for the panel's row stand in two rows of two. On `Keys`, a row of the Fortress panels heading is a button: a click on it does what its key does, so it opens its panel. The first time Help opens in a fortress it opens on `Start`; later it opens on the tab it was left at.

Nothing in Help is cut: a line that does not fit the panel wraps, with a hanging indent under its description. `Keys` writes a Shift key the way the panels do (`[n]`) and, in glyph mode, starts with the line "S- is Shift" (graphics mode's caps draw the Shift sign instead). `PageDown` and `PageUp` move a page less one line, and the foot of the panel reads "◄ page 2/7 ►" on a row of its own, whose arrows turn the page by a click (dim where there is no page on that side): while the lines do not fit, the panel draws one line fewer, so the mark never covers a line's end.

`Start` reads, wrapped: "1. Dig in: [d], drag over a rock face. Dwarves dig from the side. 2. Storage: [z] Stockpile, drag on floor, then choose its Preset: a new stockpile takes nothing. 3. Wood: [d] Chop tree. 4. Workshops: [b] Workshops, then orders with [o]. A carpenter's and a mason's workshop first. A still brews plants you could eat: farm first. 5. Food: [z] Farm plot on soil; pick a crop for each season. 6. Home: place the wagon's beds ([b] Furniture), draw a Bedroom over one. New beds need cloth or wool, and cloth is kept for wounds. A hearth [b > Special] (3 blocks from the mason) makes a hall where dwarves sit and talk; [e] Mood says what they miss. 7. Safety: a door on your hall set to Lock on alert, and a squad [m] with iron spears. 8. Ore: a stair four levels down in rock, and a narrow tunnel from it to each side. A miner notices iron and copper some ten tiles off, says which way, and marks the spot. 9. Space pauses. [?] opens this help."

`Later` has five headings with a few lines each, wrapped (T-1665). **Shutting the hall**: "Every way in needs a wall, or a door set to Lock on alert: stairs, ramps and old diggings too." "Raise the Hearth alert once in a quiet week [m]. The log names a way in that still lies open. Close it, and the log names the next, if there is one." **When a siege comes** (T-1746): "The warning comes a day before. A gate, a ditch or slits must stand by then." "A picklock opens any lock but a metal door's. A ram breaks doors and built walls. Neither gets through rock or a raised bridge." "Trollkin take no stair, nor does the ram they carry." "Sappers tunnel under a door through soil, never through rock. A powder crew blows any door, metal too, but packs its charge beside it for a day: shoot the crew." "A catapult breaks doors and walls from afar. It stops when its crew is dead." "Do not meet a siege on open ground. Station the squads inside [m], behind the traps, and let the raiders come to them. Traps alone do not stop a siege." "Archers shoot from slits ([b] Fortification): behind a ditch, or best one level above the path and open to it, where nothing can shoot back. At slits right beside the path they die." "Bring in what you would miss: a siege that finds no way in takes and breaks what stands outside." **Metal**: "Ore is a rock with a color of its own. Look [k] says which metal a wall of it gives." "A miner who digs in rock notices iron and copper some ten tiles off, says which way, and marks the spot. A proficient one notices every ore and gem, and counts the tiles." "A smelter makes bars of ore and burns fuel: coal, or charcoal from a wood furnace." "A forge is built with an anvil, and only a forge makes one. The first comes with the Mountainhome's caravan in early spring: ask for it [c] in winter." **Caverns**: "Wood, food, silk and ores that the surface lacks lie down there, and there is a wood that shines." "Three lie far below, each deeper and worse than the last. What lives in one stays there until you open it." "Before you break in, have a door on the way down and a squad behind it. A shut door holds all but a troll; a wall closes the way again." **Water** (04 § Player-facing behavior): "Water runs along its own level for some twenty to thirty tiles, thinner and thinner, and stops." "With full water above it, it runs to the end of the tunnel. From the sea, or a lake two levels deep, dig one level below the surface. From a brook, channel two levels down on its bank and dig on from there." "Up a shaft it rises again to one level below the water it came from, and no higher." "Shut the tunnel with a floodgate and link a lever to it, before you let the water in."

In graphics mode (`02-systems/24-ui-and-input.md` § Graphical interface › Menus and dialogs) the keys at the start of a `Keys` row are written as key caps, each in its brackets: a run of digits (`[1–9]`) or the arrows (`[←→↑↓]`) one cap, a chord a cap for each part joined by `+` (`[Ctrl]+[S]`, `[Shift]+[F1]`), any other key a cap of its own (`[d]`, `[+] [=]`); and every `[k]` key that a line of any tab names whole (a `Start` step's, a note's) is a key cap, as a hint's is. On `Legend` the rows and words are glyph mode's, and the map's pictures stand over the glyphs: a creature's, an item's or a building's row has its content row's picture over its glyph (the glyph on a plinth while the row has no art); a Terrain row has the terrain layer's picture over each of its glyphs (a wall's top, `tile:wall/<finish>`; a floor's, `tile:floor/…`; the ramp, the stairs up, down and both ways, the fortification and the boulder; grass in its greens; the flowers as their specks, in the row's colour, on the grass's picture; the web; a tree glyph its first species' `plant:` picture in summer, the sapling the first tree's sapling), tinted as the layer tints it (the row's colour, else the colour of the first stone of the materials table); a Fluids row the fluids layer's (the water's and the magma's surface in the band's ramp colour, ice's floor, the fire's flames). After Terrain comes a **Cut** section, in graphics mode only: the cut of stone (`tile:cut/section`), then one row per material class or id the cut hatches in a pattern of its own (soil, sand, clay, ore, gem, obsidian, ice, glass, ward stone, wood and metal, built), each tinted as the terrain layer tints a cut top (the cut's colour leaned toward the colour of that material, or of the first material of that class), then "undiscovered rock" with its block in `undiscovered`. Terrain ends, in graphics mode only, with "ground seen through open air, on a lower level" and the grass floor's picture: above the surface or over a shaft the map shows the levels below through the open air, at their own colours. Under Overlays each overlay's line has the overlay's icon, and the three blink lines the dig tint's diamond: "blinking" beside it the bare tile's diamond in `gray`, "pulsing brighter" beside it the tint brightened by `DESIGNATION_PULSE_FACTOR`, "steady" the tint alone. After them, in graphics mode only, come one row per designation tint naming the tools that lay it ("designated: Dig, Cut ice"), the zone tint, the building ghost where it fits (`ghost_ok`) and where it is blocked (`ghost_bad`), each as a diamond in its colour, the ring under a hostile creature in `hostile`, "a raider: a red ring round its hostile ring" with that ring and the `danger` ring beside it, and "the tag over a raider names it, and how many of its kind stand with it (×12)" with the hostiles' icon (`icon:status/hostiles`). Glyph mode's Legend has none of these rows. A picture of the map on the Legend (a terrain's, a fluid's, the cut's, a creature's, an item's, a building's) is two cells square and its row two lines tall at least, the row's later lines hanging under its words, and its row ends with a blank line under its words, so a row whose words wrap ("tree: maple, oak, willow, ironwood" at the sidebar's width) takes a line more than they do and never touches the next row's words; an interface icon (an overlay's, a diamond, a ring) keeps one cell.

In glyph mode every panel that shows an `[x]` caption ends with one dim line, "S- is Shift", when its last row is free; graphics mode's caps draw the Shift sign for `S-` (24 § Graphical interface › Marks), so it has no such line.

## Calendar

```
│ Spring, Year 1                 [x]  │
│ Day 26, hour 8                      │
│ Daylight 6-19                       │
│ clear, 5 h left · 14°C              │
│                                     │
│ ── To come ──                       │
│ Summer begins                3 days │
│ Hillfolk caravan          7-20 days │
│ Harvest: 9 barley           12 days │
│ Wildwood caravan         35-48 days │
│ …                                   │
```

Opened with `y` or by a click on the date. Under the season, the day, the daylight and the weather stands what a player may know is to come, the soonest first, its days dim at the right edge ("today", "tomorrow", "12 days"):

- The next season, and winter with what it does: "Winter: crops freeze".
- Each people's next caravan, as the span of days it keeps to (`CARAVAN_DAY_MIN` to `CARAVAN_DAY_MAX` of its season, 20 § Schedule), never the day drawn: "7-20 days", "any day now" within the span, "is here". A people that stays away is listed for the year it comes again, one whose standing is too low not at all.
- The harvest evening (10), from its offer until it is held or declined; before the offer it is not listed.
- The midwinter feast (10), until it is held or declined.
- Either of the two that is offered and not yet answered asks, and names the keys of its page: "Harvest evening? [u] [f]", "Midwinter feast? [u] [f]". Unanswered, its day goes by without it.
- Each kind of crop in the farm plots, once: how many ripen and the days until the first plot's do, reckoned as the plot's panel does (§ Zones). Cave crops the cold has stopped stand on a line of their own, with no day: "25 cavewheat held" and "until spring" (T-1850).

## All panels

```
│ All panels                     [x]  │
│                                     │
│ [d] Designate                       │
│ [b] Build                           │
│ [z] Zones                           │
│ …                                   │
│ [y] Calendar                        │
│ [?] Help                            │
```

Opened by `[≡] more` at the end of the hotkey strip (`fortress-screen.md` § Status row 2); it has no key of its own. One row for each fortress panel, `[k] Title` with the key it has now: the strip's panels in the strip's order (Designate, Build, Zones, Orders, Military, Labors, Units, Jobs, Stocks, Look), then Animals, Threats, Our raids, Civilizations, Population, Mood, Log, Overlays, Calendar and Help. A click on a row does what its key does (`[d]` opens Designate with Dig chosen). In graphics mode each panel's icon stands before its row. `Esc` or `[x]` closes it, as any panel.

## Debug (F12)

A sidebar panel. Entity counts use `EntityReader.countOfKind`; path request counts use `requestsServed` and `requestsPending`. These are O(1) presentation counters and are not saved.

Per-system timing table (avg, worst), entity counts by kind, active fluid tiles, path requests served and pending, jobs by state, seed and tick, and buttons: `[d] dump save`, `[r] replay season log`, `[h] hash world`.
