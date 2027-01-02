# Wireframe: Fortress Screen

**Owner:** `ui/screens/fortress` · **Depends on:** [`../../02-systems/24-ui-and-input.md`](../../02-systems/24-ui-and-input.md), [`../../03-content/ui-keymap-and-screens.md`](../../03-content/ui-keymap-and-screens.md)

Wireframes are at 120×45 cells for illustration; the layout scales with the window. Text in `[brackets]` is an accelerator key. `{braces}` are dynamic values.

While the tutorial runs, its box covers the top left corner of the map view and its step highlights a panel title, a hotkey strip entry or a field of status row 1 ([menus-and-world.md](menus-and-world.md) § Tutorial).

## Sidebar closed

```
┌──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│ Food 197  Drink 257  Wood 123  Rock 112  Metal 30  Cloth 5  Ammo 0                                                 [s]│
│▒▒▒▒▒▒▒▒▒......▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│
│▒▒▒▒▒▒▒▒▒.☺....+.........▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│
│▒▒▒▒▒▒▒▒▒......▒▒▒▒▒▒▒▒▒.▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒.▒▒▒▒▒▒▒▒▒▒▒▒▒╥╥╥▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒.....☼....╫☺╫.▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│
│                          (map viewport: {mapCols} × {mapRows} cells, current z-level)                                 │
│                                                                                                                      │
├──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ Ketil Ironvein has found hematite.                                                                                   │
│ The Hillfolk caravan has arrived: 3 merchants, 4 guards, 5 mules.                                                    │
│ ! A band of goblin raiders has been seen at the eastern edge. They will come tomorrow.                               │
├──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ Day 12 of Summer, Year 2   ☼ clear 21°C   ☺ 23   ♥ Content   +1   $   z 31   ►► 2×              [Esc] menu  [?] help     │
│ [d] designate  [b] build  [z] zones  [o] orders  [m] military  [l] labors  [u] units  [j] jobs  [s] stocks  [≡] more │
│ Sand floor · water 5/7 · 1 trout                                                                                     │
└──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

While a hostile shooter in sight can shoot into the halls, the map marks every tile in its line of fire (19 § Hearth alert retreat, the line of fire; 23 § Compositor step 8): in glyphs on a dim red ground, in graphics with a faint red wash hatched in red strokes, under the dwarves and items on it. The marks follow the shooters as they move, looked at again every `FIRE_LINE_REFRESH_TICKS`, and go when no shooter is left in sight. Look on such a tile says "In a raider's line of fire: dwarves keep out of it while they can."

The map view's top row is the stock bar (24 § Fortress screen layout): food, drink, wood, stone, metal bars, cloth and ammunition, each its word (in graphics mode after its picture) and its count, the Stocks key at its right end (in graphics mode, while a panel lies over the map, a cell left of the panel's `[x]` under it). A click on it opens Stocks; each entry's tooltip says its count in words ("197 units of food in stock; a click opens Stocks"). A count of food or drink that runs low is in the alert colour, and its tooltip adds "Running low: under 5 days for 39 dwarves". It spans the map view's columns, so it ends at the sidebar's edge while a panel is open, where in graphics mode a narrow view shows the pictures and counts alone.

Status row 1 fields left to right: date (a click on it, or `y`, opens the calendar panel); weather glyph, word and temperature (`{glyph} {word} {temp}°C`; the moon `C` replaces the sun on a clear night; the glyph is red in a heatwave, cyan in a cold snap and dim in fog); `☺` population; `♥` hall spirit tier (colored); `+n` patients (red, hidden when 0); `!n` hostiles on discovered tiles or spotted that are a threat now (a raiding party's, or any that can walk to the fortress: a cavern's crawlers walled off from the halls are not counted until a way opens), matching the threats panel's "Active" (red, hidden when 0); in its place `Hearth alert` in the alert colour while the alert is Hearth and no foe is about or announced (18 § Player-facing behavior, The alert can come down); `$` while a caravan is arriving, at the depot or leaving (hidden otherwise); `z` current level; speed glyphs and multiplier (when paused `║ paused` in the key colour while the row has room for it beside `[Esc]  [?] help`, `║` alone when it does not; yellow when the simulation lags; absent in a view-only final save, whose row 2 says it is view only, 24 § The legend record); `[Esc] menu  [?] help` at the right edge (`[Esc]` alone when the row is too narrow for the word, and `[?]` alone as well when it is narrower still, never a cut word). Of the words, `menu` gives way first, then `paused`, then `help`. A row still too narrow for its fields beside `[Esc]  [?]` (the large-text grid, 24 § Graphical interface › Graphical layouts) shortens their words, so the speed field shows: first the weather to its glyph alone (its words change most often, so at 80 columns the date keeps its words in every weather), then the date to `1 Spr Y1` as well (`ui.status.date_short`, the season by `ui.season_short.<season>`), then the hall spirit to `♥` alone; the whole date, the weather's words and the tier are in their tooltips (in graphics mode the weather's and the spirit's icons say them). Only a row narrower still is cut with `»`.

Every field of row 1 is a button. A click on the date or the weather opens the Calendar; on `☺` Units; on `♥` Mood; on `+n` Units with the wounded first; on `!n` Threats; on `$` Civilizations; on `z` nothing. A click on the speed glyph pauses or resumes at the last speed, and a right click on it steps the speed 1× → 2× → 4× → 1× (a paused game stays paused and resumes at the new speed). Hovering `+n` shows "n wounded" and `!n` "n hostile creatures on the map". Hovering the speed field shows, paused, "Paused: [Space] or a click runs the fortress; a right click changes the speed." and, running, "Running at 2×: [Space] or a click pauses; a right click changes the speed.". `[Esc] menu` opens the game menu and `[?] help` the Help panel.

Status row 2: as many complete hotkey entries as fit (each is a button that opens the panel it names, or closes it when it is the open one, whatever panel is open: a click is never the open panel's own letter), in order `[d] designate  [b] build  [z] zones  [o] orders  [m] military  [l] labors  [u] units  [j] jobs  [s] stocks  [k] look`, then `[≡] more`, which shows whenever its eight cells fit; the entries stand two cells apart, or one where that shows an entry more (at 80 columns, where the row ends `[l] labors [≡] more`); omit a trailing entry that does not fit before `[≡] more`, never clip its key or caption. `[≡] more` is a button with no key: a click opens the panel list (`ui-screens/panels.md` § All panels), a row for every fortress panel, so a player with the mouse alone reaches every panel, those the row leaves out and those it never shows (Animals, Threats, Our raids, Civilizations, Population, Mood, the log, the overlays, the calendar, Help); hovering it says so. A tutorial step that lights a panel the row does not show lights `[≡] more`. With a tool active it shows the tool name, the priority, the rectangle size while dragging, and `[Esc] cancel`; with a selection, its size. Every `[k] words` piece the row shows, whatever it says (a tool's `[Esc] cancel`, a building's `[r] rotate  [x] material  [Esc] cancel`, a selection's keys, a notice's `[z] opens it again`), is a button that presses its key as it is bound now. A notice or refusal reason takes the row for `STATUS_HINT_SECONDS` or until replaced earlier by starting a drag, a new ghost state (a build ghost that appears after a notice written with none, such as a building picked after a zone's made line, is one) or a new notice. A message too long for row 2 wraps onto row 3, the hover line giving way while it shows; text that does not fit the two rows ends with `…` and registers its full text as a tooltip on the row, like any clipped label.

Status row 3, the hover line: the tile summary (24 § Inspection) of the tile under the mouse, or of the map cursor when the mouse is off the map, in every mode, menu and panel: `Granite wall`, `Sand floor · water 5/7 · 1 trout`, `Ketil Ironvein, Digging · 2 more here`. Over open air on ground a level or more down: `Open space · ground 1 level down, on z30: [<] goes down` (24 § Fortress screen layout). It is blank when there is neither. A line for the tile under the mouse that is too long for the row (a carving's) takes row 2 as well, while row 2 has only the hotkey entries to show; they are back when the mouse leaves the tile. Other text that does not fit ends with `…` and registers its full text as a tooltip on the row.

The log strip shows the last three announcements, leaving out the combat notes (blows and kills), which only the log's Combat tab lists; danger lines are prefixed `!!`, alerts `!`. A line that does not fit one row (118 cells in glyph mode at 1920 × 1080, 135 in graphics mode) wraps over as many of the strip's rows as the newer lines leave it, so that what it says to do is read where it comes: of two long lines the newer is whole, and the older is the one cut or gone. A plain note wraps only over the row of an older note: where the third line back, or a nearer one, is an alert, a danger line or a hint that needs the row, the note keeps to one. Text that has no row left ends with `»` and has a tooltip with the whole text. A hint (the `☼` lines) is drawn in `text_value`, not in the announcements' grey. A danger line the strip holds until a key (24 § Announcements and the log) keeps the rows it needs, all but one for each newer alert: the lines newer than it, a hint that follows it among them, are drawn under it in the rows it leaves, and a newer line with no row left is the one not drawn. A click on any of its rows dismisses it. In glyph mode, while the strip holds no other line, it holds so the line of whoever bleeds to death first, until he is bandaged or dead; the line gives the hours he has now (17 § Player-facing behavior). (In 724 saves of the play-tests one alert in nine and one danger line in six were longer than a glyph-mode row, and one line in seven hundred than two.)

## Sidebar open (units panel)

```
├──────────────────────────────────────────────────────────────────────────────────┬───────────────────────────────────┤
│ map viewport ({mapCols − SIDEBAR_COLS} wide)                                      │ Units (80, 9 idle)          [x]  │
│                                                                                  │ [1] Dwarves (80)  [2] All (134)   │
│                                                                                  │ /filter: ____________             │
│                                                                                  │ Name                   Act.       │
│                                                                                  │ •Ketil Ironvein ♦    ☺ Digging    │
│                                                                                  │ ▶Ragnhild Brightvein ☺ Eating     │
│                                                                                  │  Orm Ashbrow         ☻ Idle       │
│                                                                                  │  …                                │
│                                                                                  │ ─────────────────────────────────│
│                                                                                  │ [Enter] inspect  [l] labors      │
│                                                                                  │ [c] center  [i] idle            │
│                                                                                  │ [Space] mark  [*] all  1 marked  │
│                                                                                  │ [t] title  [n] rename        │
│                                                                                  │ [m] squad  [w] hurt ■        │
│                                                                                  │ sleep 22h  [[] earlier  []] later│
```

The tab row under the title (T-678): `[1] Dwarves` is the list below, `[2] All` every creature the map draws, with its own wireframe in [`panels.md`](panels.md) § Units. Each tab is a button; `1` and `2` choose them.

Rows: `▶` marks the cursor and `•` a marked row; the mood tier glyph follows the name in its own column (`☺` white from Fine up, `☻` yellow Unhappy, `‼` red Miserable; hovering it names the tier on the status row); activity from `dwarves.activityText` in the words of 10 § Player-facing behavior, always in its column. A dwarf who holds a title has `♦` after its name, and one with an idea (10 § Inspiration) `*` in `inspired_violet` after that. The list's tooltips (the mood tier, a row's "name, profession", and its titles after them when it holds any: "Ketil Ironvein, Miner, Thane") show on the status row only, with no box, since a box would cover the row above. The name column (the cursor mark, the name, its title mark and a blank) is as wide as the longest name listed needs, at least 14 cells, as far as the activity keeps `UNITS_ACTIVITY_MIN_COLS` (`UNITS_ACTIVITY_WHOLE_COLS` while one listed is that long); the mood glyph takes 2 (the glyph and a blank) and the activity the rest, an activity that does not fit ending with `»`, but a dwarf that is down reads "Unconscious", whole, where the row has no room for where it lies. A name that does not fit its room is shortened so that two dwarves never read the same: the given name's initial and the rest (`R. Brightvein`), cut with `»` if even that does not fit, unless another dwarf listed shortens to the same (`Ragna Ironvein` and `Ragnhild Ironvein`), when the whole name is cut with `»`. The profession is not a column: hovering a row shows "name, profession" on the status row, and Look shows it too. `Enter`, or a double click on a row, inspects the dwarf: Look opens its view (24 § Inspection). A dwarf with no activity reads "Idle" (or "Idle (no shelter)", 10 § Player-facing behavior) in the dim colour; a dwarf that is unconscious or carried reads as its view's activity line does (`Unconscious on the stairs`, § Inspection panel), in the alert colour, and is not idle. A dwarf *shut in* from its food or drink (its view's `Helps:` line says so, [panels.md](panels.md) § Mood: its hunger or thirst at the critical mark, and none of the fortress's store on its side of a wall, a coffin or a locked door) reads "Shut in" (`ui.units.shut_in`) in the alert colour, over whatever else it is doing unless it is down, and comes first in the list, before the `[w]` order, so that the starving hint's "[u] lists them" finds it at the top. One the alert Cut off knows of (24 § Announcements and the log) and that is not yet hungry or thirsty for it stands there too, in the same way, and reads "Cut off" (`ui.units.cut_off`). The title row reads "Units (80, 9 idle)": the number of dwarves and of idle ones.

- **Idle filter and order**: `i` shows only the idle dwarves, and the title row then reads "Units · idle (n)"; with none idle the list reads "No idle dwarves." in one dim line under its header; `[w]` (or a click on `[w] hurt`) puts the wounded dwarves first, in list order, and the caption reads `[w] hurt ■` while it does. Both are kept while the fortress is open and are not saved.
- **To the labors**: the labors key `l` over the Units list opens the Labors panel with its cursor on the dwarf under the Units cursor, at its first labor column; the Units filters are dropped. The key row still reads `[l] labors`.
- **Marks**: `Space` marks the cursor's row (it does not pause while this list is open), a shift-click marks the range from the last mark, `*` marks all or none. An action applies to every marked dwarf when the cursor's row is marked, otherwise to the cursor's dwarf.
- `[t] title` lists the four titles with their holders (`Thane  Halvar Grimshield`, `Warden  (vacant)`), under each, dim, what it does and, for the Broker and the Chief medic, the grown dwarf with the most skill for it ("Trades at the depot. Best at Trading: Magnar Coalbrook (3)."; "Nobody knows Trading yet."); a panel too short for these lines leaves them out. `Enter` or a click gives the title to the cursor's dwarf (`AssignTitle`), or takes it away when that dwarf holds it; the log has a note either way ("Ketil Ironvein is now the Thane.", "Ketil Ironvein is no longer the Thane.", 10 § Registrations). A child cannot hold one, and the status row says so.
- `[n] rename` opens the text input with the dwarf's name (`RenameDwarf`, 1–24 characters).
- `[m] squad` lists the squads with their sizes; `Enter` or a click adds the selection in one `SetSquadMembers`. Children, dwarves already in a squad and those the squad has no room for are left out, and the status row says how many. With no squad it says to make one in Military.
- `[l]` opens the labor manager ([`panels.md`](panels.md) § Labor manager) with the marked dwarves marked, or on the cursor's dwarf when none is marked (D-253; `Esc`, then the labors key, opens the Labors panel).
- `[` and `]` move the selection's sleep hour an hour earlier or later (`SetSchedule`). The row names the selected dwarf's hour (`sleep 22h`); with no dwarf selected it reads `sleep: pick a dwarf`, with no keys.
- Every action row is clickable. The new keys are on `Shift`, or are not letters, because the letters are panel hotkeys.

## Inspection panel (look)

Look shows a tile list, one creature's view or one item's view (24 § Inspection); the title row names what it shows. A click on a creature opens its view:

```
│ Ketil Ironvein                       [x] │
│ Miner · adult · The Hearthguard · Thane   │
│ Activity: Digging (priority 5)            │
│ At (52, 31, z31) · 1 more here            │
│ ───────────────────────────────────────── │
│ Needs                                     │
│ hunger  ▓░░░  42 thirst  ▓░░░  30         │
│ rest    ░░░░  18 social  ▓▓░░  71         │
│ comfort ▓░░░  33 purpose ░░░░  12         │
│ joy     ▓▓░░  55                          │
│ Skills                                    │
│   Mining 7 (Competent) ▓▓▓░░              │
│   Masonry 2 (Novice) ▓░░░░                │
│ Str 61 Agi 48 Tou 55 End 50 Wil 47        │
│ Wit 52 Cha 49                             │
│ Personality Stoic, Gregarious, Brave      │
│ Productivity 85%                          │
│ Mood: Fine (58)                           │
│   +5 Had a fine meal                      │
│   +3 Slept in my decent room              │
│   -4 Saw an enemy                         │
│ What the hall tells of him                │
│   Slew a wolf in the winter of Year 2.    │
│   Came with the first wagon.              │
│ Health: Blood 100%, Pain 0                │
│ Care: resting until healed.               │
│ Equipment iron spear (fine), iron pick,   │
│           iron helm                       │
│ Wearing linen tunic, linen trousers,      │
│         leather boots                     │
│ Relations friends: Brynja Coldhammer      │
│ ───────────────────────────────────────── │
│ [c] center  [f] follow off                │
│ [h] here  [Bksp] back  [Tab] link         │
```

The identity, activity and `At` lines stay at the top and the keys at the foot; the sections between them scroll.

The activity line is never empty; too long for its row (`Activity: Haul to depot (priority 3)`), it wraps under itself, indented two cells, the priority kept whole. The tile list's row and the hover line's summary of a creature use the same words (`wolf  Asleep`, `deer, Grazing`). A creature that cannot act says so, over whatever its brain or its state last held: `Caged` in a cage; a dwarf being carried, `Carried to the hospital` (10's activity from the lift to the bed, 17 § Patients and hospitals), or `Carried to the hearth hall` for a soldier with no bed (17, *Under a roof*); and any creature that is unconscious (17 § Bleeding, pain, consciousness), `Unconscious in bed` on its patient's bed, `Unconscious on the stairs` on a stair, `Unconscious on a ramp` on a ramp, and `Unconscious` anywhere else. Otherwise a dwarf's is its activity (10 § Player-facing behavior), and any other creature says what its behaviour is: a wild or hostile creature its state in the Units All tab's words, capitalized (`Activity: Grazing`, `Asleep`, `Hunting`, `Fleeing`, `Attacking`), a raider with no target of its own its party's state in the Threats panel's words (`Attacking`, `Waiting`, `Leaving`), whatever state it last held itself; a restless dead with no quarry (18 § Party composition) `Waiting`, and its view says under its fields where it rose and how far it goes, "Rose at (60,30,z28). It goes for whoever comes within 7 tiles of there, and no farther. It falls at dawn."; a siege breaker at its work, its role's plan worked on its last think and it at the face (a digger on the tile it digs from), the work (`Picking a lock`, `Ramming a door`, `Digging a tunnel`; 18 § Siege breakers), and any other hostile at a door it breaks `Breaking a door`, unless it flees; a tame animal, the first that holds of `Curled up in the pets' heap`, `Starving` (a grazer at full hunger), `Waiting for the butcher` (marked for slaughter), `Following Ketil Ironvein` (its assigned dwarf) and `Keeping to Pasture #1`; and with none of these, `Wandering` while it walks and `Standing about` while it stands. Look's own line names more, over these words (the tile list and the hover summary keep them): a creature that is neither caged nor down and holds a target it fights (16's target: a dwarf while 10 says it is `Fighting` or while it is on duty, any other creature while it does not flee) names it, `Fighting a goblin warrior` (a dwarf), `Attacking Hallveig Hollowcrown` (any other creature), `Shooting at Vera Deepmark` (a launcher's holder whose foe is not beside it) or `Casting at …` (a channel's holder whose foe is not beside it); while it holds its shot for one of its own (16 § Ranged resolution, Held shot) it says so and names both, `Aiming at a goblin warrior: waits, Thorin Thundereye is in the way`, and so does a hunter who waits for a clear line to its quarry (09 § Hunting, *Somebody on the line*: `Aiming at a deer: waits, a mule is in the way`); a dwarf `Fleeing` names the hostile it runs from (10's remembered threat), `Fleeing from a goblin hexer`, and one `Hiding` behind a shut door the hostile it hides from, `Hiding from a revenant`. The foe is named as the log names a creature (its own name, else its species with an article), is a link to its view (`Tab`), and is named only when the map shows it. A dwarf in a sulk (15 § Sulks; shown as 23 § Graphical mode › Creatures says, while it takes the day off and for `SULK_SHOWN_HOURS` after any other) reads its sulk: `Sulking: taking the day off`, `Weeping at the hearth`, `Sulking after a quarrel`, `Sulking over a keepsake`, and `Sulking` after a tantrum or a sulk that found nothing to do.

The health section lists each part on a line of its own, with a bar and its hit points, named as the creature's body plan names it (17's `health.partNames`): a dwarf's `left arm` and `right leg`, a wolf's `left foreleg` and `right hindleg`, a chicken's `left wing`, a fish's `tail` twice (its tail fills both leg slots, each with its own hit points). A slot the plan gives no part (a fish's arms, the Hollow Maw's limbs) is not listed. Under each part a line of its own gives each wound by its severity and type, then, in brackets, `bleeding` while it bleeds unbandaged and its treatments and infection (`serious cut (bleeding)`, `serious cut (bandaged, infected)`); wounds of a part whose lines would read the same are one line with their count, where the first stood (`light frost ×14`); a bleeding wound's line is in the alert colour, and a line too long for the panel wraps under itself, never cut. The `Permanent:` line names its slots the same way: `lost left foreleg`. The `At` line is read each frame, so the view stays with its creature as it walks, and the map cursor sits on it. The items it holds and wears and its friends and grudges are links, drawn in the value colour.

An animal's view (08's `creature › animal`) has, under the rule, a dim label and a value a row, in the Animals panel's words:

```
│ cow                                  [x] │
│ Activity: Keeping to Pasture #1           │
│ At (34, 31, z27)                          │
│ ───────────────────────────────────────── │
│ Species   cow                             │
│ State     tame, pregnant                  │
│ Owner     the fortress                    │
│ Pasture   Pasture #1                      │
│ Hunger    70 (very hungry)                │
│ Training  cannot be trained               │
│ Health: Blood 100%, Pain 0                │
│   Conscious                               │
│   head ▓▓▓▓▓ 45/45 hp                     │
│   torso ▓▓▓▓▓ 90/90 hp                    │
│   left foreleg ▓▓▓▓▓ 45/45 hp             │
│   right foreleg ▓▓▓▓▓ 45/45 hp            │
│   left hindleg ▓▓▓▓▓ 45/45 hp             │
│   right hindleg ▓▓▓▓▓ 45/45 hp            │
│ ───────────────────────────────────────── │
│ [c] center  [f] follow off                │
│ [h] here  [Bksp] back  [Tab] link         │
│ [p] pasture: Pasture #1                   │
```

A tame animal's rows are `Species`; `State`: `tame`, then `young`, `pregnant` and `marked for slaughter` while they hold; `Owner`: the dwarf it adopted as a pet, else `the fortress`; `With`: the dwarf it is assigned to, while it is; a grazer's `Pasture` (`none` off pasture) and `Hunger`, 08's condition as a whole number with the Animals panel's words for it (`70 (very hungry)`), in the alert colour when very hungry and the bad colour when starving; and `Training`: `in training`, `trained for war`, `trained for hunting`, `untrained`, or `cannot be trained` for a species that cannot be. A wild animal's are `Species`, `State` (`wild`, then `dangerous` for a dangerous species and `hungry` for a predator while its hunger lasts) and `Hunted` (`yes`, `no`, or for one that fights back `fit` or `any`: the Animals panel's Hunt column, that its `[h]` turns), and a heavy sleeper has `A heavy sleeper.` under them in the dim colour. One that runs hurt from a fight has `Driven off: it is hurt, and runs from the fight.`, else one that has lost its nerve `It has lost its nerve: it lets dwarves be, unless one strikes it.` (08 § Player-facing behavior). A flier (08 § Fliers) has, under them, `Swooping!` in the value colour while it dives, `Hanging at its roost.` asleep at its roost, or `On the wing.` up in the air, both in the dim colour. The owner, the dwarf it is with and the pasture are links. Under them come the health lines and, when it holds something, `Equipment`; an animal has no needs, skills or mood (15 gives moods to dwarves) and none of a dwarf's other lines. A value too long for its row wraps under the value column.

A tame grazer's view has a third key row, its pasture (`[p] pasture: none` off pasture). `[p]` or a click on the row opens the pasture picker in place of the sections, the animal's pasture now chosen; each pasture's verdict is what its grass will feed with the animal on it, in the alert colour when it is too small, dim otherwise (24 § Inspection):

```
│ cow                                  [x] │
│ Activity: Keeping to Pasture #1           │
│ At (34, 31, z27)                          │
│ ───────────────────────────────────────── │
│ Pasture for the cow:                      │
│   Off pasture                             │
│ ▶ Pasture #1        Feeds 0 of 6 grazers  │
│   Pasture #2        Feeds 3 of 3 grazers  │
│ [Enter] choose  [Esc] cancel              │
│ ───────────────────────────────────────── │
│ [c] center  [f] follow off                │
│ [h] here  [Bksp] back  [Tab] link         │
│ [p] pasture: Pasture #1                   │
```

`Enter` or a click on a row sends `AssignPasture` and says on the status row what it did, as the Animals panel's `[p]` does; `Esc`, `Backspace` or `[p]` close the picker. A dwarf's view, a wild animal's and a tame animal's that does not graze have no pasture row.

A hostile's view (18's `creature › hostile`) has, under the rule, the same dim label and value a row, in the Threats panel's words:

```
│ goblin warrior                        [x] │
│ Activity: Attacking                       │
│ At (52, 12, z27)                          │
│ ───────────────────────────────────────── │
│ Party     goblin raid, 7 of 10, attacking │
│ Morale    shaken                          │
│ Role      warrior                         │
│ Leader    goblin captain                  │
│ State     hostile, carrying loot          │
│ Health: Blood 100%, Pain 0                │
│   Conscious                               │
│   head ▓▓▓▓▓ 30/30 hp                     │
│   torso ▓▓▓▓▓ 60/60 hp                    │
│ Equipment copper short sword, leather     │
│           cap, 2 iron bars                │
│ ───────────────────────────────────────── │
│ [c] center  [f] follow off                │
│ [h] here  [Bksp] back  [Tab] link         │
```

`Party` names its party as the log does, with the members still on the map and what the party is doing, as the Threats panel's line has them (`goblin raid, 7 of 10, attacking`, `thief, 1, coming`); `Morale` is the party's morale in words (`steady`, `shaken`, `wavering`, `breaking`) while it has one and has not broken; `Role` is its part in the party (`thief`, `warrior`, `archer`, `captain`, `hexer`), with `, leads the party` for its leader; `Leader` is the member that leads it, a link, when that is another creature the map shows; and `State` is `hostile`, then `breaking a door`, `carrying loot` and `lost its nerve` while they hold; `Carries` is an artifact it has on it, a link in `artifact_gold`, and every sentence of what it does (`Mirebrow, an iron mace. Its blows do 50% more damage.`). A hostile without a party (a cavern monster, the Hollow-born, the restless dead) has its `Role` (`cavern monster`, `Hollow-born`, `restless dead`) and `State` only. A hostile the map hides (stealthed and not yet spotted) is never counted, named or linked: the party counts only the members the map does not hide, and its own view reads `Out of sight.` (24 § Inspection). Under them come the health lines and, when it holds something, `Equipment`.

A lingerer's view (10 § The lingering) has the portrait of the dwarf it was, `Lingering`, and where it stands, or by day `Seen from sunset to sunrise.` in the dim colour. Then, each fact with its dim label:

```
Was a mason. Killed by a wolf on Day 12 of Autumn, Year 3.
Here since  Day 16 of Autumn, 9 nights
Haunt       Mason's workshop #1
Habit       Tidy: puts one loose thing away each night. 19 nights more.
Wish        The hall kills a wolf.
or          A coffin, or a name on a slab.
Body        lies at (54,49,z17)
Costs       -1 to all until laid to rest
```

The first line tells its death as the log did, or `Died on` with its day for a death with no line of its own. A haunt with no workshop reads `the old bed`, `where it happened`, or `where the old workshop stood` when it is gone. A lost body says what took it, where that is known: `lost: gone in the blast`, `lost: burned to ash`, `lost: eaten`, `lost: carried off the map`, `lost: the magma has it`, else `lost: nothing left to bury`; the grave it can still have then reads `A name on a slab.` A body a bone-caller has raised reads `up and walking: a bone-caller has it`. `Costs` is in the bad colour. `Habit` is its row's text with the nights left of it, or `Only stands.` with no habit or none left. Once its habit's nights are over and it stands by what it wishes for (T-1619), `Haunt` says by what (`by the bed of Signe Deepfist`, `near Signe Deepfist`, `by Mason's workshop #1`, `by the weapon rack`, `where the squads train`, `by the body`, `by the graves of the others`, and on the Night of Names `by the hearth, to hear the names`) and `Habit` reads `Stands there and waits.` `Wish` is its row's text; one that waits for a dwarf who is kept from coming says by what: `She is on duty.`, `He waits for a calm night.`, `She is in the hospital.`; one whose wish is the grave has no `or` row. Once a grave has let it go, `Wish` reads `Granted. Goes at sunrise.` and the last two rows are gone.

A click on one loose item opens the item's view:

```
│ pine bed                             [x] │
│ Furniture · common · 10 ☼                 │
│ Carried by Roald Deephelm                 │
│ At (61, 88, z27)                          │
│ ───────────────────────────────────────── │
│ Type      bed                             │
│ Material  pine                            │
│ Quality   common                          │
│ Count     1                               │
│ Value     10 ☼                            │
│ Made by   Orm Ironmantle                  │
│ Owner     no one                          │
│ Flags     reserved                        │
│ For       Install furniture, Roald Deephe»│
│ ───────────────────────────────────────── │
│ [c] center  [f] follow off                │
│ [h] here  [Bksp] back  [Tab] link         │
```

It holds the item, not a tile: its place is 13's `items.tileOf`, and the second line says how it is held (`Lying in Stockpile #2`, `Lying on the ground`, `Carried by …`, `Worn by …`, `In oak barrel, Stockpile #1`, `In Wagon #1`). The stockpile, the carrier, the container, the maker, the owner, the reserving job's worker and what a container holds (`Holds 20 bellwine`) are links. `Tab` and `Shift+Tab` focus the links in view one by one, inverted, and `Enter` opens the focused one; a click opens any. `[c]` centres the view on the thing and `[f]` follows it, keeping it inside the middle half of the map view (24 § Inspection); with follow on the foot reads `[f] follow ■ on`. The view of a stranger's remains adds the state of its burial order under the pinned lines and `[b] bury` / `[b] do not bury` to the foot (24 § Inspection). An artifact's view has rows of its own (24 § Inspection):

```
│ Mirebrow, iron mace                  [x] │
│ Fine · 708 ☼                              │
│ Strength                                4 │
│ Old edge                                3 │
│   Its blows do 50% more damage.           │
│ Dread-song                              2 │
│   A kill with it counts twice for morale. │
│ Goblin-forged                          -1 │
│   Its bearer does not like carrying it: … │
│ ───────────────────────────────────────── │
│ Borne by Asa Forgehall                    │
│   Borne only by order: it has a quirk.    │
│ ───────────────────────────────────────── │
│ Taken Year 5 from a goblin captain        │
│ Kills 31 · bearers 3                      │
│ Before: Dagna Ashbrow, Urist Flintfoot    │
│ ───────────────────────────────────────── │
│ At (50, 57, z24)                          │
│ ───────────────────────────────────────── │
```

Its `[b]` opens the list of bearers in place of the sections (24 § Choosing its bearer):

```
│ Mirebrow, iron mace                  [x] │
│ Who shall bear Mirebrow?                  │
│                      against what is worn │
│ ▶ Asa Forgehall                +21 damage │
│   Dagna Ashbrow                 -8 damage │
│   Urist Flintfoot          cannot hold it │
│                                           │
│   Puts down iron spear.                   │
│   Damage in 100 ticks 66, now 45.         │
│   Skill: mace 6; with the weapon now      │
│     spear 2.                              │
│   Beside the numbers: Dread-song,         │
│     Goblin-forged.                        │
│ [Enter] choose  [Esc] cancel              │
```

A view whose thing is gone keeps its title and says how (24 § Inspection):

```
│ Roald Deephelm                       [x] │
│ Miner · adult                             │
│ Died on Day 3 of Spring, Year 3.          │
│ Roald Deephelm has been killed by a       │
│ Hillfolk bandit.                          │
│ Last at (59, 87, z27)                     │
│                                           │
│ The body lies there:                      │
│ Roald Deephelm's corpse                   │
│ ───────────────────────────────────────── │
│ [c] center  [h] that tile                 │
│ [Bksp] back  [Tab] link                   │
```

A crowd, bare ground, a right click and `k` open the tile list:

```
│ Tile (43, 92, z27)                   [x] │
│ Loam floor                                │
│ ─── Here ──────────────────────────────── │
│ 1 ☺ Brida Darkfell               Drinking │
│ 2 ☺ Ulf Emberaxe, Thane          Sleeping │
│ 3 d dog                         Following │
│   ≡ oak log                     ×5 · 15 ☼ │
│   ⌂ oak barrel                   ×1 · 6 ☼ │
│       20 bellwine                         │
│       stale, rots in 4 days               │
│ 4 ╫ Still               built · 7 inside  │
│ 5 ░ Meeting hall #1              48 tiles │
│ ─── Tile ──────────────────────────────── │
│ Water 2/7                                 │
│ Designated: dig (priority 4)              │
│ ───────────────────────────────────────── │
│ [1]-[9] open  [Enter] the first           │
```

The terrain line comes first. On a tile where more fighters of one side stand (raiders, or soldiers on duty) than can strike from it (16 § Attack cooldown, The front of a tile), the first line under `Here` says so: `33 fighters stand here. 4 can strike from one tile. The rest go round, or wait.`; the hover line says `goblin warrior, Attacking · 32 more here, 4 can strike`. Under `Here` each creature the map shows, each loose item and what it holds, the building with the goods it holds on this tile, and the zone, each a row with its digit (the rows that open something; each stack a building holds opens its item view, `In Wagon #1`, with the digit after the building's), the glyph the map draws, its name and one fact at the right (a title holder's name with its titles after it, `Ulf Emberaxe, Thane`, `ui.look.list_titled`); under `Tile` the fluid line (`Water 5/7`, `Magma 2/7`, `Ice 5/7`; none on a dry tile), the charge line on a packed charge's face (`A charge of 2 kegs; the fuse is lit.`, 24 § Inspection), the designation (and under it why nobody can work on it yet, when its job is blocked or no free dwarf can reach it, in the Jobs panel's words: [panels.md](panels.md) § Jobs, *What holds it*) and the traffic lines. A tile with nothing on it has no `Here` and no `Tile` rule: its own lines follow the terrain line. The digits number the openable rows in view; `Enter` opens the first row. The arrows move the map cursor and the list follows it.

Under each perishable item, and each item of food, a line of its own gives its rot (24 § Panels): `stale, rots in 4 days`, `fresh, not rotting here`, `keeps, never rots`; in the alert colour from the stale stage, dim before it. An item's flags (`forbidden, dump`) are a dim line under it too.

The wireframes are drawn wider than the sidebar; in the 36-column sidebar a name that does not fit ends with `»`, and a line that gives a fact wraps under itself (24 § Input model): a thought (`-1 I have not talked to anyone` / `in a while.`), a rune or channel line, a note under an item. Inspecting a creature (from Units, Mood or a log line) opens its view; a row of the list opened by its digit, `Enter` or a click, a link, and `[h]`, keep the view before for `Backspace`. So does a building's panel or a zone's settings opened from a row or a link: the panel's last row reads `[Bksp] back` while it does.

The mood prints as a whole number (`Mood: Unhappy (37)`), as the thoughts under it do (a thought whose weight rounds to 0 is not listed); under the dwarf's strongest negative thought that says what helps, a dim `Helps: …` line, as the Mood panel gives it for that dwarf (a dwarf shut in from its food or drink asks for a way out, [panels.md](panels.md) § Mood), while its Activity line says what 10 says; and so do a body part's hit points (`torso ▓▓▓░░ 41/60 hp`), which wasting takes in fractions.

A runecaster (a creature with a `Rune`) has its rune line after the mood, in the value colour: `Rune 31/50, +0.6 an hour (iron helm -20%, iron mail shirt -20%); full tomorrow`. The regen drops trailing zeros; each worn metal piece that lowers it is named with `-METAL_RUNE_PENALTY_PERCENT%` (an ASCII minus, which the glyph set has); the end reads `full`, `full in 5 hours` (later today), `full tomorrow`, `full in 3 days`, or `never full`. A creature holding a channel with a spell has the channel line under it, in the value colour: `Channel: iron staff of embers (fine). Emberbolt: 24 ember, range 12.` (a Frostbind adds `, slows by 50% for 360 ticks`; the other spells read by their kind: `Ward: 7 armour on every part for 720 ticks, range 3.`, `Mend: closes wounds, range 4.`, `Dread: sends up to 4 running for 480 ticks, range 4.`, `Firebloom: 17 ember on the 3x3, 20 ticks after the cast, range 8.`, `Daze: stuns a captain or a big creature for 180 ticks, range 6.`, `Call: brings a stone warden for a day, 2 at a time.`). Under them, in the dim colour, a caster that carries vials or drank today has `Vials: 2 carried, 1 of 3 drunk today.`, and any creature under timed effects `Under: ward 5 (340 ticks), slowed 50% (120 ticks).` (also `healing at 200%`, `pain halved`, `venom, pain +20`, `quickened 25%`, `proof against fire`, `spots within 10 tiles`, each with its ticks). A creature in a draught's rest has `Can take a draught again in 2 days.` after it, or `… tomorrow.` in its last day. Last, in the dim colour, a caster with summons alive has `Summons: stone warden (fades in 9 hours), wisp (fades in 3 hours).`, and a summon `Called by Urist Ironvein; fades in 9 hours.`, or `Fades in 9 hours.` when it has no caster (a loose wisp, a turned shade). A risen: `Raised by a bone-caller; falls in 19 hours, or within the hour of its caller's death. Was Orm Ashbrow, of this hall.` (25 § Player-facing behavior).

A channel among the items of a tile is named with its spell's suffix (`iron staff of embers (fine)`, its count and value at the right), and a dim line under it gives the spell: `Emberbolt: 24 ember, range 12. Needs a runecaster.` An enchanted item is named with its enchantment's suffix, after the name for one that begins with "of" (`1 steel axe of embers (fine)`) and before it otherwise (`1 keen iron short sword (masterwork)`), and a dim line under it gives what it does at its tier: `+9 ember on a hit.` The stocks panel names an enchanted stack the same way (`keen iron ×1`). An item's view of a pick or an axe not of iron's pace ends with a dim line for it: `Digs 15% slower than an iron pick.` for copper, `Digs 30% faster than an iron pick.` for deepsilver.

A dwarf who is a patient has a `Care:` line under the Health line, on top of the health details (an undiagnosed patient keeps `Health: Wounded, bleeding` and still has the line). It is the first of these that applies, and it is drawn in the alert color when the player must act (the first nine but the fifth, and a missing supply) and in the normal color otherwise:

1. an unconscious patient's `carry_patient` job has no worker and the patient lies under heavy fire (19 § Hearth alert retreat, the line of fire), where nobody goes in to carry it out: `Care: lying where more than one raider shoots, and no one goes in to carry it out. Kill the shooters, or wall off their line.`
2. `CARE_PARTY_MIN` foes of a party or more stand by the patient (17 § Patients and hospitals, *A party by the patient*), it is in no carrier's arms and no treatment of it has a worker: `Care: 8 foes stand near, and no one goes there until they are gone or killed.`
3. its `carry_patient` job is blocked `threatened` (11 § Blocking and retry): `Care: lying by a cave crawler, and no one goes in to carry it out until it is gone.`, or, when the hostile is not by the patient but by the bed, `Care: A cave crawler is by its hospital bed, and no one carries it there until it is gone.` (`… is by the hearth hall, …` for one with no bed)
   After these, one in a cavern that is kept out of with every way there past a beast has the lines of 18 § Cavern monsters, Keep out: who bandages it, who holds its wound, or that nobody gets there;
4. the patient's `stop_bleeding` job is blocked for a missing input: `Care: bleeding, and no bandage or cloth to bandage it. Buy them from a caravan, or weave cloth at a loom.`
5. its `stop_bleeding` job has a worker (T-1815): `Care: bandaging by {name}.`, before a hospital or a bed the fortress lacks, and in the normal color
6. no hospital zone exists: `Care: no hospital. Make one in Zones [z] > Hospital.`
7. the patient is not in a hospital bed and no hospital bed is free for them: `Care: no free hospital bed.`
8. no living dwarf has the `medicine` labor on: `Care: no one has Medicine enabled ([l] Labors).`
9. its `carry_patient` job is blocked `unreachable`: `Care: no one can reach it to carry it to its bed.`
10. its `carry_patient` job has no worker: `Care: waiting to be carried to the hospital.`
11. a treatment job of the patient's needs has a worker: `Care: {job} by {name}.` (`Care: diagnosis by Snorri Pinesong.`; the job words are bandaging, bone setting, suturing, wound cleaning, burn dressing, diagnosis, crutch fitting)
12. its `carry_patient` job has a worker: `Care: {name} is on the way to carry it to the hospital.`, and once in its arms `Care: carried to the hospital by {name}.`
13. a treatment job is blocked for a missing input: `Care: needs {item} ({n} in stock).`, with the count 13 reports as available
14. otherwise, while a need remains: `Care: waiting for a medic.`
15. with no need left: `Care: resting until healed.`

The line reads 19's heavy fire, 14's hospital zones and beds, 11's labor and job readers and 13's stock; it is broken at spaces to the panel width, the continuation rows indented under the text.

A tame animal has a `Care:` line in the same place while its `bandage_animal` job (17 § Animals) is open, the first of these that applies, the first two in the alert colour:

1. the job is blocked for a missing input: `Care: bleeding, and no bandage or cloth to bandage it. Buy them from a caravan, or weave cloth at a loom.`, the dwarf's words, so the `[v]` of the `NoDressing` line about an animal opens a view that says why it is dying;
2. no living dwarf has the job's labor (`animal_care`) on: `Care: no one has Animal care enabled ([l] Labors).`;
3. a dwarf has the job: `Care: bandaging by Sigrun Ashbrook.`;
4. otherwise: `Care: waiting to be bandaged.`

Any other creature, and an animal with no such job (unhurt, or its wounds bandaged), has no `Care:` line.

A dwarf's view (10's `creature › dwarf`) has, under the creature's rule:

- the identity line: the profession of the dwarf's highest skill as the units panel names it, `adult` or `child`, the name of the squad it serves in, and the titles it holds in the title table's order (`Miner · adult · The Hearthguard · Thane`, `Miner · adult · Thane, Warden`; 10 § Titles), as the workshop's worker picker names them. It is pinned at the top, so a title holder's titles are read at once, and too long for its row it wraps under itself, indented two cells, as the activity line does. The view has no `Title` line of its own below;
- the activity line and the `At` line; then, for a dwarf with an idea (10 § Inspiration), `Inspiration` and, of each idea, its name and thing in `artifact_gold`, a link to its page in Units, how long it has (`Answer within 28 days.`, `Held for 160 more days.`, how far the work is), and what it still wants, each line by its count and its name, and the bench when none stands ready (`It still wants 2 bronze bars, 1 totem, a forge.`, in the bad colour), or `All it takes is here.`;
- then `Needs` and the seven needs in 10's order, two to a row where the panel holds two (one otherwise): the name, a bar of `NEED_BAR_CELLS` cells filled as the need stands of `NEED_MAX`, and the whole number, 0 being satisfied. A need is drawn in the warning colour at or above its critical threshold, in the alert colour at or above its want threshold, and in the normal colour below (10 § Needs);
- `Skills`, each known skill with its level, its tier and a bar of `SKILL_BAR_CELLS` cells filled as the experience it has toward its next level stands of what that level needs (full at `SKILL_MAX_LEVEL`); a skill whose recipes roll quality (12 § Quality) then says what its level makes: the best tier its roll reaches and how often, of the roll's 41 draws, "Crafting 6 (Competent) ▓▓░░░ · fine 2 in 5", "masterwork 1 in 7" at 20. A chance under one in three reads "1 in N" (N the draws over those that reach it, rounded); a higher one in tenths, rounded and reduced ("2 in 5", "1 in 2", "9 in 10"); every draw, "masterwork always";
- the seven attributes in 10's order, each a short name and its whole value (`Str 61`), as many to a row as the panel holds;
- `Personality`, the dwarf's three traits by their names in the personality table (`Personality Stoic, Gregarious, Brave`);
- `Likes`, its one or two likes (15 § Likes), a material by its name and an item type by its plural (`Likes oak and great axes`); no line for a dwarf with none. The longest pair, `Likes deepsilver and short swords`, fits one row of the sidebar;
- `Productivity`, 10's `dwarves.productivity` as a percentage (`Productivity 85%`);
- the mood, its thoughts and the health lines;
- `Equipment`: what the creature holds, in this order: the weapon it fights with, the tool it works with, its shield, its armor from head to feet, its quiver and the ammunition of its launcher (`24 iron bolts`), each named by its material and type with its quality when that is not common, its enchantment's suffix part of its name; `Equipment none` when a dwarf holds nothing;
- `Wearing`: its clothing, body, legs, feet and over; `Wearing nothing` with none;
- `Relations`: its living close friends, closest first (10 § Relationships), then the count of its living acquaintances, then its grudges (`Relations friends: Brynja Coldhammer, Dis Cragsong; 12 acquaintances; grudges: Orm Ashbrow`; `1 acquaintance`), or `Relations none yet`. The friends are a few names, never a wall: an acquaintance is counted, not named;

A long line wraps under its text. Another creature has the `Equipment` line when it holds something, and the `Skills` line with only the fighting skills of its kit, each known one drawn as a dwarf's: the skill of each weapon it holds or carries (a hexer's wand gives `Runecraft`, a spare dagger `Dagger`), `Shield` with a shield, `Armor use` with armour, and `Dodge` with any of these. Look lists no craft, and nothing for the breakers' work, which reads no skill (a sapper's digging, a picklock's lock and a ram's blows go by 18's constants). A creature with no weapon, shield or armour, a beast such as a rockgnaw, has no `Skills` line. The dwarf's other lines are a dwarf's alone. Look assigns no title and edits no labor: titles are given in the units panel (`[t] title`) and labors in the labor panel.

Either view scrolls under its pinned lines, which stay (24 § Inspection): `PageUp` and `PageDown` move it a page less one row, and the wheel over the panel three rows a notch. While rows lie above, a dim `▲` is drawn at the right edge of its first scrolled row, and while rows lie below, a dim `▼` at the right edge of its last. It starts at its top again when Look shows another creature, another item, another tile, or another view.

Sections come from the inspector registry in this order: identity, activity, needs, skills, attributes, personality, likes, productivity, thoughts, health, equipment, relationships (dwarf; its titles are on the identity line); species, state, owner, pasture, condition, training, health, equipment (tame animal); species, state, huntable, health, equipment (wild animal); party, morale, role, leader, state, skills, health, equipment (hostile); type, material, quality, count, value, rot, maker, owner, flags, reserving job, contents (item); type, state, mode, links, owner, workshop orders (building); type, tiles, settings, room tier with breakdown (zone).

## Designate tool

```
│ Designate                          [x]  │
│ [d] Dig        [c] Channel          │
│ [w] Stairs       [r] Ramp               │
│ [s] Smooth     [e] Engrave          │
│ [x] Remove       [t] Chop trees       │
│ [g] Gather       [h] Harvest            │
│ [f] Traffic    [q] Cut ice            │
│ [S-b] Set a fire [S-k] Blast            │
│ Priority [-] 5 [+]   (1 first)          │
│ [Ctrl+Z] undo  [Del] clear              │
│ [p] last box to priority 5            │
│ Click 2 corners; [<] [>] levels.        │
│ S- is Shift                             │
```

The captions are short so that none is cut at the 36-column sidebar; the tool's full name stays in the status row ("Remove construction · priority 5 (normal)", "Gather plants", "Traffic (restricted)"), and the priority with its band (11 § Concepts: 1–3 urgent, 4–6 normal, 7–9 whenever). The footer is two whole lines ("[Ctrl+Z] undo  [Del] clear" and "Click 2 corners; [<] [>] levels.", the z-level keys named as they are bound; `Enter` sets a corner too). `[Del] clear`, by key or by click, takes the clearing box as a tool of its own.

Remove takes only constructions. A Remove box with none in it, over a building, built or planned, names the building and how it goes (`ui.status.none.remove_building`): "Remove takes down built walls, floors and stairs only. For Craftsdwarf's workshop #1: click it, then [x]."

With Blast chosen, a line under the priority chooses the charge, `Charge ◄ powder kegs ►` (then `blasting oil`, then `burst rune`), and the next sets its kegs and names the cube they clear: `Kegs ◄ 1 ►  clears 3×3×3`, for oil `Casks ◄ 1 ►  clears 5×5×3`; for a burst rune it turns the rune's facing instead, `Facing ◄ north ►  a line 5 deep`. The map shows that cube, or the rune's line (`▒` on the ghost's red), and its fuse zone's ring (`∙`) under the pointer on the current level. While the panel is open, every charge already packed shows its fuse zone the same way (23 § Compositor step 10), its face drawn as its keg.

`d` opens the panel with Dig chosen (`d` again closes it). The letters that open panels take `Shift` here (`panels.md`).

`[p]` (or a click on its row) gives the tool's priority to the tiles of the last box drawn that are designated, whether the box designated them or they were designated already (`SetDesignationPriority`), and names the box: `Stairs 1×1×20: priority 2 (urgent).`; with no box, or no remaining designation in it, it says so. A box drawn over designated tiles gives them its priority itself, and the status row counts them (`Dig: 12 designated, 4 re-prioritized.`).

After the first corner the status bar says what is missing (`Dig: click the other corner, or this tile again for just one · [Esc] lets go`; 24 § Input model). After it, or while dragging, the box's slice on the current level is inverted on the map and the status bar reads `Dig 12×4 (48 tiles), priority 5 (normal)`, or `Dig 12×4×3 levels (144 tiles), priority 5 (normal)` once the level differs from the first corner's (24 § Input model).

Stairs is the only stair tool: it chooses up, down or up/down stairs for each tile (24 § Input model). Hovering its caption shows "Stairs: click a floor for a down stair and the stair beneath it, or a wall for up/down; change level between the two clicks for a whole shaft." With no corner set, the status bar begins with what lies below the cursor: `Below: rock to z19, open air z18, cave floor z17. A stair here ends over open air at z18. · Stairs · priority 5 (normal) · [Esc] cancel` (24 § Input model, The way down). With the first corner set and the cursor still on it, the status bar reads `Stairs from z 12: click again, or change level ([<] [>]) for a shaft · [Esc] cancel`. A box that skipped tiles says how many and why, as every designation does: `Stairs: 14 designated, 3 skipped (2 already open, 1 under a building).`

## Build tool

```
│ Build                              [x]  │
│ [c] Constructions [f] Furniture     │
│ [w] Workshops     [m] Mechanisms    │
│ [t] Traps         [s] Special       │
│ ── Workshops ──────────────────────     │
│ ▶Butcher's shop                         │
│    1 table+1 stone (no table)           │
│  Carpenter's workshop   2 logs  (7)     │
│  Smelter       3 stone or block (10)    │
│  Still           1 barrel+1 stone (2)   │
│ Material: [x] any wood ▸ oak (9)        │
│ [r] rotate                              │
│ ── Ghost at the cursor: green ok,       │
│    red blocked: "needs a floor"         │
```

A footprint on saplings or shrubs is not blocked: the status bar says what the builder will clear ("Door · clears a sapling"; a drag counts them, "clears 3 plants"). A grown tree does not block a building either, except a construction: the status bar says how many trees the placement fells first ("Carpenter's workshop · fells 2 trees first", "Door · clears a sapling, fells a tree first"), and the ghost shows each such tile as a black `♣` on `ghost_ok`. The placement marks those trees for chopping, and the build waits until they fall. A grown tree blocks a construction, and the status bar says to chop it first.

The list gives up its rows for whatever is said under it (the material's best piece, what a magma workshop asks of it, what a caged creature wears, a building's note), so the last help line always stands on the panel's last row (in graphics mode the row over its frame's lower edge). What the stock lacks and what to do about it are wrapped, never cut.

A fortification says how it gives cover, dim and wrapped under the material, whole, as 16 § Ranged resolution, Cover, has it: "Stand beside it and shoot through: shots in at you hit 1 time in 4. A raider who stands beside it too shoots back as well as you do, so keep a ditch before it, or build it one level above their path." (`ui.build.note.fortification`; a building with such a note has a `ui.build.note.<id>` string). A drawbridge says "Lay it over a channel, its hinge edge on floor. Link a lever to it, for one mechanism more: pulled up, nobody walks in and no ram breaks it." A floodgate says "Shut, it holds water back, and it is built shut. Link a lever or a pressure plate to it to open it.", a lever "A dwarf pulls it, and what is linked to it moves. Each link takes one mechanism more.", a pressure plate "It moves what is linked to it when something steps on it, and again when it steps off. Its panel sets by whom, or by what depth of water. Each link takes one mechanism more.", a hatch "It lies over a stair down or the top of a ramp. Locked, nobody passes, and nothing falls through.", a spike trap "The spikes come up only when a lever or a pressure plate sends them up. Link one to it, for one mechanism more.", a blast trap "It goes off only by a lever or a pressure plate. Link one to it, for one mechanism more."

A drawbridge's size row reads "Size: 2 [width] × 1 [height]", and a click on each number or its word turns that one, as the bridge lies on the map. The row under it says which edge it hinges on, "[r] turn: hinge on the west", and the ghost has that edge drawn in the alert colour (glyph mode: `█` on its tiles). With no floor under it only the hinge's tiles are red, and the status bar says "its west edge must rest on floor: [r] turns it" (T-1748). A bridge one tile long is all hinge, and no turn helps it: "its west edge must rest on floor: make it longer, or [r] turns it".

A magma workshop (14 § Player-facing behavior) starts its material choice on the magma-safe material most in stock, and a line under the material, indented two cells, says whether the choice is magma-safe: `magma-safe` in the value colour, or in the alert colour `not magma-safe: [x] for slate or brick` (the magma-safe materials in stock) or `no magma-safe material in stock`; a click on it cycles the material as `[x]` does. The ghost is checked with the chosen material, so over magma it is red with `that material is not magma-safe` while the choice is `any`, blocks or a material that is not.

While the items of the chosen material hold a piece of fine quality or better, a dim line under the material names the best of them (`Best of these: a fine yew table.`), since the choice tells them apart by material alone. That piece is placed first: a placement of furniture names the finest free piece of the chosen material (of any material, the finest of the cheapest there is: a fine iron door is not given while there is one of pine, nor one that another build waits for by name, 14 § Placement 2) as its `pieceId` (14 § Placement 2) while there is one of fine quality or better, the next placement the next, and only then any of the rest.

What it will be made of: a placement of what is built of one unit of one thing (furniture, a wall, a floor) names the material after it, as the builds will take it once those that wait before them have theirs (14 § Placement 2, *Any material*): `Door placed: pine`, `Door ×3 placed: oak and iron`. It names nothing when the stock does not have them all, when they would be of more than three materials, or when more than forty builds of the same goods wait.

A workshop that may be built of blocks (a loom, a tannery: 14 § Placement, Workshops of stone) has `blocks` last in its material choice, and its `[r] rotate` line reads `Of logs: 2 logs, 200 ticks` or `Of blocks: 4 blocks, 300 ticks` for the choice made. The category captions are two columns, the first as wide as its longest caption (`[c] Constructions`) while the second still holds its own, so no category is cut. Build rows put the name before the inputs and their count; a row whose inputs and count do not fit beside the name wraps them under it, indented two cells, as the Workshop panel's recipes do. A wrapped row breaks only between words: each input stays whole with its number, the count stays whole, and a count that does not fit after the last input takes a row of its own ("Cage trap 1 mechanism+1 cage" / "(no mechanism)"). Only a single word longer than a whole row is cut at the row's end. An input with alternatives names every one of them, in the singular ("Straw pallet 3 fiber, straw or reed (4)", "Candle stand 1 block or bar (5)"); a single input reads in the plural of its count ("2 logs"). The figure in parentheses is the scarcest input's, every input and every alternative of each counted in available units (13 `countAvailable`): `no` and the first input none of which is in stock, named in the singular ("Still 1 barrel+1 stone (no stone)", "Kennel 2 logs+1 chain or rope (no chain or rope)"), `cloth kept for wounds` for an input that may be cloth whose build would wait for the dressings the fortress keeps (12 § Cloth kept for dressings: its other alternatives fewer than it takes, and the dressings left after it fewer than kept: "Cloth pallet 2 cloth or raw wool (cloth kept for wounds)"), and otherwise how many of the building the stock allows, the fewest any input allows ("(3)": three can be built). The statue's row reads `Statue / lamp` while a statue of glowstone is to be had: placed, it is a lamp (14 § Special buildings), and with glowstone chosen the status row calls it "Glowstone lamp". A category key opens its list with a row highlighted and nothing armed (status row 2: "Click a building to pick it, or ↑↓ and [Enter] · [Esc] back"); `Enter` or a click on a row arms the building, `Backspace` returns to the list. The ghost is centred on the map cursor, which follows the pointer and which the arrows move; commands use its north-west tile as origin. `Enter` places at the cursor. While the list is open and nothing is picked, the two help rows under the list say "── Click the building to place," and "or ↑↓ and Enter." in place of the ghost rows. Placing keeps the tool active until `Esc`. After a successful placement the ghost stays hidden while the pointer remains within the placed footprint, and status row 2 says "Carpenter's workshop placed" (the current building type), with any stock warning. A trade depot placed where some civilization's caravans cannot reach it says so in its place, and the log keeps it as an alert focused on the depot (20 § Movement step 6). A drag keeps its count and skipped-tile summary. The ghost stays hidden until the pointer leaves the footprint or another tool/type is chosen. The success text lasts until then, unless another notice replaces it; that notice does not restore the blocked ghost. A rejected placement still shows its refusal. Returning to the footprint after leaving shows the normal blocked ghost. Placement feedback is presentation state and is not saved.

Each category's list is A to Z by the buildings' names, so a building added by later content stands among the others (the Kiln between the Jeweler's workshop and the Kitchen); Constructions keep their content order, the floor first and the stairs together.

Workshops to research (12 § Studies): in a fortress that studies, the Workshops list holds only the workshops it knows, then a "Research" group: each workshop not yet known whose study is ordered, or whose host workshop stands with a trial's stuff in stock, in the studies table's order, then dim lines that count the others and are never chosen: those whose host workshop is not built yet ("16 more at workshops not built yet"), then those whose host stands with nothing in stock for a trial ("2 more with nothing in stock for a trial"). A study row is three lines: the workshop it opens, where it is studied, and its size in points with the trials it needs, what each uses and the stock of the first input ("30 points: 3 trials of 1 stone, 14 in stock"), or its points once ordered ("being researched · 20/60 points"). In graphics mode it has the picture of the workshop it opens. In graphics mode each study row is a card, edged as the Workshop panel's recipes are and brass when chosen, with a blank line under it, so one study's three lines do not run into the next's. A study row has no ghost: `Enter`, or a click on the chosen row, orders the study at the first built workshop of its host type and leaves the list open; a study ordered already says where it is ordered. While a study row is highlighted, status row 2 reads "Click it again to research it, or [Enter] · [Esc] back", or "Being researched · [Esc] back" for one ordered already. Under a chosen study the material and rotate rows give way to who makes its trials and `[Enter] research` (a button), or where it is being researched. A fortress that knows everything has no such group.

```
│ ── Workshops ──────────────────────     │
│  Carpenter's workshop   2 logs  (7)     │
│  Mason's workshop  2 stone or block (14)│
│ ── Research ───────────────────────     │
│ ▶Craftsdwarf's workshop                 │
│    at the mason's workshop              │
│    30 points: 3 trials of 1 stone, 14 in│
│    stock                                │
│  Mechanic's workshop                    │
│    at the mason's workshop              │
│    being researched · 20/60 points      │
│  16 more at workshops not built yet     │
│ Dwarves with crafts make trials at the  │
│ mason's workshop until the hall knows   │
│ it.                                     │
│ [Enter] research                        │
```

A workshop the fortress does not know (one typed by its key, or a ghost kept from before) ghosts red with "not researched yet: that is done at the mason's workshop", and `PlaceBuilding` is refused with "Craftsdwarf's workshop is not researched yet: that is done at the mason's workshop."

Placing many (types with a 1×1 footprint, except the hearth and the well): a left drag shows one ghost per tile of the rectangle, `▒` where the tile is valid and `x` where it is blocked, and the status bar reads `Door ×5, 2 tiles blocked`. Releasing places one per valid tile and reports the skipped tiles in one message: `Door ×3 placed, 2 tiles skipped: needs walls on two opposite sides`. A floor tile over open space is valid in a drag when a tile of the same drag beside it is (14 § Constructions, A span of floor): a line or box dragged across a river from its bank plans the whole span, and its floors are placed out from the bank, each after the one that holds it. A floor placed over open space (one, or a drag's) whose span ends at a grown tree says so, since the bridge leads nowhere until the tree falls: a tree beside one of the span's floors, on its level, with a way onto the span straight across from it (the near bank, a floor of the span, or a construction planned there). The status bar's words lead with "The floor ends at a willow on the far bank: fell it [d] [t] to cross." (`ui.build.bridge_tree`, the tree by its wood), and the log keeps it as an alert focused on the tree. A click is a drag that stays on its tile and places one. By keyboard, `Shift+Enter` marks a corner and `Enter` at the other corner places the lot; `Esc` drops the corner first.

Sealing in: a placement (one, or a drag's) whose finished buildings would block the way between some fortress dwarf and home says so, and is placed all the same: the player may mean it. Home is the hearth (the hall), else the wagon. The tiles the placement blocks (a wall's or a fortification's, every tile of a building that is not passable such as a coffin, a chest or a statue, and a workshop's impassable tiles; never a door, a hatch, a bridge or a floodgate), with those of every blocking building still planned or under construction, are taken out of 22's walker graph, and a dwarf who reaches home now and would not then is sealed (a dwarf on a blocked tile counts by the tiles beside it). The status bar names how many, where the first stands and from what: "Coffin placed · seals 4 dwarves at (28,20,z28) from the hall" (`ui.build.seals`, its home `ui.build.seals.hall` or `.wagon`), in the alert colour, and the log keeps it as an alert focused on that dwarf. A sealed dwarf whose side then runs to the map's edge under the open sky is shut out, not in, and is told apart: "Wall placed · shuts 3 dwarves out, at (52,40,z32)" (`ui.build.shuts_out`), after the ones sealed in when there are both; a soldier on duty is not counted among them. Only dwarves count. Before the click the status bar says it of the ghost, or of the drag's valid tiles, in the alert colour: "Wall · shuts 3 dwarves out", "Coffin · seals 4 dwarves from the hall" (`ui.build.would_shut_out`, `ui.build.would_seal`). That looks round the tiles first: while every tile beside them still joins the others within two tiles, as on open ground, nothing can be parted and the map is not searched; the answer is kept until the placement changes or `SEAL_PREVIEW_TICKS` pass. When the closing building is finished, the log names those left outside (24 § Announcements and the log, Shut outside).

Asked first (T-1827): a click, or a drag's end, whose finished buildings would leave dwarves with no way to the hearth, or home with no way to a built bed it reaches now or to more than half of the drink in store it reaches now, places nothing yet and asks `c_shuts_off`: "Statue: this closes the only way. 4 dwarves would have no way to the hearth. No way would be left to 3 beds and the drink in store. Place it all the same?" (`ui.build.ask.*`), the safe answer being No. Yes places it with the words below. Doors, hatches, bridges and floodgates never ask.

The rooms a placement shuts off are said too, after the dwarves, or alone with no dwarf shut away: the zones with ground home reaches now and none it would reach then, the first by id named and the rest counted. "Coffin placed · shuts off Tomb #1 at (30,20,z28)" (`ui.build.shuts_room`), and before the click "Coffin · shuts off Tomb #1", "Weapon rack · seals 2 dwarves from the hall · shuts off Stockpile #4 and 2 more rooms" (`ui.build.would_shut_room`, `ui.build.shuts_rooms_more`), in the alert colour, and after the click also an alert in the log, at the room with no dwarf shut away. A side that runs to the map's open edge is no room, and a zone that keeps some of its ground is not shut off.

With no dwarf and no room, the status bar alone says, before the click and after it, that the placement shuts the hearth's hall off from the map's open edge, "Wall · shuts the way out of the hall" (`ui.build.would_shut_way_out`), or a part of at least `SEAL_PART_TILES` tiles, "Statue · shuts the way to 20 tiles beyond" (`ui.build.would_shut_part`). When the finished thing does leave dwarves without the stores, the log says so within the hour (24 § Announcements and the log, Cut off).

Powder past a fire: a blast trap placed, or a charge laid with the blast tool, whose powder will be carried past a fire says so, and is placed all the same. The way looked at is the cheapest walker's way (22) from the nearest keg or cask the order would take to the site; a tile of it within the heat of an open flame or a workshop's fire (03 § Blasting, the hazards) is where it may go off. The status bar says it of the ghost and after the click, in the alert colour, naming the fire: "The powder will pass the kitchen at (46,40,z25). It may go off." (`ui.build.powder_way`; "fire" for flames), and the placement's log line is an alert at the site. A burst rune is no powder.

Out of stock: when the stock of an input does not cover what was placed with the tool, the two help rows of the panel and the status bar say so, and `o` (the Orders key; the second row is also a button) opens "Add order" preset to the item and the count:

```
│ 0 doors in stock: 5 will wait           │
│ [o] order 5                             │
```

The input counted is the scarcest at the type's first placement, the one the stock allows the fewest buildings of (the first of equals): a still placed with barrels in stock and no stone counts stone ("0 stones in stock: 1 will wait"). The count records units of that input not covered at each placement; placements on the same paused tick add up, and the waiting count is buildings waiting for those units. Of furniture of any material the pieces that other builds wait for by name are not in stock (14 § Placement 2). It clears on choosing another type, leaving the tool or taking the offer, and is not saved. The offered item is the first input alternative a recipe makes at a built workshop; Orders opens on that recipe with the waiting quantity. When no built workshop makes the item, the second row names what to build (`build a carpenter's workshop to make them`), leaving out a workshop whose own building takes the item unless the stock can build it (a mason's workshop, a kiln and a forge all need blocks to make blocks; a mason's workshop is named while there is stone to build it of), and `o` opens Orders as usual. The stock line names the input as the build row does, every alternative counted ("0 fiber, straw or reed in stock: 1 will wait"), and for an input with alternatives the second row names the one the workshop would make (`build a farmer's workshop to make fiber`). For stone or blocks, when no workshop that makes them is built and the stock cannot build one, the second row says where the rock is instead: `dig down to rock: the soil here is 4 levels deep`, the site's soil depth as the site panel gives it (03 § Local map generation stage 3); `dig into the rock for stone` on a site with no soil; `trade for stone or blocks` on a map with no site. Once the fortress has dug a tile of rock (03 `terrain.rockDug()`), it says to dig more instead, with how often a dug tile gives a stone in tenths of `MINING_STONE_DROP_PERMILLE` (`dig more rock: 3 in 10 tiles give a stone`; `dig more rock: every tile dug gives a stone` at 1000), and the first two standing orders that take raw stone, the fortress's in workshop order and then the global ones, as their rows read in Orders: `· stone goes to Mason's workshop #1 (≥30 Blocks); Craftsdwarf's workshop #1 (×951 Stone crafts)`. Other inputs no recipe makes (logs) show only the stock line.

## Game menu (Esc with nothing open)

```
        ┌────────────────────────┐
        │  Deepholm · Emberhall  │
        │  [r] Resume            │
        │  [S-s] Save            │
        │  [S-l] Load            │
        │  [S-o] Settings        │
        │  [S-n] Rename fortress │
        │  [S-x] Retire fortress │
        │  [S-a] Abandon fortress│
        │  [S-m] Main menu       │
        └────────────────────────┘
```

In graphics mode the keys are caps, the entries' words start in one column after the widest cap (`Resume` in line with `Save`), each Shift key's cap draws the Shift sign and its letter as a capital (⇧S, 24 § Graphical interface › Marks), and the blank row under the last entry stays blank; the glyph menu is drawn as above.

Strings: `ui.status.date`, `ui.status.pop`, `ui.panel.units.title`, `ui.tool.designate.*`, `ui.build.category.*`, `ui.menu.*`, `ui.game_menu.*` (the menu's title row and its entries); every label above is a key.

The status bar fits 80 columns. Row 1 keeps its field order and complete numbers, reducing spaces between fields before cutting any text; the help field stays at the right edge.

Zone drag and resize previews draw qualifying tiles as `▒` on green and rejected tiles as `x` on red. A selected room's open-border tiles draw `x` on red, alongside the panel's "Not enclosed: N open border tiles" explanation. Both palettes use the same glyphs, so these states remain distinguishable without colour.
