# Wireframe: Embark

**Owner:** `ui/screens/embark` · **Depends on:** [`../../02-systems/02-embark-and-loadout.md`](../../02-systems/02-embark-and-loadout.md), [`../../03-content/embark-catalog.md`](../../03-content/embark-catalog.md)

```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ Embark at Greenhollow            [1] Dwarves   [2] Supplies   [3] Animals    [p] Presets │
├──────────────────────────────┬───────────────────────────────────────────────────────────┤
│ ▶ Ketil Ironvein       10/10 │ Ketil Ironvein                         [n] rename         │
│    Mining 5, Building 3 +1   │ Male · 34 years                        [r] reroll 25 ☼  │
│   Brynja Coldhammer     8/10 │ Str ▓▓▓▓░ 61  Agi ▓▓▓░░ 48  Tou ▓▓▓░░ 55  End ▓▓▓▓░ 63    │
│    Masonry 5, Mechanics 3    │ Wil ▓▓░░░ 40  Wit ▓▓▓░░ 52  Cha ▓▓▓░░ 47                  │
│   Orm Ashbrow          10/10 │ Stoic · Gregarious · Patient                              │
│    Farming 5, Brewing 5      │ ── Skills (points left: 0) ─────────────────── [/] find ─ │
│   Solveig Deephand     10/10 │   Animal care     [-] 0 [+]  ·····                        │
│    Cooking 5, Herbalism 3 +1 │   …                                                       │
│   Halvar Grimshield    10/10 │   Axe             [-] 2 [+]  ▓▓···                        │
│    Medicine 4, Crossbow 3 +1 │   …                                                       │
│   Tova Emberheart       0/10 │   Building        [-] 3 [+]  ▓▓▓··                        │
│    no skills yet             │   … (every skill offered at embark, A to Z)               │
│                              │ ▶ Mining          [-] 5 [+]  ▓▓▓▓▓                        │
│ [Tab] list  [↑][↓] select  [+][-] points  [0] clear  [/] find skill                     │
├──────────────────────────────┴───────────────────────────────────────────────────────────┤
│ Fortress name [ Emberhall__________ ]        Budget 1,600 ☼   Spent 1,478   Left 122     │
│ [Enter] Embark   Unspent skill points: Tova Emberheart 10                [Esc] Back      │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

Each dwarf takes two lines in the party list: the name and points spent, then the dwarf's skills, highest first, as many as fit and a count of the rest ("Masonry 5, Mechanics 3 +1"), or "no skills yet". A party too long for two lines each takes one line each; the list scrolls.

The skill list holds every skill offered at embark, A to Z, the same for every dwarf.

## Choosing

Skills, supplies and animals are chosen the same way (T-1496).

- **Nothing moves.** A list has one order, the skills A to Z and the catalog as [embark-catalog.md](../../03-content/embark-catalog.md) lists it, group by group, whatever is chosen and whichever dwarf is selected. The cursor stays on its row when another dwarf is selected and when a find ends. The one list whose rows depend on what is chosen is Chosen (§ Finding things): a line taken to 0 there stays, grey, until the pointer leaves the list or a key other than `+` `-` `0` is pressed.
- **What is not chosen is grey**: the name, the price, the number and the group's name are in `text_dim` (#808080, 5.3:1 on glyph mode's black and 4.6:1 on graphics mode's dark stone), and in graphics mode the picture shows `GUI_FADED_ICON_ALPHA` (0.46) of itself. What is chosen has its name in the text's white, its price and number in the value colour and its picture whole. In graphics mode the row with the focus lies on brass, where that grey could not be read: there it is #BABABA (5.0:1).
- **One press.** A press anywhere on a row adds one and puts the cursor on it; a right press takes one away. `[-]` and `[+]` do as they say; a dim `[-]` does nothing, and a dim `[+]` says why. A row pressed and held repeats, first after `EMBARK_REPEAT_FIRST_MS` (340), then every `EMBARK_REPEAT_MS` (80), until the button is let go, the pointer leaves the row, or nothing more changes.
- **Boxes.** Each skill has a box for every level it can have at embark, those it has filled (`▓`, the others `·`; pips in graphics mode). A press on a box sets that level; on the box of the level it has, one less. With too few points it goes as far as they reach: "{name} had only 2 points left."

**What the party brings.** While a new game studies (`02-systems/12-workshops-and-professions.md` § Studies: `STUDIES_AT_EMBARK`) and the screen is not in testing mode, the Dwarves tab says what the crafts bring, from the content alone (a skill's workshops through 12's `bringsOf`):

```
│   Solveig Deephand     10/10 │   Masonry         [-] 5 [+]  ▓▓▓▓▓
│    Cooking 5, Herbalism 3 +1 │ ▶ Mechanics       [-] 5 [+]  ▓▓▓▓▓  brings the mechanic's workshop
│                              │   Medicine        [-] 0 [+]  ·····
│ ── The party brings ──────── │   Metalcrafting   [-] 0 [+]  ·····  at 5: the forge
│   Mechanic's workshop        │   …
│    Ulf Darkbeard             │
│   Every hall can build the   │
│   carpenter's workshop, …    │
```

- Beside a skill's boxes, two cells past the last, a skill at `CRAFT_KNOWN_LEVEL` or more that brings workshops says "brings the {workshops}" in the good colour; one below it that would says "at 5: the {workshops}" in dim. The workshops are named in the buildings table's order, "the smelter and the wood furnace". A skill that brings nothing says nothing.
- Under the party, a blank row below it, the rule "The party brings", then each workshop type the party brings, in the buildings table's order: its name in the good colour and under it, dim, the dwarves who bring it; with none, "nothing more" in dim. Then, dim, "Every hall can build the carpenter's workshop, kitchen, mason's workshop and still.": the workshop types no study opens, wrapped to the party list's width. It stands beside the skill list, so what it says never changes how many skills are in view; rows that do not fit are left off.
- In the presets menu each preset whose party brings workshops has a second row under it, two cells in, in the good colour: "brings the mechanic's workshop, the smelter and the wood furnace" (Miner's Guild), "brings the forge" (Warband). Balanced and Farmstead bring nothing and keep one row. The row is part of its option: the mark, the highlight and a click cover both.
- In graphics mode each workshop's picture (`building:<type>`, one cell) stands before "brings", one a workshop with a blank after them; a workshop row of "The party brings" has its picture in the cell after the mark's, where a dwarf has its portrait; a preset's second row has its workshops' pictures before its text.

A new game on the test site, a fortress that knows everything and testing mode show none of it, and the screen is drawn as it is without studies.

Supplies tab:

```
├──────────────────────────────────────────────────────────────────────────────────────────┤
│ /filter: [ _______ ] All │ Tools │ Food │ Drink │ Seeds │ Materials │ Furniture │ Chosen │
│ ▶ Iron anvil              270 ☼  [-]  0 [+]             Tools                            │
│   Iron axe                144 ☼  [-]  1 [+]  =  144     Tools                            │
│   25 copper bolts          60 ☼  [-]  1 [+]  =   60     Tools                            │
│   Crossbow                 36 ☼  [-]  1 [+]  =   36     Tools                            │
│   Iron pick               108 ☼  [-]  2 [+]  =  216     Tools                            │
│   Quiver                   22 ☼  [-]  1 [+]  =   22     Tools                            │
│   …                                                                                      │
│ Hint: two picks and one axe are the minimum for a working start.                         │
│                                                                                          │
│ [←][→] group  [↑][↓] select  [+][-] count  [0] none  [/] find  [l] loadouts              │
```

Under the groups stands the site's "Scarce here (dear from caravans): wood, clay, honey, peat." (`ui.site.scarce`, the world map's own line, `ui/site-words.ts`), wrapped to two lines at most, where some entry of the catalog is made of a material the site lacks (20 § The scarcity price); elsewhere (a temperate forest, which lacks sand and salt) there is no line. Each such entry says `scarce here` (`ui.embark.supply_scarce`) after its cost and its group, before `4 at most`.

On the supplies tab the hint turns over every `EMBARK_HINT_SECONDS` (5) of real time and on each tab change, through "Hint: two picks and one axe are the minimum for a working start.", "Hint: wild beasts come in the first season. Bring an iron spear for each soldier, not a club." and "Hint: bring linen. Without cloth or bandages no wound can be bandaged, and a deep cut bleeds to death.", in that order; the last only while the wagon holds neither cloth nor bandages. It has two lines, so a longer one wraps whole at 80 columns. A selected entry's note or unavailable condition takes its place.

Attributes use up to five cells, filled with `floor(value × barCells / ATTRIBUTE_MAX)`; a skill has one box per level (§ Choosing). Supply groups and animal notes come from the catalog's `category` and `note`; an entry whose temperature condition fails has both its controls dim, and shows that condition when it is selected or pressed.

Animals tab: rows `species · sex · price · [-] n [+]`, with a note line for species needing pasture or nest boxes. The `max` per entry disables `[+]` at the limit, and a line at its limit says so after its cost, supplies and animals alike: `4 at most`.

Presets menu (`p`): Balanced, Farmstead, Miner's Guild, Warband, each with its total and a one-line description, the main skill of each of its dwarves (the highest; on a tie the one the preset names first), a skill shared by several counted once ("Balanced 1,478 ☼ Mining x2·Woodcutting·Masonry·Farming·Cooking·Medicine"). The screen opens with the last embark's preset applied (saved with the settings, kept by Reset to defaults and not shown in Settings): the preset chosen last, or the testing preset when that embark was in testing mode; before the first embark, or when that preset no longer exists, `balanced`. An embark from a loaded loadout in normal mode leaves the remembered preset as it was (T-672). The menu opens on the preset the loadout started from and is at most `EMBARK_PRESETS_WIDTH` cells wide (24 § Tuning constants). Choosing replaces skills and supplies after a confirm if anything was edited: a line over the footer, "Replace your changes with Farmstead?  [y] Yes  [n] No", which takes every key and click, all but `y` and a click on `[y] Yes` being a No. After the presets and the testing one (§ Testing mode), "Start over" ("no skills, an empty wagon") takes every skill and every line away, in the mode the screen is in, asking "Start over with no skills and an empty wagon?" if anything was edited. Its last option, "Saved loadouts" with the number saved, opens the saved loadouts panel. In glyph mode the open menu has a line round it (its field is the top edge, and its foot a row under the last option), so the dwarf card's text beside it never reads as part of an option.

In graphics mode (`02-systems/24-ui-and-input.md` § Graphical interface › Screens outside the fortress) the screen keeps its cells, words, keys and clicks, and adds pictures in the blank cell after each row's `▶`: a party dwarf's portrait (one cell, from the looks its name gives it, so it looks the same once it has arrived), a skill's icon (`icon:skill/<skill>`), a supply line's item in its material's colour and an animal line's species (`item:<item>`, `creature:<species>`, each over its glyph in that colour, which shows when it has no picture yet), and an Items line's item. The Supplies and Animals tabs' lines are two rows tall, their picture two cells square after the `▶` and their name a blank past it, the price, the count's field and its total on the first row; a page holds half as many lines. The row with the focus is on brass, and the row under the pointer washed, over all of its cells (a supply line's are 75). The Items tab's lines keep one cell. A row inverted as the focused list's selection is on brass; the Supplies tab's groups are tabs, the one shown joined to the list; the tabs, buttons, bars and key caps are as everywhere; the saved loadouts panel is a stone panel titled by its title, its selected loadout on brass.

## Finding things

- **The keys line.** The body's last line names each tab's keys: `[Tab] list  [↑][↓] select  [+][-] points  [0] clear  [/] find skill` on Dwarves (with `[PageUp][PageDown] dwarf` after `select` where the line has room), `[←][→] group  [↑][↓] select  [+][-] count  [0] none  [/] find  [l] loadouts` on Supplies, `[↑][↓] select  [+][-] count  [0] none  [/] find` on Animals. Where the line has room (a 1920 window) it ends with what a click does: `click a skill to add one`, or `click a row to add one`. A key that did nothing says why on that line until the next key or click: "No skill points left for {name}: lower another skill first.", "{skill} is at most 5 at embark.", "At most {max} of {entry} at embark.", "Not offered here: {condition}."
- **Finding a supply or an animal.** `/` (on Supplies or Animals) starts a new find in the `/filter:` field on Supplies; each typed word must appear in an entry's name or its group's name, in any order and case ("thread", "war dog", "seeds"). A find lists matches from every group, animals too, group by group, each line naming its group after its cost; no group is marked in the bar while a find is in use. `Enter`, `Tab`, `↑` or `↓` hand the keys back to the list with the find kept; `Esc` in the field, or on the list while a find is in use, empties it, leaving the cursor on the row it was on; choosing a group ends it. With no match the list reads "Nothing matches "{text}".".
- **Finding a skill.** On Dwarves, `/` starts a find over the skill list, in a field at the right end of the skills rule (a `[/] find` caption until it is in use); it works as the supplies find over skill names, but `Tab` goes on from it to the dwarves: `Tab` goes round the dwarves, the skills and the find field, and `Shift`+`Tab` goes from the field to the skills and from them to the dwarves. On the Items tab of testing mode, `/` is the same find over the selected field's choices (§ Testing mode). So `/` finds on every tab, and `Esc` empties a find before it leaves the screen.
- **The whole catalog.** The supplies bar begins with All, the view the tab opens on: every supply, then the animals, each naming its group.
- **The chosen lines.** The bar ends with Chosen, every line with a count, supplies and animals, group by group, each naming its group, to review and trim the whole loadout in one place; "Nothing chosen yet." when empty. `←` `→` cycle All, the groups and Chosen, wrapping.
- **A dwarf's name.** `n` types it in place of the name over the skills; `Enter` keeps it, and so does a click or a turn of the wheel elsewhere; `Esc` leaves the name as it was.
- **Quantities.** `+` `-` (and `=`) step the selected skill or line by one; `0` sets it to none. The mouse does the same (§ Choosing); a control at its bound is dim.
- **Scrolling.** The mouse wheel scrolls the list under the pointer by `EMBARK_WHEEL_ROWS` (3) rows a notch, keeping the selection in view, so every skill is within reach of the mouse at 80 × 50 cells. `PageUp` `PageDown` move the selection a page; on Dwarves they go to the last or the next dwarf from either list, wrapping, and `←` `→` to the party and to the skills. A Supplies or Animals list longer than its window has a scroll bar at the right edge; a press on it jumps there.
- **Leaving.** `Esc` (or the Back button) after any edit asks "Go back to the world map? The skills and supplies you have set here are lost." (`c_leave_embark`, default No); with no edits it goes back at once.

## Saved loadouts

`l`, or the presets menu's last option, opens the saved loadouts panel over the body (`02` § Loadouts). `l` works on every tab, and while the presets menu is open (it closes the menu). It is modal: while it is open it takes every key, and a click outside it closes it.

```
│  Saved loadouts                                                                         │
│  ▶ Deep start                          1,620 ☼  over budget                             │
│    Farm start                          1,210 ☼                                          │
│                                                                                         │
│  Loaded Deep start. It costs 1,620 ☼, 120 ☼ over the budget here: trim it to embark.   │
│  [s] Save current  [Enter] Load  [n] Rename  [x] Delete  [Esc] Close                   │
```

- Rows are the saved loadouts by name, each with what it costs at today's prices; one that costs more than this site's budget says "over budget", and a testing loadout (02 § Testing mode) says "testing". `↑` `↓` select, a click selects and a click on the selected row loads it. With none saved the list reads "No saved loadouts yet: [s] saves the current one."
- `s` asks for a name in the `text_input` dialog, "Loadout 1" (the first number not taken) by default; a taken name asks `c_overwrite_loadout`. `Enter` loads the selected loadout (after `c_load_loadout` when anything was edited), `n` renames it (a taken name is refused and the panel says so), `x` deletes it after `c_delete_loadout`, `Esc` closes the panel.
- The line above the captions says what the last action did. After a load it lists what was left out or lowered ("No longer in the game, left out: …", "Not offered here, left out: …", "Lowered to the limit: …", "Skills for 2 more dwarves than the party were left out.") and, when the loadout is over this site's budget, "It costs 1,620 ☼, 120 ☼ over the budget here: trim it to embark." The footer's budget line and the Embark reason show the same overspend until it is trimmed.

Validation display: the Embark button is dim with a reason line when over budget ("Over budget by 44 ☼"), when a dwarf has more than 10 points, or when the name is empty. With no reason, the line names the dwarves with points left, which are lost at embark ("Unspent skill points: Tova Emberheart 10, Orm Ashbrow 2"), and after them the money left over, while the cheapest thing sold could still be had for it ("122 ☼ left to spend: lost at embark."). Over budget, the budget line reads "Budget 1,500 ☼   Spent 1,544   Over 44" in red. Embarking with no pick, no axe, no food item or no drink item asks first, one question for each, in that order ("Embark without a pick?", "Embark without an axe?", "Embark with no food?", "Embark with no drink?"; confirmations `c_embark_no_pick`, `c_embark_no_axe`, `c_embark_no_food`, `c_embark_no_drink`, default No). After them every embark, in testing mode too, asks "Embark now?" with the party and its cost on one line ("Embark now? 7 dwarves, spent 1,478 of 1,500 ☼."; in testing mode "Embark now? 7 dwarves, spent 1,478 ☼ in testing mode."; confirmation `c_embark`, default Yes, so a deliberate `Enter` `Enter` embarks and a stray `Enter` starts nothing). `n` or `Esc` goes back to the screen with nothing lost. `Enter` and the Embark button ask alike.

At 80 columns the header reduces tab and preset spacing so every caption and its mouse target fits. The reroll caption is `[r] reroll 25 ☼`. Budget, Spent and Left (or Over) align against the right edge, never over the name field; when they would not fit, the gaps between them close to one space, so their digits are never clipped. The supplies bar's separators close to `│` when the spaced bar would not fit. The party list's skills line, the keys lines and the presets menu fit 80 columns whole. Attribute bars use up to five cells, reducing their width when necessary to preserve the complete attribute numbers and spacing. On the large-text grid of graphics mode (fewer than 80 columns) the screen lays out narrower as `02-systems/24-ui-and-input.md` § Graphical interface › Graphical layouts says: the tabs on the row under the title, a narrower party list, and the keys line over two rows.

## Testing mode

The bottom line is the switch: `[t] Testing mode: off` with "For trying features: no budget, any dwarves and items." in dim; on, `[t] Testing mode: ON` with "No budget or limits. The fortress is marked as testing." in the bad colour; both fit 80 columns whole, and the title reads "Embark at Greenhollow (testing)" in the same colour. The presets menu lists "Testing fortress" after the four normal presets, with "· no budget" where the others have their total (02 § Testing mode).

In testing mode the footer reads "Budget unlimited (testing)   Spent 1,478" and names no unspent points; the Dwarves list shows each dwarf's points with no limit, scrolls, and keeps its last row above the keys line for `[a] add dwarf  [x] remove`; the skill list holds every skill, to 20, under "Skills (testing: up to 20)", and its keys line reads `[Tab] list  [+][-] level  [0] clear  [*] to every dwarf  [/] find skill`, where `*` gives every dwarf the selected dwarf's level of the selected skill. Supplies and Animals ignore `max` and temperature conditions; `+` and `-` step by 1 to 10, by 10 to 100 and by 100 beyond, to 999.

Items tab (`4`, testing mode only):

```
├──────────────────────────────────────────────────────────────────────────────────────────┤
│ /filter: [ __________ ] Any item, any material: ←→ change [a] add [x] remove.           │
│ ─── New item ─────────────────────────────────────────────────────────────────────────── │
│   Item       ◄ staff ►                                                                   │
│   Material   ◄ steel ►                                                                   │
│   Quality    ◄ superior ►                                                                │
│   Stone      ◄ garnet · Emberbolt ►                                                      │
│ ▶ Count      [-]   3 [+]   [a] add                                                       │
│ ─── Items to bring (1 lines) ─────────────────────────────────────────────────────────── │
│   3 x superior steel staff · garnet (Emberbolt)              [-]   3 [+] [x]             │
```

`↑` `↓` (or the wheel) move through the form's rows and then the lines; `←` `→` (or `+` `-`, or a click on `◄` `►`) change the selected row: the item (every `items` row, by name), the material (those that suit the item first, then the rest, marked "(unusual)"), the quality (poor to masterwork), the stone of a wand or a staff ("garnet · Emberbolt") or the enchantment of a weapon, armor piece or ammunition ("of blaze · ruby"), labelled Stone or Enchant by the item, and the count. `/` starts the same find as on the other tabs, here over the selected row's choices: typing narrows them to those whose name holds the text and moves the row to the one whose name or id is the text, else to the first of them ("steel" is steel, not star steel); `Esc` empties it; moving to another row clears it. `[a]` adds the line (a line of the same kind grows instead); on a line, `+` `-` change its count and `[x]`, `x` or `0` removes it.
