# UI: Keymap, Screens, Panels, Hints

**Owner:** content (`keymap`, `hints`, `tutorial`, `milestones`, `strings` index) · **Depends on:** [`../02-systems/24-ui-and-input.md`](../02-systems/24-ui-and-input.md), [`../02-systems/23-rendering.md`](../02-systems/23-rendering.md)

## Screens

| id | Purpose | Enter from | Leave to |
|---|---|---|---|
| `intro` | The animated intro, in the style the Intro style setting names ([deep-intro.md](deep-intro.md), [intro.md](intro.md)) | start (Intro at launch), main_menu › Intro | main_menu |
| `main_menu` | New world, Tutorial, Continue, Load, Legends, Settings, About, Intro, Playground | start, intro, fortress menu | any |
| `playground` | Choose the site of a playground: Meadow and hills, Forest, Inside the rock (`02-systems/24-ui-and-input.md` § Playground) | main_menu › Playground | fortress, main_menu |
| `world_gen` | Seed, size, generate, preview | main_menu › New world | world_map |
| `world_map` | Choose a region | world_gen | embark, main_menu |
| `embark` | Party, supplies, animals, name | world_map › Embark | fortress |
| `fortress` | The game | embark, load | legend, main_menu |
| `trade_session` | Modal exchange | fortress (depot panel › Trade) | fortress |
| `labor_manager` | Every dwarf's labors, the labor priorities, profession templates | fortress (labors panel › `Enter`; units panel with marked dwarves) | fortress |
| `far_map` | The land about the hall and the far places it has heard of, close up | fortress (Our raids › `w`) | send_sortie, fortress |
| `send_sortie` | A party for a far place: who goes, what they do, how it may go | fortress (Our raids › `Enter`, `s`), far_map | back |
| `muster` | Somebody has not come to the muster: go, wait or call it off | fortress (by itself, or Our raids › `a`) | fortress |
| `tale` | The tale of a raid, and its fight to watch again | fortress (Our raids › `t`, a click on one that is over) | fortress |
| `legend` | A finished fortress's record | fortress end, main_menu › Legends | main_menu |
| `settings` | Keys, palette, auto-pause, hints, autosave, master volume and mute, music, sounds, ambience | main_menu, fortress menu | back |
| `load` | Saves and autosaves | main_menu, fortress menu | fortress |
| `confirm` | Yes/No dialog | anywhere | back |
| `text_input` | A single text field | rename, save name | back |

## Fortress panels

| Hotkey | Panel | Owner | Contents |
|---|---|---|---|
| `d` | Designate | 03 | designation kinds, priority, undo |
| `b` | Build | 14 | categories, types, material choice, orientation |
| `z` | Zones | 14 | the menu: kinds of zone to make and the list of zones; a zone's settings in its place |
| `u` | Units | 10 | dwarves table, labor grid toggle, titles |
| `l` | Labors | 11 | labor grid and labor priorities |
| `j` | Jobs | 11 | open, claimed, blocked jobs with reasons |
| `o` | Orders | 12, 11 | work orders across workshops; standing orders |
| `s` | Stocks | 13 | category tree with counts and values; forbid, dump, melt |
| `m` | Military | 16 | squads, alert |
| `n` | Animals | 08, 09 | tame, wild and bestiary tabs, huntable toggles |
| `t` | Threats | 18 | parties, renown, schedule preview, Deep gauge |
| `c` | Civilizations | 20 | reputation, schedule, requests, depot |
| `p` | Population | 21 | cap, eligibility |
| `e` | Mood | 15 | the thoughts held by most dwarves, then every dwarf's tier and top thoughts |
| `a` | Log | 24 | announcements with filters; combat tab |
| `k` | Look | 24 | the tile list of the tile under the cursor |
| `f` | Overlays | 23 | overlay toggles |
| `y` | Calendar | 06 | the date, the season and the weather |
| `r` | Our raids | 27 | who is out, the far places the hall has heard of, how the last raids went |
| `?` | Help | 24 | keymap, legend of glyphs |
| `F12` | Debug | 24 | timings and counters |

Jobs: `Tab` moves the cursor between the job list and the "Orders waiting" rows (`↑↓` move over them, `Enter` opens Orders on one); `[/]` or a click focuses target-name/worker text; Enter or Esc finishes typing. `[l]` or a click cycles labors with jobs, `[s]` or a click cycles all/open/claimed/blocked. Stocks: `[/]` or a click focuses category/item/material text; Enter or Esc finishes typing. These controls also appear in Help.

Stockpile inspector: `[i] link` or its button starts choosing a source stockpile on the map; click it or Enter at the cursor, Esc or right click cancels. `[x] unlink` or its button opens named linked sources; arrows or click select and centre, Enter or the unlink button removes just that link, Esc or Cancel returns. Delete or `[Del] remove zone` removes the stockpile zone with its existing confirmation. Other zone inspectors retain `[x] remove zone`. Panel letters still switch panels inside both link modes; Help lists these actions.

Animals, Tame tab: `[c] cap` or click cap opens its inline number field: digits type, `+`/`-` step by one (Shift by ten), Enter or Set submits, Esc or Cancel discards; 0–100, no wrapping. Panel letters remain available.

Animals, Tame tab: `[t] train` or its button opens War/Hunting; arrows and Enter, or click a choice; Esc cancels. Panel letters still switch panels inside the choice. Help lists this action and `Esc` then `[S-n] Rename fortress` from the game menu, also available by clicking its row and entering a name in the text input.

## Keymap (defaults)

Every row of the tables below is a binding that Settings › Keybindings can change; the keys of § Fixed keys are the only keys the game reacts to that are not here. Each table is one context: the screen, panel or panel state in which its keys act, named by its heading in the editor and in Help.

Key notation: `Ctrl+S` and `Shift+Tab` are a key with modifiers; `arrows` are the four arrow keys; `1`–`9` binds every digit between its two ends; `[w]` is an accelerator letter of a panel, bound to the letter, which also takes it with `Shift`; `[S-d]` is an accelerator kept on `Shift`+letter, which the bare letter does not reach (§ Panels). A key written without `Shift` also takes a shifted press (arrows with `Shift` move ten, `+` with `Shift` changes ten), unless the context binds the shifted key itself (`Shift+Tab`).

### Global

| Key | Action |
|---|---|
| `Esc` | cancel tool → close panel → game menu |
| `Space` | pause / resume |
| `+` `=` | speed up (1× → 2× → 4×) |
| `-` | speed down |
| `F5` | quick save |
| `F9` | quick load (confirm) |
| `Ctrl+S` | save menu |
| `F12` | debug panel |
| `?` | help |
| `Tab` | toggle sidebar |
| `Ctrl+Z` | undo last designation batch |
| `Ctrl+M` | music on / off |
| `Ctrl+Shift+M` | all sound on / off (mute) |
| `F6` | glyphs / graphics display |
| `F1` | skip the tutorial step |
| `Shift+F1` | end the tutorial |
| `Shift+F3` | playground: an hour later |
| `Shift+F4` | playground: the next season |

The music key and the mute key act on every screen, not only the fortress: a screen that does not use the key passes it on, and a text field that is typing in or a key being captured in Settings › Keybindings keeps it. The display key acts on every screen the same way. The playground keys act only in a playground (`02-systems/24-ui-and-input.md` § Playground); in a fortress they do nothing. They are kept on `Shift`, so the plain function keys stay free for rebinding beside them.

### Map

| Key | Action |
|---|---|
| `←` `→` `↑` `↓` | pan or move the map cursor (`Shift`: 10) |
| `<` `,` | z-level down |
| `>` `.` | z-level up |
| `Home` | center on the hearth (or wagon) |
| `End` | go to the newest danger (the raiders while their banner shows) |
| `v` | the tale of a party that is home, while its line stands; else what the hall is at |
| `h` | keep everyone out of a cavern with a beast about until it is gone, or let them back |
| `Ctrl+↑` / `Ctrl+↓` | zoom in / out |
| `Ctrl+←` | turn the camera a quarter left |
| `Ctrl+→` | turn the camera a quarter right |
| `k` | look at the mouse (or map center) |
| `Enter` | act at the map cursor |
| `1`–`9` | with a designation or zone tool: set priority |
| `r` | with a building tool: rotate |
| `x` | with a building tool: cycle material; with none: leave the dead where a beast is about, or take that back |
| `Delete` | with a selection: cancel designations / remove zone / cancel building |
| `w` | playground: the erase tool |

`End` goes to the newest danger, marked: in graphics mode, while a raid's banner shows, where its `Go there` goes (the party where it is now); otherwise the wild beast hunting or attacking the fortress that is nearest its quarry; otherwise the place of the newest danger line, or line of a dangerous animal's arrival, that has one (`02-systems/24-ui-and-input.md` § Graphical interface › The alert moment).

In a playground `w` arms the erase tool, and `w` again or `Esc` puts it away (`02-systems/24-ui-and-input.md` § Playground); in a fortress the key does nothing.

With the map cursor shown (a tool armed, or a panel asking for a tile or a creature), the arrows move the cursor instead of panning, and `Enter` acts at it; with a building tool that places many, `Enter` with `Shift` sets a corner. In the Build list `Enter` picks the highlighted building and, with a building armed, `Backspace` returns to the list. See `02-systems/24-ui-and-input.md` § Rules (input model).

### Panels

The keys every list, menu and chooser shares: the fortress panels and their choosers, the labor manager, the trade session, the game menu, the legend screen and the menus outside the fortress.

| Key | Action |
|---|---|
| `↑` `↓` | move selection |
| `PageUp` `PageDown` | scroll |
| `Enter` | activate |
| `Tab` / `Shift+Tab` | next / previous field |
| `[letter]` | accelerator shown in brackets |
| `/` | focus the filter field |
| `Backspace` | back within nested menus |
| `←` `→` | move across, or change the focused value |

The open panel's own letters come first (D-253, which replaces D-U2's "panel hotkeys always win"). While a panel is open, a letter that the panel binds (in its current state: the zone inspector before the zone types, a map selection's keys) does the panel's action, even when the action does nothing at that moment; any other letter of § Fortress panels opens its panel, and the open panel's own letter closes it unless the panel binds that letter (Designate binds `d`: `d d` chooses Dig). `Esc` backs out one step, so `Esc` and then a letter reaches any panel; the sidebar's panel strip and the mouse always do. No panel binds bare `k`, so Look is one key from anywhere. While a building tool is armed its turn key `r` turns the building and does not open Our raids. When a panel closes while one of its tools was armed, the status row shows a notice ("Designate closed · [d] opens it again", naming the panel and its key; also for Build and Zones). `Shift` is kept for the actions that destroy or are hard to undo (set a fire, dump, melt, slaughter, suspend, kill, and the game menu's rows but Resume), for the compost heap (so that `k` stays Look), and for a key's second variant (`Shift+Tab`, `Shift+↑` `Shift+↓` in Orders, `Shift+F1`, `Shift` held for ten); every other panel key is a bare letter, and a bare letter also takes its press with `Shift`. A letter with `Shift` never opens a panel. The first time a panel's letter acts where it is also a panel letter, the hint `hint_panel_letters` says so. Only a focused text field (a filter, a name, the order picker's `Find`) takes letters as text.

A caption that names a key (`[t] train`, `[x] cancel`, a hint's `[d]`) shows the key its binding has now.

Every destructive single-key action asks through the confirmation dialog first, default **No** (§ Confirmations): melt, dump, slaughter, suspend, take apart, disband, remove (a zone, a work order), release (a caged creature). Undoing a mark (resume, unmark) does not ask.

### Map selection

The keys of a rectangle dragged with no tool (§ Mouse); `Delete` is the Map context's.

| Key | Action |
|---|---|
| `[f]` | forbid everything on the selected tiles |
| `[S-d]` | dump everything on the selected tiles (confirm) |
| `[t]` | move the goods on the selected tiles to the depot |

### Designate panel

| Key | Action |
|---|---|
| `[d]` | dig |
| `[c]` | channel |
| `[w]` | stairs (the kind chosen per tile) |
| `[r]` | ramp |
| `[s]` | smooth |
| `[e]` | engrave |
| `[x]` | remove a construction |
| `[t]` | chop trees |
| `[g]` | gather plants |
| `[h]` | harvest |
| `[q]` | cut ice |
| `[S-b]` | ignite (set a fire) |
| `[S-k]` | blast (again: one more keg, up to four) |
| `[f]` | traffic (again: the next traffic mode) |
| `[p]` | give the tool's priority to the last box drawn |

While the designation tool is open, `+` (or `=`) and `-` step its priority up and down, as the two brackets of its `Priority [-] n [+]` row do, in place of the game speed; the status row says so ("The tool's priority is 6 (normal). Close the tool, and [+] [-] change the speed again."). A new or loaded fortress begins at 5 (T-1794).

### Build panel

`↑` `↓` and `Enter` choose in a category's list; `Backspace` returns from an armed building to the list.

| Key | Action |
|---|---|
| `[c]` | constructions |
| `[f]` | furniture |
| `[w]` | workshops |
| `[m]` | mechanisms |
| `[t]` | traps |
| `[s]` | special |

### Zones panel

The menu's kinds of zone to make (T-680). They are keys only while the menu shows: over a zone's settings a panel letter the inspector does not bind opens its panel (right after drawing a stockpile, `b` opens Build). In the menu, `Tab` and `Shift+Tab` move through the list of zones and `Enter` opens the focused one's settings, or with none focused the zone at the map cursor or centre; `z` over a zone's settings returns to the menu, and over the menu closes Zones. `Esc` drops a kind chosen, or the tool left idle after a zone is made, and goes back to the menu; from a zone's settings it goes back to the menu, unless a click on the zone opened them, when it closes Zones.

| Key | Action |
|---|---|
| `[s]` | stockpile |
| `[f]` | farm plot |
| `[p]` | pasture |
| `[b]` | bedroom |
| `[d]` | dining hall |
| `[h]` | hearth hall |
| `[o]` | hospital |
| `[r]` | barracks |
| `[a]` | archery range |
| `[m]` | meeting area |
| `[t]` | tomb |
| `[u]` | dump |
| `[i]` | fishing zone |
| `[g]` | gather zone |
| `[c]` | sanctum |
| `[S-k]` | compost heap |

### Bedroom tool

The keys of the bedroom kind of Zones (24 § Input model, A room in one box), from its letter in the menu until `Esc` or `[y]`; its settings stand in the menu's place and the kinds of the menu are not keys. `Tab` and `Shift+Tab` go through the planned rooms, `1`–`9` set the priority and `+` (or `=`) and `-` step it, in place of the game speed. `Ctrl+Z` takes back the last room, as `[x]` does.

| Key | Action | Mouse |
|---|---|---|
| `[y]` | back to the zones menu | the `[y] zones menu` row |
| `[b]` | the kind of bed | the `[b]` row |
| `[w]` | one bed, two or none | the `[w]` row |
| `[d]` | the side of the door | the `[d]` row |
| `[g]` | a box with floor in it: a zone alone, or the whole room | the `[g]` row |
| `[r]` | another room like the last one, beside it | the `[r]` row |
| `[o]` | order the beds or the doors that are short | the `[o]` row |
| `[x]` | take back the planned room chosen, or the last one given | the `[x]` caption |

### Zone inspector

The keys of a selected zone, shown in the menu's place, before the panel letters (§ Panels); the kinds of the menu are not keys here. Every action has the mouse path listed here and a Help row.

| Key | Action | Mouse |
|---|---|---|
| `[y]` | back to the zones menu | the `[y] zones menu` row |
| `[x]` | unlink a source of a stockpile, or remove the zone (confirm) | the `[x]` caption |
| `Delete` | remove the stockpile zone (confirm) | `[Del] remove zone` |
| `[e]` | resize the zone | the `[e] resize` caption |
| `[i]` | link a source stockpile | `[i] link` |
| `[p]` | open the stockpile preset dropdown | preset header |
| `[g]` | focus the category tree | tree button or category name |
| `[q]` | focus numeric settings | settings button or numeric label |
| `[v]` | open allowed material classes | materials button |
| `[o]` | open the bedroom's owner picker, or the sanctum's apprentice picker | owner or apprentices button |
| `[c]` | a stockpile: turn the cellar setting on or off | the `[c] cellar` caption |
| `[t]` | a stockpile: take any artifacts, only artifacts or none | the `[t] Artifacts` line |
| `[a]` | a farm plot: the highlighted row's crop for every season in which that crop can grow | the `[a] all seasons` caption |
| `[w]` | a farm plot: turn fertilize on or off | the `[w] fertilize` caption |
| `[r]` | a bedroom: another like it, beside it | the `[r] another like this` row |
| `[m]` | a pasture: move every tame grazer to it (confirm when it would feed fewer than it holds) | the `[m] move all grazers here` row |
| `Space` | toggle the checkbox (category tree, material classes) | the checkbox |
| `+` `=` `-` | adjust the focused value | minus or plus button |

The list keys of § Panels work in the inspector: with a farm plot, `↑` `↓` highlight a season row (starting on the current season) and `Enter` opens its crop list (`↑` `↓` and `Enter` choose); in the preset dropdown `↑` `↓` and `Enter` highlight and apply a preset and a letter jumps to the next preset starting with it, every letter, a panel letter too, with `Shift` or without (the open list takes the letters before the panel letters); in the tree `↑` `↓` select, `→` expands, `←` collapses or goes to the parent; in numeric settings `Tab`, `Shift+Tab` and `↑` `↓` choose barrels, bags, bins, priority, min quality or max quality and `←` `→` adjust; in material classes `↑` `↓` select and `Enter` toggles, Any switching all or none; in the owner picker `↑` `↓` and `Enter` choose Nobody or a dwarf; in the apprentice picker `↑` `↓` and `Enter` add or remove an adult dwarf, and the picker stays open. `Esc` in a chooser goes back, and applied settings remain applied; by mouse, choose another zone or panel.

Container counts are non-negative integers, priorities are 1–9 and quality bounds are 0–5 with minimum no greater than maximum. A refused adjustment reports its reason. In the selected stockpile editor, Space toggles a checkbox, +/- adjusts a numeric field and Tab chooses fields before their global pause, speed or sidebar actions. A panel letter the inspector does not bind keeps its panel action in every editor state. Zone removal continues to use the existing default-No confirmations in § Confirmations.

### Units panel

An action applies to every marked dwarf when the cursor's row is marked, otherwise to the cursor's dwarf. `[l]` opens the labor manager on the marked dwarves, or on the cursor's dwarf when none is marked; `Esc` then the labors key opens the labors panel. `Enter` inspects the cursor's dwarf: Look opens its view (24 § Inspection).

`1` and `2` choose the Dwarves tab (everything above) and the All tab, every creature the map draws (`ui-screens/panels.md` § Units). On the All tab `Enter`, a double click or a click on the cursor's row inspects the creature, `[c]` centres on it, `[g]` shows one kind (dwarves, tame, wild, visitors, hostile) and then all again, `[w]` puts the wounded first and `/` filters by name; the dwarf actions (`Space`, `*`, `[i]`, `[t]`, `[n]`, `[m]`, `[` `]`, `[l]`) are the Dwarves tab's, and on the All tab the status row says so. `Space` pauses there.

| Key | Action |
|---|---|
| `Space` | mark the row (does not pause while the list is open) |
| `*` | mark all / none |
| `[i]` | show only idle dwarves / all |
| `[w]` | wounded dwarves first / list order |
| `[t]` | give or take away a title |
| `[n]` | rename the dwarf |
| `[m]` | add the marked dwarves to a squad |
| `[` `]` | sleep an hour earlier / later |
| `[l]` | the labor manager on the marked dwarves |
| `[c]` | center the map on the creature |
| `1` `2` | dwarves / all creatures tab |
| `[v]` | the cursor to the ideas of the inspired, and back |
| `[p]` | build with the piece in stock that the Thane's wish waits for |
| `[o]` | order what the Thane wishes for from the best craftsman |
| `[f]` | the harvest evening or the midwinter feast, while it is offered |
| `[h]` | the guest at the door, in the hall or to come |
| `[g]` | all creatures: show one kind / all |

### Labors panel

`↑` `↓` choose the dwarf, `←` `→` move across the labor columns, and `Enter` opens the labor manager with its cursor on that dwarf.

| Key | Action |
|---|---|
| `[a]` | whole row on / off |

### Jobs panel

`↑` `↓` move over the jobs (or the waiting orders), `Enter` centres the map on the job (and lists a batch's jobs), lists or folds the jobs set aside, or opens Orders on the waiting order, and `/` focuses the filter.

| Key | Action |
|---|---|
| `Tab` | move between the jobs and the "Orders waiting" rows |
| `[l]` | cycle the labors that have jobs |
| `[s]` | cycle all / open / claimed / blocked |
| `[p]` | the job sooner (toward 1, the most urgent); with `Shift`, later (toward 9); neither wraps |
| `[x]` | cancel the job |
| `[w]` | a build that waits for the cloth kept for wounds: take it, or leave it again |

### Orders panel

The Orders panel's keys, beside the accelerators it shows (`ui-screens/panels.md` § Orders). `↑` `↓` move over the orders.

| Key | Action |
|---|---|
| `[n]` | new order (opens "Add order") |
| `+` `=` | the selected order's count +1 (`Shift`: +10) |
| `-` `_` | the selected order's count -1 (`Shift`: -10) |
| `[r]` | repeat the selected order, or the last finished one |
| `[x]` `Delete` | remove the selected order (confirm) |
| `[m]` | the order's mode |
| `[p]` | the order's priority |
| `[f]` | the order's material |
| `[w]` | an order that waits for the cloth kept for wounds: take it, or leave it again |
| `Shift+↑` `Shift+↓` | move the order in its queue |

The count keys take precedence over the speed keys only while an order is selected; with no order selected the order keys say "No order is selected: [n] adds one." and the count keys are the speed keys. In "Add order", a text field, letters, `Space` and `Backspace` edit the recipe filter, `0`–`9` type the quantity, `+` `=` `-` change it, `Tab` / `Shift+Tab` move between the fields, `←` `→` change the focused one, `Enter` adds the order and `Esc` closes it. The filter finds a recipe whose name holds its letters run together ("brewdr" finds Brew drink), case, apostrophes and hyphens aside; a space in it matches a break between words only, so "brew d" and "easy m" find Brew drink and Easy meal and "ew dr" finds Brew drink too. A space is typed one at a time and never first, and like every key the field takes it never reaches the pause key, so typing a recipe's name does not run a paused fortress. The material list uses the list keys of § Panels.

### Workshop panel

A click on a workshop opens it; `↑` `↓` choose a recipe and `Enter` adds an order for it. In a fortress that studies (12 § Studies), the list ends with the studies done at the workshop, under "Research": `Enter` or `[t]` on one orders it here; `[t]` elsewhere in the list moves to the first study that can start.

| Key | Action |
|---|---|
| `[n]` | new order at this workshop |
| `[o]` | this workshop's orders |
| `[f]` | the material of the orders here |
| `[w]` | the next worker |
| `[t]` | research the chosen entry here |
| `[S-s]` | suspend (confirm) or resume |
| `[x]` | take the workshop apart (confirm) |

### Building panel

The building panel's keys (`ui-screens/panels.md` § Building). The panel opens with a left click on a building (where no creature or loose item stands), or from its row in Look's tile list. `↑` `↓` and `Enter` move over the lines that act and activate one (a mode, a trigger, a linked target, an owner); `←` `→` change a pressure plate's smallest creature size or fluid depth. A link target is picked with a left click on the map, or `↑` `↓` `Enter` in the list.

| Key | Action |
|---|---|
| `1`–`9` | a planned building's build priority |
| `[i]` | link a lever or a plate |
| `[r]` | unlink the target under the cursor, or release a caged creature (confirm) |
| `[y]` | pull the lever |
| `[g]` | tame the caged creature |
| `[w]` | the owner of a bed's bedroom, or whom a coffin is kept for |
| `[h]` | take out what the building holds (its bedding and pillow): they drop on its tile |
| `[v]` | a `container` building (the wagon, a chest): Look's tile list where its goods lie |
| `[x]` | cancel the plan, or take the building apart (confirm) |

### Stocks panel

`↑` `↓` move over the categories, `Enter` expands one, and `/` focuses the filter. In the depot list (`[t]`), `↑` `↓` move, `Enter` or `Space` marks goods, `[t]` sends them and `Esc` returns to the depot panel. Once there is or was an artifact, `1` and `2` choose the Goods tab (everything above) and the Artifacts tab (`ui-screens/panels.md` § Stocks), where `Enter` opens the artifact's view.

| Key | Action |
|---|---|
| `[f]` | forbid the selected items |
| `[S-d]` | dump the selected items (confirm) |
| `[S-m]` | melt the selected items (confirm) |
| `[t]` | move goods to the depot |
| `Space` | in the depot list: mark the goods |
| `1` `2` | goods / artifacts tab |
| `[c]` | on the Artifacts tab: center the map on the artifact |

### Depot panel

| Key | Action |
|---|---|
| `[m]` | move goods to the depot |
| `[r]` | return the selected goods to stock |
| `1`–`9` | send the goods of that row to the depot |
| `[t]` | open the trade session |

### Military panel

| Key | Action |
|---|---|
| `Space` | mark the row (does not pause while the list is open) |
| `*` | mark all / none |
| `Enter` | add or remove every marked dwarf |
| `[l]` | choose the squad leader |
| `[b]` | assign a barracks zone |
| `[n]` | rename the squad |
| `[w]` | choose the squad weapon class |
| `[g]` | choose the squad armor |
| `1` | alert: calm |
| `2` | alert: watchful |
| `3` `[h]` | alert: hearth |
| `+` | new squad |
| `[x]` | disband the squad (confirm) |
| `[s]` | set the squad's station |
| `[c]` | clear the squad's station |
| `[p]` | add patrol points |
| `[y]` | clear the patrol |
| `[S-k]` | order a kill |
| `[f]` | order to follow a dwarf |
| `[q]` | cancel the squad's orders |
| `[m]` | the next squad mode |
| `[o]` | squad mode: off |
| `[t]` | squad mode: train |
| `[v]` | squad mode: active |
| `[a]` | add members |
| `[r]` | remove members |
| `[j]` | ranged or melee |
| `[u]` | one kind of weapon for all |
| `[i]` | squad stance: pursue or hold |

`1` and `2` lower the alert at once, except while a hostile party is on the map (from Hearth, also while one is announced as coming): then they ask first, default No (`c_lower_alert`, `c_lower_alert_coming`; `ui-screens/panels.md` § Military). Raising the alert never asks.

### Animals panel

| Key | Action |
|---|---|
| `1` `2` `3` | tame / wild / bestiary tab |
| `[p]` | choose the row's pasture from a list |
| `[S-s]` | mark for slaughter (confirm) |
| `[c]` | edit the breeding cap |
| `[a]` | assign the animal |
| `[n]` | name the animal |
| `[t]` | train the animal |
| `[d]` | sell the row's animals: to the depot in cages |
| `[h]` | wild tab: hunt toggle |

### Civilizations panel

`↑` `↓` choose the civilization and `←` `→` its request. While a request is being added, the selected civilization's own goods come first; `/` focuses the editor's filter (letters are text, `Enter` or `Esc` finishes typing, as in Jobs and Stocks), `↑` `↓` choose the item, `←` `→` its material, `Enter` adds it and `Esc` cancels.

| Key | Action |
|---|---|
| `[d]` | depot panel |
| `[t]` | open the trade session |
| `+` `[a]` | add a request |
| `[x]` | remove the request |
| `[p]` | the request's priority |

### Population panel

| Key | Action |
|---|---|
| `+` `-` | raise / lower the population cap |

### Mood panel

`↑` `↓` move over the summary's thoughts and then the dwarves; `Enter` on a thought lists the dwarves who hold it, and on a dwarf inspects it, as Units does; `Backspace` or `Esc` lists every dwarf again (`ui-screens/panels.md` § Mood).

| Key | Action |
|---|---|
| `[s]` | sort by tier |

### Log panel

`↑` `↓` select an entry and `PageUp` `PageDown` move a page of entries, however many rows each entry wraps over, and `/` focuses the filter. The action row names what the selected entry offers.

| Key | Action |
|---|---|
| `1` `2` `3` | log filter tabs |
| `Enter` | go to the entry's place: centre, mark, its tile list |
| `[v]` | the view of the creature or item the entry names |

A click on an entry chooses it and centres the map on its place, marked; a click on the chosen entry goes there as `Enter` does; a click on a creature's name in it inspects that creature (24 § Inspection, § Announcements and the log).

### Look panel

Look shows a tile list, one creature or one item (24 § Inspection). `PageUp` `PageDown` scroll any view a page and the wheel three rows a notch. In the tile list the arrows move the map cursor and the list follows it; in a creature's or an item's view they pan the map. A building's panel, with its take apart key, opens from its row. In a creature's or an item's view the names are links: a click opens one, § Panels' `Tab` and `Shift+Tab` (next and previous field) move the focus through those in view, and `Enter` (activate) opens the focused one.

| Key | Action |
|---|---|
| `1`–`9` | tile list: open that row |
| `Enter` | tile list: open the first row |
| `[h]` | creature or item view: the tile list where it is |
| `[c]` | creature or item view: center on it |
| `[f]` | creature or item view: follow on or off |
| `[p]` | a tame grazer's view: choose its pasture |
| `[b]` | the view of a stranger's remains: order them buried; of a barrow's good: order it put back, or in its grave let it be taken; of a blank memorial slab: have a name cut; again: withdraw the order; of an artifact: choose its bearer |
| `Backspace` | back to the view before |

`[p]`, in the view of a tame grazer (an animal `AssignPasture` takes: 08 § Pastures and feeding), opens a picker in place of the view's sections: `Off pasture`, then every pasture with what its grass will feed with the animal on it (`Feeds 0 of 6 grazers`, in the alert colour when the grazers will be more than it feeds), the animal's pasture now chosen. `↑` `↓` move, `Enter` or a click on a row puts the animal there, `Esc` or `Backspace` (or `[p]` again) closes it; the status row says what it did as the Animals panel's `[p]` does. In any other view, and in the tile list, `p` keeps its other meaning (Population).

`[b]`, in the view of a stranger's remains (a skull that carries a name: 14 § Burial, Remains), orders them buried, and pressed again withdraws the order until a dwarf has begun. In the view of a memorial slab with no name that lies in stock it has a name cut (14 § Burial, A name on a slab): at once when one dead dwarf can be named, else it asks whose. In any other view, and in the tile list, `b` keeps its other meaning (Build).

`[b]`, in an artifact's view, opens a picker in place of the view's sections (24 § Inspection): `Nobody` while someone bears it, then the grown dwarves with what each would put down for it. `↑` `↓` move, `Enter` or a click on a row chooses, `Esc` or `Backspace` (or `[b]` again) closes it.

`[c]` centres the view on the creature or the item and goes to its level, once (on where it was last seen when it is gone). `[f]` is a switch: turning it on centres once, then the view moves only as far as it must to keep the thing inside the middle half of the map view, and goes to its level when the thing changes level; the foot reads `■ on` and status row 2 `Following Tova Forgemantle · move the view to stop`. Every way of moving the view ends it: the arrows, a middle drag (or `Space` and drag), a left drag that pans in graphics mode, `Shift` and the wheel, edge scrolling, a level key or the wheel, `Home`, a click on a place in the log, a job or another panel's list, and a danger line's jump; so do closing Look, opening another thing and the thing being gone. Zoom, a turn of the graphics camera, pause, speed and scrolling the panel leave it on. `c` and `f` are Look's own keys only in a creature's or an item's view: in the tile list they keep their other meanings (Civilizations, Overlays, a map selection's forbid); `k` or `Esc` closes Look. Every key of the three views is also a button at their foot.

### Help panel

`↑` `↓` and `PageUp` `PageDown` scroll.

| Key | Action |
|---|---|
| `1` `2` `3` `4` | Keys / Legend / Start / Later tabs |

### Debug panel

| Key | Action |
|---|---|
| `[d]` | dump save |
| `[r]` | replay season log |
| `[h]` | hash world |

### Our raids panel

| Key | Action |
|---|---|
| `↑` `↓` | choose a place |
| `Enter` | send a party there |
| `s` | send scouts there |
| `w` | the far map |
| `c` | call off the party that has not left yet, or call in the one that waits in the hills |
| `g` | the grudge book, and back |
| `t` | the tale of the last of our raids |
| `p` | pay the price asked for the chosen one of ours, or for the first the hall can pay for |
| `a` | a word to a party that waits for somebody |
| `o` | order what that price is short of |

### Threats panel

These keys act only while a captain who has called a dwarf out waits for him ([18 § What an old hall is worth](../02-systems/18-threats-monsters-and-raids.md)); at any other time `s` opens Stocks.

| Key | Action |
|---|---|
| `[s]` | send the dwarf out alone, or call him back |

### Labor manager

Opened with `Enter` in the labors panel, or from the units panel with dwarves marked.

| Key | Action |
|---|---|
| arrows | move the labor cursor (Shift+↑↓: mark the rows passed) |
| `Space` | mark the dwarf |
| `*` | mark all / none |
| `Enter` | toggle the labor (for every marked dwarf when the row is marked) |
| `a` | whole row on / off |
| `c` | whole column on / off (the marked dwarves, or everyone) |
| `+` `-` | labor later / sooner (1 comes first) |
| `1` `9` | set the labor priority |
| `t` | profession templates |
| letters | jump to the next labor starting with that letter (`Shift` and the letter for `a`, `c`, `t`) |
| `Esc` | close |
| `Home` | first dwarf |
| `End` | last dwarf |
| `=` | labor later / sooner (1 comes first) |

### Profession templates

The labor manager's template menu: `↑` `↓` and `Enter` choose too.

| Key | Action |
|---|---|
| `1`–`9` | choose that template |

### Far places

Over the fortress; `ui-screens/menus-and-world.md` § Far places.

| Key | Action |
|---|---|
| `↑` `↓` | choose a place |
| `Enter` | send a party there |
| `s` | send scouts there |

### Sending a party

Over the fortress; `ui-screens/menus-and-world.md` § Sending a raid.

| Key | Action |
|---|---|
| `↑` `↓` | choose a line |
| `←` `→` | next or previous column |
| `Tab` | next or previous column |
| `Space` | change the chosen line |
| `+` `-` | more or fewer |
| `s` | scouts, or fighters |
| `Enter` | send them |

### Somebody is missing

Over the fortress; `ui-screens/menus-and-world.md` § Somebody is missing.

| Key | Action |
|---|---|
| `y` | go without them |
| `w` | wait one more day |
| `n` | call it off |

### A tale

Over the fortress; `ui-screens/menus-and-world.md` § A tale. The arrows move the view, `Ctrl+↑` `Ctrl+↓` and the wheel zoom it, `Ctrl+←` `Ctrl+→` turn it, and `PageUp` `PageDown` scroll the panel. While one is looked at, `Tab`, `Enter`, `Backspace`, `c` and `h` are Look's.

| Key | Action |
|---|---|
| `Space` | stop, or go on; at the end, from the beginning |
| `1` `2` `3` `4` | half speed, as it was, twice, four times as fast |
| `t` | as it is told: fast over the quiet, slow at the worst |
| `,` | back to the moment before |
| `.` | on by a step |
| `m` | the next moment |
| `f` | follow one of them, or let the tale lead |
| `k` | look at the one followed, or stop looking |
| `Tab` | the log of the fight, or who is there |
| `p` | keep this tale, or let it go |
| `[` | the tale of our raid before this |
| `]` | the tale of our raid after this |

### Trade session

| Key | Action |
|---|---|
| `Tab` | switch column |
| `+` `-` | quantity |
| `Enter` | offer |
| `g` | gift (offer with nothing taken) |
| `Esc` | hide (the trade stays open) |
| `x` | done trading |
| `Home` | none of the selected goods |
| `End` | all of the selected goods |
| `=` | quantity |
| `a` | all of the selected goods, or none when all are chosen |
| `m` | send goods to the depot (the trade waits hidden) |

### Game menu

| Key | Action |
|---|---|
| `r` | Resume |
| `[S-s]` | Save |
| `[S-l]` | Load |
| `[S-o]` | Settings |
| `[S-n]` | Rename fortress |
| `[S-x]` | Retire fortress (confirm) |
| `[S-a]` | Abandon fortress (confirm) |
| `[S-m]` | Main menu |

`Esc` with nothing open opens the game menu, so one `Esc` too many and then a panel letter lands in it. Every row but Resume therefore keeps its letter on `Shift`, as the panels keep theirs for the actions that end or are hard to undo (§ Panels), and the bare letter of a fortress panel (`a` Log, `m` Military, `s` Stocks, `l` Labors, `o` Orders, `n` Animals and the rest of § Fortress panels) closes the menu, restores the speed it paused, and opens its panel as it would have on the fortress screen. So do the pause and speed keys (`Space`, `+`, `-`, however bound): the commonest key after closing a panel is `Space` to run the fortress, so it closes the menu, restores the speed the menu paused, and pauses or resumes as on the fortress screen, which runs a fortress that was paused when the menu opened and pauses one that was running. A rebinding of a menu row keeps it on `Shift`. A bare letter that is neither the menu's nor a panel's does nothing, and so does a `Shift` letter the menu does not bind. The arrows, `Enter` and a click choose a row as in any menu, and the rows that end the fortress still ask first.

### Confirmation

The `confirm` dialog, and the embark screen's "Replace your changes" line.

| Key | Action |
|---|---|
| `y` | Yes |
| `n` | No |
| `Enter` | the default answer |

### Inspiration

The page of one idea in the units panel, whole, and its answer (`ui-screens/panels.md` § Units, Inspirations). While it is open its keys come in place of the units panel's; `Esc` or `Backspace` goes back to the list.

| Key | Action |
|---|---|
| `y` | Yes: it is held until it is made |
| `n` | not now: the days to answer start again, once |
| `x` | No, or give up a held idea |

### Midwinter

The page of the midwinter feast or the harvest evening in the units panel, and its answer (`ui-screens/panels.md` § Units, The midwinter feast, The harvest evening). While it is open its keys come in place of the units panel's; `Esc` or `Backspace` goes back.

| Key | Action |
|---|---|
| `y` | call the feast |
| `x` | let it go, or call it off |

### Traveller

The page of the traveller snowed in, in the units panel, and its answer (`ui-screens/panels.md` § Units, The traveller). While it is open its keys come in place of the units panel's; `Esc` or `Backspace` goes back.

| Key | Action |
|---|---|
| `y` | let them in |
| `x` | turn them away, or send them on |

### Guest

The page of a guest, in the units panel, and its answer (`ui-screens/panels.md` § Units, Guests). While it is open its keys come in place of the units panel's; `Esc` or `Backspace` goes back.

| Key | Action |
|---|---|
| `y` | let them in, or let them come |
| `s` | sell them the piece they came to see |
| `x` | turn them away, or send them on |

### Raiders shut in

The offer of raiders shut in on their way home, in the Threats panel (18 § Party AI, Shut in; `ui-screens/panels.md` § Threats). These are keys of the panel only while such an offer stands.

| Key | Action |
|---|---|
| `y` | let the raiders shut in go home |
| `x` | let them starve, or take our word back |

### Main menu

| Key | Action |
|---|---|
| `n` | New world |
| `t` | Tutorial |
| `c` | Continue |
| `l` | Load |
| `g` | Legends |
| `o` | Settings |
| `a` | About |
| `i` | Intro |
| `p` | Playground |

### World generation

| Key | Action |
|---|---|
| `g` | Generate |
| `r` | random seed |

### World map

| Key | Action |
|---|---|
| arrows | move the cursor (`Shift`: 8) |
| `f` | filter panel |
| `n` | next region the filter keeps |
| `Enter` | embark on the region |
| `?` | biome legend |
| `+` `=` `-` | adjust the selected filter |

### Embark

| Key | Action |
|---|---|
| `1` `2` `3` | Dwarves / Supplies / Animals tabs |
| `+` `-` | adjust the selected skill or quantity |
| `r` | reroll the selected dwarf |
| `n` | rename |
| `p` | presets menu |
| `l` | saved loadouts |
| `Enter` on the footer | Embark |
| `=` | adjust the selected skill or quantity |
| `0` | clear the selected skill or quantity |
| `t` | testing mode on or off |
| `4` | Items tab (testing mode) |
| `a` | add a dwarf or the item being made (testing mode) |
| `x` | remove the selected dwarf or item line (testing mode) |
| `*` | give every dwarf the selected skill's level (testing mode) |

### Load

| Key | Action |
|---|---|
| `x` | Delete (confirm) |
| `e` | Export |
| `i` | Import |

## Fixed keys

These keys act as described and cannot be rebound. The editor lists the `Esc` rows dimmed with "fixed" and refuses them.

| Key | Where | Why |
|---|---|---|
| `Esc` | everywhere: cancel, close, back, and the Global, Trade session and Labor manager rows | The one key that always leads back, out of every screen, dialog and chooser, to the game menu and to Settings; a rebound or lost back key could leave the player with no way to the editor. |
| Letters, digits, `Space`, `Backspace`, `Enter`, `Tab` and `Esc` in a focused text or number field | filters, names, the seed, the order picker, the breeding cap editor, the `text_input` dialog | Typing: every printable key is the character it shows, and the keys that edit or finish the text keep their meaning so that no rebinding can make a name impossible to type. |
| Every key in Settings › Keybindings | the editor itself | The editor must work whatever the bindings are: `↑` `↓` `PageUp` `PageDown` move, `Enter` or a click captures the next key, `Delete` or `Backspace` restores the row's default, `[d]` restores every default, `Esc` backs out. |
| `[letter]` and labor manager letters | panel accelerators, the labor manager's jump to a labor, a preset's first letter | They stand for every letter; each accelerator that a panel shows is its own row above. |
| Any key, or a click | the intro | Whoever did not ask to watch it must be able to leave at once with whatever key the hand finds; a skip that had to be learned or could be rebound away would hold the player in front of a film of most of a minute. A modifier pressed alone does not count. |
| Any key | a danger line pinned to the log strip | "Dismissed by any key", which then acts as it would have. `Space` (the pause key, however bound) only dismisses, so reading the line does not unpause the game. `Esc` (the cancel key, however bound) also backs out one step as it always does (cancels the tool, closes the panel), so `Esc` and then a letter reaches any panel; with nothing to back out of it only dismisses and opens no game menu (`02-systems/24-ui-and-input.md` § Announcements and the log). |
| `Shift` held with a bound key | arrows, `+` `-`, `Shift+Enter` | A modifier of the key's own action (ten at a time, mark the rows passed, a corner), not a key of its own. |

The mouse is not rebindable; § Mouse lists its gestures.

## Mouse

| Gesture | With no tool | With a tool |
|---|---|---|
| Left click | open what the map shows there (24 § Inspection): a creature's view, else a loose item's view, else the tile list for a crowd, else a building's panel, else a zone's inspector, else the tile list; a second click on an open creature or item lists its tile; in a creature's or an item's view, a click on a name opens what it names; in graphics mode, on the minimap: centre the view on the tile (held and dragged, the view follows the pointer over it), and on the level gauge's ▲, ▼ or track: a level up or down (24 § Graphical interface) | a designation tool: the first corner of its box, then the opposite corner, which designates (the box may span the levels between) / a zone: one tile / place building; the minimap and the level gauge as with no tool |
| Left drag | select a rectangle (then `Delete`, `[f]` forbid, `[d]` dump, `[t]` move to depot); in graphics mode it pans, and `Shift` + left drag selects | designate a box on one level / draw zone rectangle |
| Right click | the tile list: everything the map shows on the tile | cancel the tool |
| Wheel | z-level on the map: up goes down a level and down goes up a level, or the other way round with Settings' `Wheel up goes` (§ Settings); over the sidebar, scrolls the list under the pointer three rows a notch and never changes the level | same |
| `Ctrl` + wheel | zoom | zoom |
| `Shift` + wheel | pan vertically | pan vertically |
| Middle drag | pan | pan |
| Hover | tile summary on the hover line (the status bar's last row) | ghost footprint / rectangle size; the hover line still names the tile |
| Click on a panel row | select | select |
| Double-click a unit or job row | a unit: inspect it, as `Enter` does; a job: center the map on it | same |
| Click a log entry | choose it and centre the map on its place, marked; on the chosen entry, go there as `Enter` does: its tile list (T-679) | same |

Each entry of the hotkey strip on status row 2 and each field of status row 1 is a button (fortress-screen wireframe, Status rows), the strip's last entry `[≡] more` opens the list of every panel, a row of Help's Fortress panels keys presses its key, in graphics mode the camera bar's buttons turn and zoom the view as `Ctrl+←`, `Ctrl+→`, `Ctrl+↓` and `Ctrl+↑` do, `[x]` on a panel's title row closes the panel, and a press on a list's scrollbar track or thumb jumps the list there: with the button held, the list follows the pointer's row (the scroll is proportional to the row within the track, and the selection stays inside the window), wherever the pointer goes, until the button is released. The map is not touched by the drag.

## Overlays

| Overlay | Default | Owner |
|---|---|---|
| designations | on | 03 |
| zones | on | 14 |
| priority digits | off | 03 |
| fluid levels | off | 04 |
| temperature | off | 05 |
| jobs | off | 11 |
| squad stations | on while the military panel is open | 16 |
| stockpile usage | off | 13 |
| light | off | 14 |
| connectivity (debug) | off | 22 |
| paths (debug) | off | 22 |
| chunks (debug) | off | core |

## Announcements

`MiasmaSpread` uses alert severity and a line that names what rots and where when rotting items lie on its tiles (`announce.miasma_from`); the fortress's first such line of rotten food adds `announce.miasma_advice`, or `announce.miasma_refuse_full` with a full refuse stockpile. A day's `Starving` lines of one need are one (`announce.starving_many`; a dwarf shut away from the food or drink the fortress stores has a line of its own, `announce.starving_shut_in` or `announce.thirsting_shut_in`, a standing alert; thirst's lines are `announce.thirsting` and `announce.thirsting_many`), and so are a day's falls to Miserable (`announce.mood_tier_many`, 15 § Registrations) and a thought many dwarves gain in one tick (`announce.thought_pair`, `announce.thought_many`); the alert before food rots is `announce.rot_soon` (24 § Announcements and the log), and the alert of the unburied dead is `announce.unburied`, `.few` or `.free` by the free coffins (15 § Registrations). A death's line is `announce.died.<cause>` where its cause has one (17 § Registrations), a title holder's names its titles (`announce.titled_name`) and the alert under it says they are vacant (`announce.title_vacated_died`, `_many`; 24 § Announcements and the log), and the immigrants line names a small wave (`announce.immigrants_named`) and counts a larger one (`announce.immigrants_counted`) (21 § Registrations). A breach names what there is to see, its cavern and its place (`announce.cavern_first.open`, `.shut`, `announce.cavern_wonder.*`), a cavern that opens later its place (`announce.cavern_breached`; `announce.cavern_breached_unplaced` without them), and a day's monsters of one cavern are one line (`announce.monster_spawned`, `announce.monster_spawned_many`, `announce.monster_came`, `announce.monster_way_at`; 18 § Cavern monsters). The once-per-alert line of sheltering dwarves locked away from their drink or their food is `announce.shut_in.thirst` or `announce.shut_in.hunger` (19 § Hearth alert retreat). A farm plot whose growing crops the heat has stopped is told once a season, `announce.crop_heat` (07 § Player-facing behavior).

### Announcement strings

| Key | Text |
|---|---|
| `announce.caravan_arrived` | "A caravan has arrived from the {civ}." |
| `announce.caravan_arrived_furs` | "The {civ} are back, in furs this time." |
| `announce.caravan_departed` | "The {civ} caravan has departed." |
| `announce.caravan_lost` | "The {civ} caravan has been lost." |
| `announce.caravan_waiting` | "The {civ} caravan waits at the edge for a trade depot: it leaves in {days\|day\|days}." |
| `announce.caravan_unreachable` | "The {civ} caravan cannot reach {depot} from the {edge} edge: its pack animals need a way on foot, with no deep water or drop. Bridge the gap, or build a depot on their side." |
| `announce.caravan_at_depot` | "The {civ} caravan is at {depot}: [c] or the depot to trade." |
| `announce.trade_completed` | "A trade with the {civ} is complete." |
| `announce.trade_completed.meals` | "The {civ} carry off {meals} meals. 'We cannot eat them all before they spoil,' they say, and pay half for the last of them." |
| `announce.title_assigned` | "{dwarf} is now the {title}." |
| `announce.title_vacated` | "{dwarf} is no longer the {title}." |
| `announce.title_vacated_died` | "{dwarf} was the {titles}. The title is vacant: [u] [t] names another." |
| `announce.title_vacated_died_many` | "{dwarf} was the {titles}. The titles are vacant: [u] [t] names others." |
| `announce.titled_name` | "{name}, {titles}," |
| `announce.the_title` | "the {title}" |
| `announce.trade_missed` | "The {civ} caravan is leaving without trading. {why}" |
| `announce.caravan_leaving` | "The {civ} caravan trades until this time tomorrow: [c] [t] to trade." |
| `announce.caravan_leaving_asleep` | "The {civ} caravan leaves tomorrow, and its merchants lie unconscious: no trade unless one wakes before then." |
| `announce.caravan_leaving_waiting` | "The {civ} caravan leaves tomorrow: build a trade depot it can reach." |
| `announce.caravan_depot_lost` | "The {civ} caravan has no depot to trade at: build another before it leaves." |
| `announce.caravan_leaving_raiders` | "Raiders are at the depot, and the {civ} caravan has no guard to stand up to them: it packs up and leaves." |
| `announce.caravan_leaving_downed` | "One of the {civ} caravan lies unconscious and does not get up: it turns back with its goods." |
| `announce.caravan_leaving_stray` | "A merchant of the {civ} caravan has died of a shot gone astray: it packs up its goods and goes home." |
| `announce.caravan_leaving_robbed` | "The {civ} caravan has heard whom we robbed. Nobody shouts. They are packing." |
| `announce.caravan_hit_astray` | "{shooter}'s {missile} went astray and hit {whom}." |
| `announce.caravan_given_up` | "Nobody of the {civ} caravan has woken for days: its own people came and took it home, with its beasts and what goods it had left." |
| `announce.depot_goods_returned` | "{count\|good\|goods} taken back from {depot}." |
| `announce.immigrants_arrived` | "{count} dwarves have come to join the hall, {children\|of them a child\|of them children}." |
| `announce.immigrants_shut_out` | "Newcomers are on the road, and find no way in: nothing leads from the edge of the map to your hall." |
| `announce.immigrants_waiting` | "Newcomers are on the road. They wait until the goblins have gone." |
| `announce.immigrants_waiting_bandits` | "Newcomers are on the road. They wait until the bandits have gone." |
| `announce.immigration_skipped` | "No immigrants this season: {reason}." |
| `announce.dangerous_arrived` | "{a_species_cap} has come to the valley." |
| `announce.dangerous_arrived_many` | "{count} {species} have come to the valley." |
| `announce.reputation_changed` | "Our standing with the {civ} has fallen: {reason}." |
| `announce.workshop_missing_input` | "{workshop} is idle: no {input}." |
| `announce.order_skipped` | "{workshop} skips its {recipe} order: no {input} within reach." |
| `announce.plot_needs_seeds` | "{plot} has no {species} seeds." |
| `announce.plot_short_of_seeds` | "{plot} is short of {species} seeds: {planting} being planted, {waiting\|tile waits\|tiles wait}." |
| `announce.crater_entered` | "{dwarf} stood where the star fell." |
| `announce.ribs_entered` | "{dwarf} stood inside the ribs of something enormous." |
| `announce.lingered` | "{name} has not left, unburied at ({x},{y},z{z}). A coffin gives rest; Look says what else would." |
| `announce.lingered.lost` | "{name} has not left, body lost. A memorial slab [b > Furniture] or the wish in Look gives rest." |
| `announce.lingerer_seen` | "{by} has seen {name} at ({x},{y},z{z})." |
| `announce.laid_to_rest.a_grave` | "{name} has gone. The grave was enough." |
| `announce.laid_to_rest.my_killer` | "{name} has gone. {victim} is dead." |
| `announce.laid_to_rest.my_work` | "{name} has gone. The {what} was good enough." |
| `announce.laid_to_rest.my_friend` | "{name} has gone. {what} came." |
| `announce.laid_to_rest.kin` | "{name} has gone. Somebody came from home." |
| `announce.laid_to_rest.my_grudge` | "{name} has gone. {what} poured one out." |
| `announce.wish_changed` | "{name}'s wish cannot be granted now. A grave will do." |
| `announce.habit.puts_away` | "Something was put away in the night near ({x},{y},z{z}). {name} was tidy." |
| `announce.habit.takes_its_share` | "One mug of {drink} is unaccounted for." |
| `announce.thief_spotted.by_the_dead` | "{name} has seen a thief at ({x},{y},z{z}). {name} has been dead since {season}." |
| `announce.thane_whim` | "{dwarf}, Thane, wishes for {whim} by the end of the season: {progress}.{how}" |
| `announce.thane_whim_met` | "The Thane's wish was met: {whim}." |
| `announce.thane_whim_missed` | "The Thane wished for {whim}, and did not get it." |
| `announce.thane_whim_none` | "The Thane has no wish this season: {whim} is no nearer than last time.{how}" |
| `announce.thane_whim_waiting` | "The Thane still waits for {whim}: {progress}, {n\|day\|days} left.{how}" |
| `announce.midwinter.offered` | "Midwinter is {n\|day\|days} off. Shall the hall keep a feast? [u] [f] answers. {lacks}" |
| `announce.midwinter.called` | "The hall is called to the feast." |
| `announce.midwinter.waits` | "No feast with the enemy so near: it waits for a calm evening." |
| `announce.midwinter.over` | "Midwinter has gone by with no feast. The hall had other things to see to." |
| `announce.midwinter.great` | "The midwinter feast: {ale} drinks, {meals} good meals, and a seat for everyone. {who}They will talk of it till spring." |
| `announce.midwinter.great_again` | "The midwinter feast: {ale} drinks, {meals} good meals, and a seat for everyone. {who}As good as last winter's, they say, and no better." |
| `announce.midwinter.great_more` | "The midwinter feast: {ale} drinks, {meals} good meals, and a seat for everyone. {who}Better than last winter's, they say. They will talk of it till spring." |
| `announce.midwinter.fair` | "The midwinter feast: {ale} drinks and {meals} good meals. {who}A good evening. {short}" |
| `announce.midwinter.poor` | "The midwinter feast: {ale} drinks and {meals} good meals. {who}{short} It was a short evening." |
| `announce.harvest.offered` | "Shall the hall keep a harvest evening in {n\|day\|days}? It asks for {wants}: [u] [f]." |
| `announce.harvest.brought.crop` | "{kind} for the harvest evening: a basket is in. {left}" |
| `announce.harvest.brought.brew` | "A new drink for the harvest evening, of a kind the cellar had not. {left}" |
| `announce.harvest.brought.roast` | "There is something for the spit at the harvest evening. {left}" |
| `announce.harvest.brought.yard` | "The yard has done its share for the harvest evening. {left}" |
| `announce.harvest.brought.fish` | "There is fish for the harvest evening. {left}" |
| `announce.harvest.brought.wood` | "There is wood enough for the harvest fire. {left}" |
| `announce.harvest.passed` | "The harvest is in, and nobody has sat down to it. The hall had other things to see to." |
| `announce.harvest.called.fire` | "The harvest fire is lit, and the hall is called out to it." |
| `announce.harvest.called.hearth` | "The hall is called to the hearth for the harvest evening." |
| `announce.harvest.evening.full` | "The harvest evening: {where}, with {table}, and nothing wanting. {who}{best}" |
| `announce.harvest.evening.some` | "The harvest evening: {where}, with {table}. {who}{best}" |
| `announce.harvest.evening.bare` | "The harvest evening: {where}, with nothing much to put beside it. {who}It is a good fire." |
| `announce.harvest.line.tale` | "{tale}" |
| `announce.harvest.line.scene` | "{scene}" |
| `announce.harvest.line.morning` | "{morning}" |
| `announce.traveller.offered` | "A stranger stands at the door in the snow: {name}, {who}. Shall they come in?" |
| `announce.traveller.let_in` | "{name} is let in, and shakes off the snow." |
| `announce.traveller.left.refused` | "{name} is turned away, and goes on into the snow." |
| `announce.traveller.left.unanswered` | "Nobody has answered the door. {name} goes on into the snow." |
| `announce.traveller.left.sent` | "{name} is sent on, in the middle of winter." |
| `announce.traveller.left.hungry` | "Three evenings with nothing on the table. {name} thanks the hall, and goes on into the snow." |
| `announce.traveller.flaw.thirsty` | "It has been noticed that {name} drinks for two." |
| `announce.traveller.flaw.same_tale` | "{name} has told the tale of the goose again. That is every evening so far." |
| `announce.traveller.tale` | "The road is open. For {ate\|meal\|meals} and {drank\|drink\|drinks} {name} pays with a tale, and goes home. {tale}" |
| `announce.traveller.mark` | "The road is open. For {ate\|meal\|meals} and {drank\|drink\|drinks} {name} pays with a mark on the map, and goes home. {mark}" |
| `announce.traveller.died.guest` | "{name}, who came in out of the snow, is dead. The hall had got used to them." |
| `announce.traveller.died.gone` | "{name} got no further than this valley." |
| `announce.traveller.word.home` | "Word from the road: {name} got home.{told}" |
| `announce.traveller.word.snow` | "The snow is off the road, and {name} was under it.{told}" |
| `announce.guest.came.maker` | "{name}, a {trade} of the Mountainhome, stands at the door. They have walked for nine days to look at {item}. Your answer: [u] [h]." |
| `announce.guest.came.kin` | "{name} stands at the door, {relation} of {dead}, and asks where the grave is. Your answer: [u] [h]." |
| `announce.guest.came.mother` | "An old goblin stands at the door with a white cloth. Her son was a captain, and she asks for what is left of him. Your answer: [u] [h]." |
| `announce.guest.came.thane` | "A rider: Thane {name} of {hall} hears that one eats well here, and would come on {date}, five in all. The rider waits a day for your answer: [u] [h]." |
| `announce.guest.let_in.maker` | "{name} is let in, and asks for more light." |
| `announce.guest.let_in.kin` | "{name} is let in, and does not want to sit down." |
| `announce.guest.let_in.mother` | "The goblin is let in. She says thank you, which nobody was ready for." |
| `announce.guest.let_in.thane` | "The rider is sent home with a yes. Thane {name} of {hall} comes on {date}." |
| `announce.guest.waits` | "{name} is still at the door, and goes in {hours} hours if nobody answers: [u] [h]." |
| `announce.guest.rider_waits` | "The rider of Thane {name} of {hall} still waits, and goes in {hours} hours if nobody answers: [u] [h]." |
| `announce.guest.asks` | "{name} has asked again where {item} is kept at night." |
| `announce.guest.sat_up` | "{name} and {dead} sat up the night together. In the morning there was one of them." |
| `announce.guest.soon` | "Thane {name} of {hall} is three days off. {short}" |
| `announce.guest.late` | "The road is not quiet, and Thane {name} of {hall} is not a fool. They wait a few days." |
| `announce.guest.arrived` | "Thane {name} of {hall} is here with four of their people, all of them hungry. The hall sits down this evening." |
| `announce.guest.left` | "They have counted themselves in {hall}, and are one short. {name} was under the table." |
| `announce.guest.feast.great` | "The hall sits down with Thane {name} of {hall}. They look for something to find fault with, and are still looking." |
| `announce.guest.feast.fair` | "The hall sits down with Thane {name} of {hall}. It is a good evening. {short}" |
| `announce.guest.feast.poor` | "The hall sits down with Thane {name} of {hall}, who says that they were not very hungry. {short}" |
| `announce.guest.gone.declined` | "The rider is sent home with a no. Thane {name} of {hall} will not ask again soon." |
| `announce.guest.gone.no_word` | "The rider has waited a day for an answer, and goes home without one. Thane {name} of {hall} will eat somewhere else." |
| `announce.guest.gone.refused` | "{name} is turned away, looks at the door for a while, and goes." |
| `announce.guest.gone.unanswered` | "Nobody has answered the door. {name} goes home." |
| `announce.guest.gone.sent` | "{name} is asked to leave, and does." |
| `announce.guest.gone.hungry` | "Two evenings with nothing on the table. {name} goes home, to eat." |
| `announce.guest.gone.unseen` | "{name} has not got to see {item}, and says that nobody at home will believe that there is one." |
| `announce.guest.gone.lesson` | "{name} has looked at {item} for three days. They show {pupil} how they would have done it, and go home to do it." |
| `announce.guest.gone.sold` | "{name} pays {bars\|gold bar\|gold bars} for {item}, and does not wait for supper." |
| `announce.guest.gone.caught` | "{by} met {name} in the night, with {item} under their coat. They say that they were going to ask." |
| `announce.guest.gone.robbed` | "{name} was gone before breakfast. So was {item}." |
| `announce.guest.gone.sat` | "{name} has sat by {dead} for two days, and leaves a silver mug. Somebody ought to drink from it, they say." |
| `announce.guest.gone.stayed` | "{name} has sat by {dead} for two days, and has asked if there is a bed." |
| `announce.guest.gone.took` | "{name} has waited long enough, and takes {dead} home." |
| `announce.guest.gone.without` | "There is nothing here to sit by. {name} goes home without {dead}." |
| `announce.guest.gone.bones` | "She wraps {dead} in the white cloth and carries him home. On the way out she looks at our gate for a long time." |
| `announce.guest.gone.earth` | "Nobody can show her where {dead} lies. She takes a handful of earth, and looks at our gate for a long time." |
| `announce.guest.gone.great` | "Thane {name} goes home to {hall} and says nothing at all, which means a great deal. They leave a gift of steel." |
| `announce.guest.gone.fair` | "Thane {name} goes home to {hall}, and leaves a barrel of black ale, to show how it is done." |
| `announce.guest.gone.poor` | "Thane {name} thanks the hall, and goes home to {hall}. They stop to eat at the first bend of the road." |
| `announce.guest.gone.fought` | "Thane {name} goes home to {hall}. They came for a supper, got a fight, and liked it better. They leave a gift of steel." |
| `announce.guest.gone.turned_back` | "The road was no road for a Thane. {name} has gone home to {hall}, and has eaten there." |
| `announce.guest.gone.bereft` | "They carry the word home to {hall}, and nothing else." |
| `announce.guest.died` | "{name} came here as a guest, and is dead. Their people will want to know how." |
| `announce.inspiration.offered` | "{dwarf} is inspired: {name}, {thing}." |
| `announce.inspiration.waiting.offered` | "{dwarf} still waits for an answer about {name}: {n\|day\|days}." |
| `announce.inspiration.waiting.held` | "{dwarf}'s {name} will fade in {n\|day\|days}. It still wants {missing}." |
| `announce.inspiration.waiting.held_bench` | "{dwarf}'s {name} will fade in {n\|day\|days}. Everything is there but {bench} that stands free." |
| `announce.inspiration.ready` | "{dwarf} has what {name} needs and has gone to the {bench}." |
| `announce.inspiration.lapsed.unanswered` | "{dwarf} has let {name} go, with no answer. It was a good one." |
| `announce.inspiration.lapsed.unmade` | "{dwarf} has let {name} go: the hall never had what it needs. It was a good one." |
| `announce.inspiration.lapsed.maker_gone` | "{name} will never be made. The one who thought of it is gone." |
| `announce.artifact.made` | "{dwarf} has made {name}, {made}. {lines}" |
| `announce.artifact.made_plain` | "{dwarf} has made {name}, {thing}. {lines}" |
| `announce.wake` | "The hall keeps a wake for {name}. {came} came." |
| `announce.wake.more` | "The hall keeps a wake for {name} and {n} more. {came} came." |
| `announce.names_read` | "The Night of Names. {reader} read {n\|name\|names} at the hearth: {names}." |
| `announce.names_read.long` | "The Night of Names. {reader} read {n\|name\|names} at the hearth: {names}. It took a while." |
| `announce.names_read.more` | "{n} more" |
| `announce.spat_on` | "The camel spat on {dwarf}." |
| `announce.ice_melted` | "The ice walls of {place} have melted." |
| `announce.roost_found` | "Bats. Hundreds of them. {dwarf} counted." |
| `announce.flier_swooped` | "{a_species_cap} swoops out of the sky at {dwarf}!" |
| `announce.animal_lost_nerve.one` | "{a_species_cap} has wounded {dwarf} and lost its nerve: it runs." |
| `announce.animal_lost_nerve.fill` | "{a_species_cap} has had its fill of us and goes home." |
| `announce.animal_lost_nerve.pack` | "The {animals} have wounded {dwarf} and lost their nerve: they run." |
| `announce.sentry.hidden` | "The {animals} are {verb} by {near}: something hides there." |
| `announce.sentry.dangerous` | "The {animals} are {verb} by {near}: they have seen {target}." |
| `announce.sentry.stranger` | "The {animals} are {verb}. It is {who}." |
| `announce.herald_gathered` | "{animals_cap} gather at {edge}." |
| `announce.animal_habit.eat` | "{a_species_cap} has eaten {thing} in {place}." |
| `announce.animal_habit.nest` | "{a_species_cap} has taken {thing} to its nest." |
| `announce.animal_habit.nest_full` | "{a_species_cap} has taken {thing} to its nest. It has {there} things there and is content." |
| `announce.animal_habit.carry_off` | "{a_species_cap} is dragging off {thing}." |
| `announce.animal_habit.strip` | "{animals_cap} have picked {thing} clean." |
| `announce.animal_habit.body_taken` | "{a_species_cap} is dragging off the body of {name}!" |
| `announce.animal_habit.body_eaten` | "{a_species_cap} has eaten the body of {name}." |
| `announce.animal_habit.pilfer` | "{animals_cap} have been in {place}." |
| `announce.animal_habit.dam` | "{animals_cap} have dammed the brook by {near}. Anyone can walk across on the dam until a tile of it is removed." |
| `announce.animal_habit.smell` | "{a_species_cap} has smelled {smell}, and is coming. It takes a dwarf on the way as gladly: [m] [S-k] sets a squad on it." |
| `announce.animal_habit.smell_again` | "{a_species_cap} has smelled {smell} again." |
| `announce.animal_habit.danger` | "{a_species_cap} is close to {dwarf}, who is outdoors. [m] [S-k] sets a squad on it, [m] [3] calls everyone in." |
| `announce.herd_moved.run` | "The {animals} are running, {from} to {to}." |
| `announce.herd_moved.ring` | "The {animals} have made their ring." |
| `announce.herd_passage.due` | "Dust in the {from}: the {animals} are coming, tomorrow." |
| `announce.herd_passage.begun` | "The {animals} are crossing, {about} of them." |
| `announce.vermin_seen` | "There are {animals} in the larder: {barrels\|barrel\|barrels} would hold what lies loose." |
| `announce.miasma_from` | "Miasma spreads from {what} in {place}." |
| `announce.miasma_rotten` | "{n} rotten {material}" |
| `announce.miasma_corpse` | "a rotting {species} corpse" |
| `announce.miasma_corpses` | "{n} rotting {species} corpses" |
| `announce.miasma_advice` | "A refuse stockpile outdoors, or a dump, takes rotten food away." |
| `announce.rot_soon` | "{n} food will rot within {days\|day\|days}; the largest stack is {stack} in {place}." |
| `announce.unburied` | "{n\|dead dwarf waits\|dead wait} for burial and no coffin is free: build coffins [b > Furniture], best in a tomb [z]." |
| `announce.unburied.awaited` | "{n\|dead dwarf waits\|dead wait} for burial: {beast} is still about where {who} lies, and nobody goes there." |
| `announce.unburied.few` | "{n\|dead dwarf waits\|dead wait} for burial and only {free\|coffin is\|coffins are} free: build {more} more [b > Furniture]." |
| `announce.unburied.free` | "{n\|dead dwarf waits\|dead wait} for burial: {free\|coffin is\|coffins are} free." |
| `announce.unburied.shut` | "{n\|dead dwarf waits\|dead wait} for burial and {shut\|coffin stands\|coffins stand} empty where no one can reach, {shut\|!at\|!the first at} ({x},{y},z{z}): something shuts the way in." |
| `announce.unburied.shut_coffin` | "{n\|dead dwarf waits\|dead wait} for burial and {shut\|coffin stands\|coffins stand} empty where no one can reach, {shut\|!at\|!the first at} ({x},{y},z{z}): the coffin at ({bx},{by},z{bz}) stands in the way." |
| `announce.unburied.shut_too` | "{shut\|coffin stands\|coffins stand} empty where no one can reach, {shut\|!at\|!the first at} ({x},{y},z{z})." |
| `announce.unburied.shut_too_coffin` | "{shut\|coffin stands\|coffins stand} empty where no one can reach, {shut\|!at\|!the first at} ({x},{y},z{z}): the coffin at ({bx},{by},z{bz}) stands in the way." |
| `announce.unburied.order` | "{n\|dead dwarf waits\|dead wait} for burial and no coffin is free or in stock: [o] order coffins, or set {tomb}'s coffins ready [z]." |
| `announce.unburied.order_no_tomb` | "{n\|dead dwarf waits\|dead wait} for burial and no coffin is free or in stock: [o] order coffins, and zone a tomb [z] to keep them ready." |
| `announce.unburied.few_order` | "{n\|dead dwarf waits\|dead wait} for burial, only {free\|coffin is\|coffins are} free and none in stock: [o] order {more} more." |
| `announce.unburied.tomb_full` | "{n\|dead dwarf waits\|dead wait} for burial: {tomb} is full. Zone another tomb [z]." |
| `announce.unburied.tombs_full` | "{n\|dead dwarf waits\|dead wait} for burial: every tomb is full. Zone another tomb [z]." |
| `announce.unburied.unreachable` | "{n\|dead dwarf waits\|dead wait} for burial: {who} {far\|!lies\|!lie} where no one can reach ({x},{y},z{z})." |
| `announce.unburied.unreachable_slab` | "{n\|dead dwarf waits\|dead wait} for burial: {who} {far\|!lies\|!lie} where no one can reach ({x},{y},z{z}); a memorial slab [b > Furniture] can stand in for a grave." |
| `announce.unburied.who_more` | "{name} and {more} more" |
| `announce.hospital_no_dressing` | "The hospital has no cloth or bandages: a bleeding dwarf cannot be bandaged. Buy them [c] or weave cloth at a loom." |
| `announce.no_hospital` | "No hospital: [z] [o] makes one." |
| `announce.starving_many` | "{n} dwarves are starving: {names}." |
| `announce.thirsting` | "{dwarf} is dying of thirst." |
| `announce.thirsting_many` | "{n} dwarves are dying of thirst: {names}." |
| `announce.starving_shut_in` | "{dwarf} is starving, shut in at ({x},{y},z{z}) with no way to food." |
| `announce.thirsting_shut_in` | "{dwarf} is dying of thirst, shut in at ({x},{y},z{z}) with no way to drink." |
| `announce.shut_in.thirst` | "The drink is outside the locked doors: {n\|dwarf is\|dwarves are} thirsty. [m] [1] opens them; drink kept inside the hall, or a well, keeps them drinking." |
| `announce.shut_in.hunger` | "The food is outside the locked doors: {n\|dwarf is\|dwarves are} hungry. [m] [1] opens them; food kept inside the hall keeps them eating." |
| `announce.crop_heat` | "{zone}: the heat has stopped the {name} ({n} of {m} crops over {max}°C all day on average). It grows again when the heat breaks; rock 3 levels below the surface stays mild all year." |
| `ui.starving_hint.slaughter` | "{animals} to slaughter ([n] then [S-s])" |
| `ui.starving_hint.slaughter_shop` | "{animals} to slaughter ([n] then [S-s]) at a butcher's shop [b > Workshops]" |
| `ui.starving_hint.fish` | "a {water} to fish (a fishing zone, [z] then [i])" |
| `ui.starving_hint.river` | "river" |
| `ui.starving_hint.lake` | "lake" |
| `ui.starving_hint.sea` | "sea" |
| `ui.starving_hint.gather` | "{n\|ripe shrub\|ripe shrubs} to gather: a Gather zone ([z] then [g]) picks its shrubs each time they fruit, or [d] then [g] once" |
| `ui.starving_hint.caravan_depot` | "the {civ} caravan sells food: build a trade depot [b > Special]" |
| `ui.starving_hint.caravan_trade` | "the {civ} caravan sells food: trade at the depot [c]" |
| `ui.starving_hint.shut_in` | "Food is in the stockpiles, but {n\|dwarf cannot\|dwarves cannot} reach it: [u] lists them." |
| `ui.starving_hint.none` | "Dwarves are starving, and nothing to eat is at hand: dig down to a cavern, or trade with the next caravan." |
| `announce.died.abroad` | "{name} fell on our raid." |
| `announce.died.bled_out` | "{name} has bled to death." |
| `announce.died.bled_out.no_dressing` | "{name} has bled to death: there was no bandage or cloth to bandage the wound. Buy them [c] or weave cloth at a loom." |
| `announce.died.bled_out.dressing_shut_out` | "{name} has bled to death: the cloth was outside the locked doors. Keep cloth in the hospital." |
| `announce.died.bled_out.dressing_out_of_reach` | "{name} has bled to death: no medic could reach the cloth. Keep cloth in the hospital." |
| `announce.died.bled_out.dressing_shut_out.depot` | "{name} has bled to death: the cloth was at the depot, outside the locked doors. Keep cloth in the hospital." |
| `announce.died.bled_out.dressing_out_of_reach.depot` | "{name} has bled to death: the cloth was at the depot, where no medic could reach it. Keep cloth in the hospital." |
| `announce.died.bled_out.no_medic` | "{name} has bled to death: no one else had Medicine enabled to bandage the wound ([l] Labors)." |
| `announce.died.bled_out.no_way` | "{name} has bled to death where no medic could reach." |
| `announce.died.bled_out.dressing_held` | "{name} has bled to death: every bandage and cloth was held for other wounded. More cloth, or more dwarves with Medicine [l], tend more of them at once." |
| `announce.died.starvation` | "{name} has starved to death." |
| `announce.died.thirst` | "{name} has died of thirst." |
| `announce.died.infection` | "{name} has died of an infection." |
| `announce.died.frozen` | "{name} has frozen to death in the ice." |
| `announce.died.bridge_crush` | "{name} has been crushed by a bridge." |
| `announce.died.killed_by` | "{name} has been killed by {killer}." |
| `announce.died.killed` | "{name} has died of wounds." |
| `announce.died.burnt` | "{name} has burned to death." |
| `announce.died.magma` | "{name} has died in magma." |
| `announce.died.drowned` | "{name} has drowned." |
| `announce.died.lightning` | "{name} has been struck dead by lightning." |
| `announce.died.fell` | "{name} has died in a fall." |
| `announce.died.slaughter` | "{name} has been slaughtered." |
| `announce.died.dawn` | "{name} has fallen to dust." |
| `announce.immigrant_named` | "{names} has come to join the hall." |
| `announce.immigrants_named` | "{names} have come to join the hall." |
| `announce.immigrant_skilled` | "{name} ({skill} {level})" |
| `announce.immigrant_child` | "{name} (a child)" |
| `announce.list_and` | "{list} and {last}" |
| `announce.immigrants_counted` | "{count} dwarves have come to join the hall. [u] lists them." |
| `announce.immigrants_counted_children` | "{count} dwarves have come to join the hall, {children\|of them a child\|of them children}. [u] lists them." |
| `announce.threat_warning.few` | "{cause}A few {civ} raiders have been seen at {edge}. They will come {when}{with}.{heard}{aim}" |
| `announce.threat_warning.band` | "{cause}A band of {civ} raiders has been seen at {edge}. They will come {when}{with}.{heard}{aim}" |
| `announce.threat_warning.horde` | "{cause}A horde of {civ} raiders has been seen at {edge}. They will come {when}{with}.{heard}{aim}" |
| `announce.threat_warning.siege` | "A {civ} siege, {band}, has been seen at {edge}. They will come {when}{with}.{heard}" |
| `ui.threats.size.few` | "a few" |
| `ui.threats.size.band` | "a band" |
| `ui.threats.size.horde` | "a horde" |
| `ui.threats.cavern_breached_at` | "{n}: open at ({x},{y},z{z})" |
| `ui.threats.cavern_monsters` | "{n\|monster\|monsters}, {reach} can reach the halls" |
| `ui.threats.cavern_no_monsters` | "no monsters" |
| `ui.threats.reach_none` | "none" |
| `ui.rot.fresh` | "fresh" |
| `ui.rot.stale` | "stale" |
| `ui.rot.rotten` | "rotten" |
| `ui.rot.rots_in` | "{stage}, rots in {n\|day\|days}" |
| `ui.rot.gone_in` | "{stage}, gone in {n\|day\|days}" |
| `ui.rot.not_now` | "{stage}, not rotting here" |
| `ui.rot.keeps` | "keeps, never rots" |
| `ui.stocks.rot_soon` | "{n} rot within {days\|day\|days}" |
| `ui.place.open` | "the open" |
| `ui.place.halls` | "the halls" |


## Hints

Shown once, as notes prefixed with `☼`, when the trigger holds (checked hourly, except the hauling shortage on DayPassed, `hint_starving` on its `Starving` event, `hint_quality` on the `ItemCrafted` of the first item of fine quality or better whose maker is not Legendary in its recipe's skill (a beginner's hint; a fortress's hints shown are saved, so it never shows again after a load), `hint_mood` on the `MoodTierChanged` event that made the first miserable line, `hint_alert` on a raid's event when no warning came before it, `hint_walk_beds` and `hint_walk_food` on 10's sleep, meal and drink events, `hint_study_done` on the first `StudyCompleted` and `hint_brought` on the first `WorkshopBrought`, `hint_named_captain` on the first `CaptainArtifactWarned`, `hint_artifact` on the first `ArtifactGained`, `hint_born` on the first `AnimalBorn`, `hint_carving` on the first engraving done, `hint_stone` and `hint_ore` on the `WorkshopBlocked` that calls them, `hint_thane` on `SeasonChanged`, and `hint_panel_letters`, `hint_paused`, `hint_water` and `hint_study` at the player's action that triggers them). A hint that another has said already, or that tells of what the player has done, counts as shown and is not (24 § Hints). In a fortress that studies, a hint that names a workshop the hall has not researched adds, for each, "The hall researches the clothier's shop at the carpenter's workshop before it can build one." (`ui.hint.study_where`): `hint_containers` the clothier's shop, `hint_fuel` the wood furnace, `hint_cage` the kennel, `hint_magma` the forge, `hint_glowcap` the jeweler's workshop, `hint_cap` the runeforge. Ids and triggers:

| id | Trigger | Text |
|---|---|---|
| `hint_dig` | tick 1, unless a dig has been ordered; not while the tutorial runs | "Designate a place to dig with [d]. Dwarves dig into rock faces from the side." |
| `hint_still` | no still exists and drink < 40 units | "Dwarves need drink. Build a still [b > Workshops] and brew from plants." |
| `hint_stockpile` | no stockpile exists and items on the ground > 20 | "Set up a stockpile [z] so hauled goods have somewhere to go." |
| `hint_winter` | day 20 of spring, year 1 | "Winter comes in 60 days, and little grows in the open then. Cave crops grow in the dark, and three levels down it stays warm." |
| `hint_hearth` | no hearth and at least one dining hall or 5 bedrooms | "A hearth makes a hall a home. Build one [b > Special] in your main hall." |
| `hint_containers` | a drink or seed stockpile exists without barrels or bags | "Stockpiles need barrels for drink and bags for seeds. The carpenter makes barrels; the clothier makes bags." |
| `hint_barrel` | a workshop is blocked because no barrel is empty | "A brew needs an empty barrel, and a barrel that holds food or seed is not empty. Order a barrel at the carpenter's workshop." |
| `hint_fuel` | a smelter or forge is blocked for fuel | "Smelters and forges need fuel. A wood furnace makes charcoal from logs; coal seams burn too." |
| `hint_hunter` | a living fortress dwarf has hunting enabled and no crossbow or bow exists | "Hunters need a crossbow and bolts, or a bow and arrows." |
| `hint_farm` | a farm plot placement is refused | "Farms need soil, mud left by water, or cave loam." |
| `hint_seeds` | first harvest | "Harvest returns a seed, half the time two. Brewing and cooking do not." |
| `hint_room` | a bedroom zone with tier bare exists for 3 days | "A room needs walls or doors around it, a bed, and smooth stone to be worth sleeping in." |
| `hint_alert` | first `ThreatWarning`, or the first fortress dwarf wounded by an animal, or a raid's arrival (`RaidArrived` of a raid, a siege or bandits) or an ambush sprung while the alert is Calm | "Click a door and choose Lock on alert. Then [m] and [3] raise the Hearth alert: civilians go to the hearth and those doors lock, but a dwarf in dire need still goes out to eat, drink or sleep, and the medics still tend the wounded." |
| `hint_depot` | day 26 of spring, year 1 | "The Hillfolk's caravan comes in a week or two. Build a trade depot [b > Special] and move goods to it: stone crafts sell." |
| `hint_hospital` | first serious wound to a dwarf of the fortress with no hospital | "A hospital zone needs a bed, a chest, cloth and thread. Put it behind the doors that lock on alert: nobody fetches cloth through a locked door. Brightleaf treats infection." |
| `hint_immigration` | first `ImmigrationSkipped` for spirit | "Immigrants come at the turn of the season when hall spirit is 55 or more. Good rooms, meals and drink raise it." |
| `hint_gate` | first raid ended | "A drawbridge over a channel is the surest gate. Build a lever inside [b], click it, press [i] and click the bridge; [y] pulls it." |
| `hint_fortify` | first fortification placed | "A dwarf beside a fortification shoots through it, and shots in at one beside it hit 1 time in 4. But a raider who stands beside the slit too shoots back at open odds, and on through it into the room behind. Keep a ditch between the slits and the raiders' path, or, better, fire down on it from one level above." |
| `hint_line_of_fire` | the first hit from beyond arm's reach by a hostile that attacks from range on a dwarf of the fortress indoors and not on duty | "Raiders are shooting into the halls. The tiles they can shoot into show red on the map, and dwarves keep out of them while they can. A raider beside a fortification shoots through it: wall off the way from the slits into the hall, or set the slits back behind a ditch." |
| `hint_cage` | first cage trap built | "Cage traps catch anything smaller than a wyrm. Place a full cage with [b] [f] Cage: there the beast can be tamed, with a kennel, kept or let go. Or sell it as it is." |
| `hint_troll` | first `ThreatWarning` that names a ram or trollkin (a siege's, or a party's with a ram), with the warning | "Trollkin break doors, and a siege's ram breaks built walls too; raised bridges and rock hold. A metal door holds longest." |
| `hint_siege` | first `ThreatWarning` of a siege, with the warning | "A siege is more than a squad can meet on open ground. Station the squads inside [m], behind your traps, and bring in what you would miss. [?] Later says more." |
| `hint_picklock` | first `LockPicked` | "A picked lock is open, not broken: lock the door again. No picklock opens a metal door, and a war dog by the gate scares it off." |
| `hint_sapper` | first `TunnelBroke` | "A sapper digs through soil, never rock or anything built: put the gate in rock, dig the moat down to rock, or line the soil with built walls. A tunnel that is heard shows on the map; post a squad at its mouth, and wall it up after." |
| `hint_rockgnaw` | first `TunnelHeard` by a rockgnaw | "A rockgnaw gnaws through rock, but never through anything built. Its driver walks behind it: kill the driver and the beast turns on the goblins. Post a squad and an archer at the tunnel's mouth on the map, and keep a second line locked inside." |
| `hint_deep` | first `VeinFound` deepsilver | "Deepsilver lies beside the Sea of Fire. Taking it wakes the Hollow. The threats panel shows the Deep gauge." |
| `hint_magma` | first magma seen (`TilesDiscovered`) | "A forge over channeled magma needs no fuel. Build it of magma-safe stone." |
| `hint_deep_cavern` | first cavern 3 breach on a map with deepsilver | "The third cavern lies open. Deepsilver lies within two tiles of magma, at the bottom of the world: the Sea of Fire's rim and the magma pools of the deep caverns." |
| `hint_haulers` | DayPassed: more than IDLE_HAULER_WARNING items want hauling and fewer than HAULER_WARNING_MIN_WORKERS dwarves have hauling enabled | "Items are waiting to be hauled. Enable hauling for more dwarves in the labors panel." |
| `hint_no_miners` | a dig designation exists, a grown dwarf of the fortress is on his feet and none has mining enabled; hourly | "No one has mining enabled. Turn it on in Labors [l]." |
| `hint_shelter` | from day 3 of the first spring, no squad exists | "Wild beasts will come. Dig a hall into rock and put a door on it. Make a squad in [m] and arm it with iron spears: clubs lose to boars. Order a kill when a beast comes." |
| `hint_predator` | first `AnimalSpawned` of a species that hunts dwarves (`animals.huntsDwarves`) while the fortress has a shelter (a hearth hall, a built door or a bedroom zone) | "A beast that hunts dwarves is near. [m] then [3] raises the Hearth alert: civilians go to the hearth and the doors set to Lock on alert shut (click a door to set it). [n] then [2] says where it is; a click on its row shows it." |
| `hint_predator_open` | first `AnimalSpawned` of a species that hunts dwarves while the fortress has no shelter | "A beast that hunts dwarves is near. [m] then [3] raises the Hearth alert once your hall has a door: before that there is nowhere to shelter, and the dwarves work on in the open. [n] then [2] says where it is; a click on its row shows it." |
| `hint_food` | edible items in stock fall below `HINT_FOOD_DAYS` days for the population, hourly | "Food is running low. Check the farm plots' crops [z], order meals at a kitchen, and gather plants [d]." |
| `hint_starving` | the first `Starving` of the fortress for hunger, after that day's starving line | "Dwarves are starving, and there is food at hand: {food}." |
| `hint_no_path` | a job remains blocked unreachable for a whole day from first hourly observation, but for a designation other designations lead to (11) and a hunt, whose animal moves by itself | "Jobs are blocked: no path. Check for doors, water and undug rock." |
| `hint_glowcap` | glowcap seeds in stock; or a sanctum zone, or a building tagged `rune_circle`, exists with no glowcap seeds in stock | "Glowcap grows in the dark under a glowstone lamp, from seeds the Mountainhome sells in spring or from a glowcap patch in the caverns: order a lamp at a jeweler's ([o], 'Glowstone lamp'), then place it [b > Furniture > Statue] in the middle of a dark plot." |
| `hint_glowcap_patch` | first glowcap patch discovered (`TilesDiscovered` of a tile whose plant is `glowcap_patch`) | "A glowcap patch: gather it [d g] for glowcap and, sometimes, its seed." |
| `hint_web` | first spider's web discovered (`TilesDiscovered` of a tile with the `web` flag) | "Webs are silk. Those on our own ways are gathered by themselves; over those in a cavern draw a Gather zone [z]. She who spun them may be near." |
| `hint_runeforge` | a runeforge is placed | "The runeforge burns vials, not coal." |
| `hint_staff` | a runeforge is built | "A staff is a stone on a stick: the stone is the spell, the dwarf is the fuel." |
| `hint_wand` | a wand or a staff in stock | "A wand is quick and soft; a shod staff is slow and hard." |
| `hint_sanctum` | a sanctum zone exists | "Build the sanctum in stone." |
| `hint_rune_metal` | a dwarf of the fortress has rune of their own | "Iron drinks the rune: a runecaster in mail recovers slowly." |
| `hint_draught` | a draught in stock | "One draught, then three days' rest." |
| `hint_herbs_eaten` | a dwarf eats a raw plant while a work order for a draught brewed from plants stands | "Hungry dwarves ate the plants a draught was waiting for. Order the draught before the crop ripens, and its job takes the first of the harvest." |
| `hint_cellar` | a stockpile with the cellar setting on is not a working cellar (hourly) | "A cellar must be dark and between 2 and 14 °C. Oak barrels age in a year, other wood in two." |
| `hint_pallet` | first `Slept` on the floor with a pallet's materials (wool, fiber, straw, reeds, or cloth beyond what is kept for wounds) in stock | "A pallet needs no workshop: build one from straw or cloth and nobody sleeps on the floor." |
| `hint_straw` | an order or a pallet waits for the cloth kept for wounds, and there is none of a pallet's other materials (`WorkshopBlocked` with `cloth_kept`, or a pallet placed) | "Straw makes a bed too, and so does flax: gather it and process it at the kitchen. Or let the kept cloth go: [w] in Orders and in Jobs." |
| `hint_rack` | first `drying_rack` built | "A rack dries what it holds. Outdoors it dries twice as fast in clear weather, and not at all in rain." |
| `hint_pyre` | 10 bodies that a bone-caller could raise lie in the open, and no `pyre` stands | "The dead in the yard draw beasts and bone-callers. A pyre [b > Special] burns foes and beasts at dusk; what they wear is taken off first. Or give them a covered stockpile [z] that takes Corpses." |
| `hint_hive` | a built hive with too few flowers in reach | "Bees need flowers: three within six tiles of the hive. Look for a meadow." |
| `hint_skylight` | first glass floor built over open space | "A glass floor is a skylight: crops below grow in every season, as warm as the rock around them." |
| `hint_spider_ranch` | first caged spider placed in a cage building | "The spider does not need feeding. Nobody has asked it." |
| `hint_rot` | the first food item of the fortress turns stale | "Food rots: loose, meals and raw food keep two or three weeks, raw meat and fish a few days. In the wagon, or in a barrel on a Food stockpile [z], food keeps four times as long; the carpenter makes barrels. Smoked or salted meat keeps." |
| `hint_breach` | first cavern a walker can enter (`CavernBreached` with `open`, or `CavernOpened`; 03 § Discovery) | "A cavern lies open to the fortress, and what lives there can walk in. Wall the opening off [b > Constructions] or hang a door in it set to Lock on alert." |
| `hint_panel_letters` | a panel's own letter acts where that letter also opens a panel (§ Panels) | "Inside a panel its own letters come first. Esc, then a letter, opens another panel." |
| `hint_paused` | the first designation, zone, building or work order made while the fortress is paused and has not run since it was entered (embarked or loaded); not while the tutorial runs | "Time is paused, so nothing happens yet. [Space] runs the fortress, [+] and [-] change the speed." |
| `hint_water` | the first dig, channel, ramp or stair marked beside deep water (24 § Input model, Beside deep water) | "Water runs along its own level for some twenty to thirty tiles and stops. With full water above it, it runs to the end of the tunnel. [?] Later says how deep to dig, and how to shut it." |
| `hint_mood` | the first miserable line of the fortress, after it (`MoodTierChanged`) | "A miserable dwarf works slower and may sulk. The Mood panel [e] says what helps." |
| `hint_quality` | the first item of fine quality or better made in the fortress by a maker not Legendary in its recipe's skill (`ItemCrafted`), naming its maker and the item | "{dwarf} made {what}. Quality comes from skill: a dwarf who works one craft gets better at it, and from Master (18) can make a masterwork. Give a workshop one worker [w]." |
| `hint_cap` | the living dwarves of the fortress reach its population cap (21), hourly | "The fortress has reached its population cap: [p] raises it. The idle wait in the hearth hall. For more to do, put a squad on Train [m], dig down to the caverns and what the deep holds, or build a runeforge [b > Workshops] for runecraft." |
| `hint_powder_fire` | a stockpile that takes blasting powder or kegs has a tile within 2 tiles of a fire (a burning tile, or a forge, furnace, kiln, kitchen, still, smokehouse or hearth), hourly | "Powder goes off near fire and heat. Keep its stockpile 3 tiles or more from forges, furnaces, kitchens, stills, the hearth, magma and burning ground; a powder keg goes up as a blast, and takes the kegs beside it." |
| `hint_walk_beds` | the last `WALK_HINT_ERRANDS` sleeps of the fortress (`Slept`) were walked to over `WALK_HINT_TILES` tiles on average (10's `walked`); `{tiles}` is that average | "Dwarves walk {tiles} tiles to bed on average. Beds, food and drink near the workshops save long walks." |
| `hint_study` | Build › Workshops is shown in a fortress that studies (12 § Studies) while some workshop type is not known: listed under Research, or counted by its last line | "A workshop the hall does not know is researched at one it has. The list ends with them, headed Research: Enter orders the trials. More of the craft makes them faster, and a dwarf at level 5, a migrant too, brings the workshop." |
| `hint_study_done` | the fortress's first `StudyCompleted` (12 § Studies), after its line | "Trials go faster for a dwarf with more of the craft they take, and a dwarf with a workshop's craft at level 5 brings that workshop outright. A workshop's panel lists what can be researched there." |
| `hint_brought` | the fortress's first `WorkshopBrought` (12 § Studies), after its line | "A dwarf with a workshop's craft at level 5 brings that workshop: the hall can build it without research. Migrants bring theirs when they come, and a dwarf brings one on reaching level 5." |
| `hint_butcher_unknown` | a fortress that studies does not know the butcher's shop, and a corpse of a butcherable species fresh enough to butcher lies on the map, hourly | "A kill lies unbutchered: the hall has not researched the butcher's shop. That is done at the kitchen, a trial at a time, from meat, fish or a meal; Build [b] lists it under Research." |
| `hint_thane` | at a `SeasonChanged`, the fortress has no living Thane and at least `THANE_HINT_DWARVES` living dwarves, and had both at the `SeasonChanged` before (24 § Hints) | "Nobody is Thane. A Thane wishes for something each season, and a wish met cheers the whole fortress. Units [u], then [t] on a dwarf, to give a title." |
| `hint_walk_food` | the last `WALK_HINT_ERRANDS` meals and drinks of the fortress (`MealEaten`, `DrankAlcohol`, `DrankWater`, `DrankFromPlant`) were walked to over `WALK_HINT_TILES` tiles on average; `{tiles}` is that average | "Dwarves walk {tiles} tiles to their food and drink on average. Food, drink and beds near the workshops save long walks." |
| `hint_inspiration` | the fortress's first `InspirationOffered` (10 § Inspiration), after its line | "A master has an idea for one great work. A click on its line in the log reads it, or Units [u], then [v] and [Enter]. Yes costs nothing until the work is done; no costs a small sulk." |
| `hint_inspiration_yes` | the first `InspirationAnswered` with a yes | "The list of an idea is kept from every order that does not name its material. The maker begins once all of it is in stock and a bench stands: what is short is in Units [u], then [v]." |
| `hint_artifact` | the fortress's first `ArtifactGained` (13 § Artifacts), after its line | "A thief takes the dearest thing it can reach. Give an artifact a bearer, or lock it up. Stocks [s] lists the artifacts, and what each one does." |
| `hint_named_captain` | the first `CaptainArtifactWarned` (18 § Artifacts in captains' hands), after its line | "Their captain carries a named piece. What it does is in the log and under Threats. A cage trap does not care how hard it hits." |
| `hint_born` | the fortress's first `AnimalBorn` (08 § Breeding), counting the young of its kind born that tick | "The hall's first young: {young}. Animals with a mate breed by themselves. [n] lists them." |
| `hint_carving` | the first engraving finished (`JobCompleted` of an `engrave` job) | "A carving shows something that happened here: [k] on it reads it." |
| `hint_stone` | the first workshop idle for want of a stone (`WorkshopBlocked`) while the fortress has none, after its line | "Not every tile of rock gives a stone: about three in ten do. Dig on." |
| `hint_ore` | the first workshop idle for want of ore (`WorkshopBlocked`; a smelter, or the mason's workshop that works the smelter out), after its line, or the first search in Orders that says ore is needed, or a day from summer of Year 1 on (its first look at midnight) in a hall that has dug rock, has seen no ore of iron or copper and has been told of none; `{seen}` names, of the rocks seen so far, those that may hold iron and copper (the hosts of [minerals-and-metals.md](minerals-and-metals.md) § Ores), or says that none does | "Ore runs in veins, and in a wall it shows in a colour of its own; [k] names it. {seen} Cut a stair four levels down and a narrow tunnel from it to each side: a miner notices iron and copper some ten tiles off, says which way, and marks the spot. Some levels farther down lie the caverns: [t] says how deep." |
| `hint_anvil` | from day 20 of winter until the Mountainhome's caravan is due (spring, before `CARAVAN_DAY_MIN`, from year 2), in a hall with no forge, no anvil and none asked for | "A forge wants an anvil, and an anvil is made only at a forge. The hall has none. The Mountainhome's caravan comes early in spring, and no other brings one: [c] asks for it before they set out." |
| `hint_master` | from the autumn of Year 2 on, in a hall of 12 dwarves or more in which nobody has level 5 in a making skill (10 § Inspiration), hourly | "Nobody here is on the way to master a craft, and only a dwarf who knows one well has ideas for great works. Work makes a master: a standing order at a workshop, the same craft day after day. [w] on the workshop gives it one worker." |
| `hint_ore_sign` | the first `OreNoticed`, after its line | "Follow the word: a stair to that level first, then a narrow tunnel to that side. Within three tiles a miner speaks again. [k] on the marked spot repeats the word." |
| `hint_shallow_farm` | a farm plot in the dark lies where a clear winter night is under what every cave crop bears (2°C) | "A cave farm so near the surface stands still in winter: under 2°C nothing grows. Three levels down it stays warm all year, and a farm there needs soil, or mud from water let in." |

`hint_starving`'s `{food}` is what the fortress could eat now, read when the hint shows, as clauses joined by "; " in this order and only those that hold (`ui.starving_hint.*`, § Announcement strings):

1. **Animals to slaughter**: the living tame animals of a butcherable species with meat that a slaughter mark would take (not marked already, not war- or hunting-trained, not assigned to a dwarf; 08 § Slaughter), counted by species in name order ("2 cows, 2 goats and 4 chickens"); `slaughter_shop` in place of `slaughter` while no butcher's shop is built.
2. **Water to fish**: no fishing zone exists, and a body of open water (09 § Fishing's bodies, not a cavern's) of at least `MIN_FISHING_TILES` tiles has a bank a fishing zone could take; the largest names its kind, `river` or `lake`.
3. **Shrubs to gather**: the mature shrubs with an edible yield (`plants.md`) that no gather designation covers and no Gather zone holds (the zone marks them at the next `DayPassed`, 09 § Gathering). The clause names the Gather zone first, the standing tool that picks the shrubs each time they fruit, and the one-shot designation after it.
4. **A caravan**: a caravan on the map, not packing or leaving, whose merchant goods hold an edible item; `caravan_depot` while no trade depot exists, else `caravan_trade`.

With none of them the hint is `ui.starving_hint.none`. Reach comes first: while the fortress stores food (13's `countAvailable` of edible items) and some dwarf starving now (hunger at `NEED_MAX`) can reach none of it (no edible item on its walker label, 22), the hint is `ui.starving_hint.shut_in` with the count of such dwarves instead ("Food is in the stockpiles, but 1 dwarf cannot reach it: [u] lists them."), and lists nothing to slaughter, fish or gather. Its keys follow the live bindings as every hint's do.

## Tutorial

The tutorial's steps, in order (`../04-implementation/ui-screens/menus-and-world.md` § Tutorial). `Check` names one of the fixed checks of that section; `Highlight` is a fortress panel id, or `z`, `speed` or `menu`, a field of status row 1. The text is the string `tutorial.<id>`; each `[k]` key in it, and each key word, is shown as its binding has it now. `{undug}` is what the inside of the hill looks like: grey in graphics mode, black in glyph mode. `{face}` is the rock beside open ground, which can be reached: grey in graphics mode, hatched rock in glyph mode, whatever its colour.

| id | Check | Highlight | Text |
|---|---|---|---|
| `view` | `view_moved` | `z` | "Welcome to your hall. Move the view with ←→ ↑↓ (or drag with the middle button). Then go one level down with [<] and up again with [>] (or the wheel); the z field below shows the level. The plain {undug} is the inside of the hill, not dug yet." |
| `look` | `looked` | `look` | "Look at things with [k], or a click on the map. The look panel lists all that is on the tile, and a click on a dwarf opens its view; the status row names what is under the pointer. Look at a tile, then at one of your dwarves." |
| `speed` | `paused_and_sped` | `speed` | "Time stands still while the game is paused. [Space] pauses and resumes, and [+] and [-] change the speed. Run the fortress at 2× or 4×, then pause it again." |
| `dig` | `dig_designated` | `designate` | "Open Designate with [d]: Dig is chosen. First the way in: click the {face} right beside open ground, then the third tile straight into it (or Enter twice), a passage one tile wide. It can take a door. Behind it dig a box from corner to corner: five by five is a good first room. They start once time runs: [Space]." |
| `stairs` | `stairs_designated` | `designate` | "Under the soil is rock, and workshops want its stone. In Designate, [w] chooses stairs: press Enter in a corner of your first room, go four levels down with [<], and press Enter again. That is a whole shaft." |
| `stockpile` | `stockpile_made` | `zones` | "Hauled goods need a place. Go back up with [>], open Zones with [z], choose a stockpile with [s], and drag a rectangle over open floor. A new stockpile takes nothing: choose its Preset with [p] (Everything will do)." |
| `workshop` | `workshop_placed` | `build` | "Close Zones with Esc (twice from a zone's settings), then open Build with [b] and [w] for the workshops. Choose the mason's workshop with ↑↓ and Enter, then click a free spot, or Enter at the cursor. It wants 2 stone: dig a room at the foot of the shaft too. Three tiles of rock in ten give one." |
| `study` | `study_ordered` | `orders` | "A hall researches its other workshops at the ones it knows, by trials. Open Orders with [o]; [n] adds an order. Type craftsdwarf, and Enter orders the craftsdwarf's workshop, listed under Research. What it makes sells to caravans." |
| `order` | `order_queued` | `orders` | "Workshops make what is ordered. In Orders, [n] adds another order: type blocks, or part of any name. The hearth will want 3 and a stone gives 2, so make the quantity 2 with [+]; then press Enter. An order waits for a workshop that can make it." |
| `farm` | `farm_plot_made` | `zones` | "Food grows on soil. In Zones ([z]), [f] chooses a farm plot: drag it over soil or grass. Its settings then show the seasons: Enter lists this season's crops, and ↑↓ and Enter choose one." |
| `labors` | `labors_changed` | `labors` | "A dwarf works only at the labors that are on. Open Labors with [l]: ↑↓ choose a dwarf, a click on a cell turns that labor on or off, and [a] turns the whole row." |
| `save` | `saved` | `menu` | "Save your fortress: [F5] makes a quick save, and Esc opens the game menu, which has Save. Saves are kept in this browser." |
| `trees` | `trees_felled` | `designate` | "Wood is next. In Designate ([d]), [t] chooses Chop trees: drag a box over the nearest wood. Fell until the bar at the top reads Wood 12, with time running." |
| `beds` | `beds_stand` | `build` | "Nobody likes to sleep on the ground. The wagon brought 3 beds: in Build ([b]), [f] lists the furniture; set them in your first room. Then draw a bedroom over one with [z] and [b]: the Thane takes it. Beds with no bedroom are for anyone." |
| `hearth` | `hearth_lit` | `build` | "Now the heart of the hall. In Build ([b]), [s] lists the hearth: set it in the middle of a room, with space to sit around it. It takes 3 blocks and a log." |

## Milestones (legend record)

| id | Trigger | Text |
|---|---|---|
| `m_hearth` | `HearthLit` | "The hearth was lit." |
| `m_metal` | first `ItemCrafted` of a metal bar | "The first bar was smelted." |
| `m_cavern1` | `CavernBreached` 1 | "The first cavern was breached." |
| `m_cavern2` | `CavernBreached` 2 | "The second cavern was breached." |
| `m_sea` | `CavernBreached` 3 or the Sea of Fire discovered | "The Sea of Fire was seen." |
| `m_fifty` | population ≥ 50 | "Fifty dwarves lived in the hall." |
| `m_magma_forge` | first magma forge completed | "The forge burned without fuel." |
| `m_steel` | first steel bar | "Steel was made." |
| `m_deepsilver` | first `DeepsilverMined` | "The pale metal was taken." |
| `m_hollow` | first Hollow-born killed | "A thing of the Hollow was slain." |
| `m_wyrm` | first magma wyrm killed | "A wyrm was slain." |
| `m_raid` | first `RaidEnded` repelled or wiped | "The first raiders were driven off." |
| `m_royal` | first royal room | "A royal hall was made." |
| `m_decade` | year 11 | "Ten years in the deep." |
| `m_legend` | first `LegendaryReached` | "A legend walked the halls." |
| `m_summon` | first `SummonCalled` | "A summoning was answered." |
| `m_stone_set` | first `StoneSet` | "A stone was first set at the runeforge." |
| `m_runecaster` | `FirstRunecaster` | "A dwarf first held the rune." |
| `m_siege` | first `RaidEnded` of a siege, repelled, wiped or withdrawn | "A siege broke on the gate." |
| `m_black_day` | the day the most fortress dwarves died, when at least `LEGEND_BLACK_DAY_DEATHS` | "The blackest day: {n} dwarves fell." |
| `m_study` | first `StudyCompleted` | "The hall first worked out a craft." |
| `m_benches` | every workshop type known, in a fortress that studies | "The hall knew every workshop." |
| `m_captain_rested` | first `RevenantRested` | "{name} was buried and rose no more." |
| `m_mere_quiet` | `MereQuiet` | "The black mere went quiet." |
| `m_first_artifact` | first `ArtifactGained` | "{name} was the hall's first artifact." |
| `m_inspired_work` | first `ArtifactMade` | "A work of inspiration was made." |
| `m_great_beast` | first `BeastLeft` | "A great beast came to the hall and went." |
| `m_bestiary` | `BestiaryEntry` with `whole` | "Every beast of the region was known to the hall." |
| `m_hold` | `PlaceSacked` of a `goblin_hold`, nobody left standing | "A goblin hold was taken." |

## Confirmations

| id | Text | Default |
|---|---|---|
| `c_deepsilver` | "Deepsilver is the finest metal in the world. Taking it wakes the Hollow: creatures will come up through the rock where it was mined. Working it at the runeforge or the laboratory wakes the Hollow too. Mine it?" | No |
| `c_retire` | "Retire {fortress}? The hall will be recorded in the Legends. Saves made before now can still be loaded." | No |
| `c_abandon` | "Abandon {fortress} and choose a new site on this world? The hall will be recorded in the Legends. Saves made before now can still be loaded." | No |
| `c_quickload` | "Load the quick save? Unsaved progress will be lost." | No |
| `c_inspiration_no` | "Tell {dwarf} no? {name} will not be made, and it takes a while to have another idea." | No |
| `c_remove_zone_crops` | "This plot has {n} growing crops. Remove it?" | No |
| `c_remove_stockpile_items` | "This stockpile holds {n} items. They will stay where they are. Remove it?" | No |
| `c_disband_squad` | "Disband {squad}? Members put its gear down, once they are out of danger." | No |
| `c_deconstruct_workshop` | "This workshop has {n} orders. Deconstruct it?" | No |
| `c_load_snapshot` | "Load the {season} snapshot? The current game continues to exist as its own saves." | No |
| `c_delete_save` | "Delete {save}? This cannot be undone." | No |
| `c_main_menu` | "Return to the main menu? Unsaved progress since {time} will be lost." | No |
| `c_embark_no_pick` | "Embark without a pick?" | No |
| `c_embark_no_axe` | "Embark without an axe?" | No |
| `c_embark_no_food` | "Embark with no food?" | No |
| `c_embark_no_drink` | "Embark with no drink?" | No |
| `c_embark` | "Embark now? {summary}." | Yes |
| `c_load_loadout` | "Load {loadout}? It replaces the skills and supplies you have set." | No |
| `c_overwrite_loadout` | "A loadout named {loadout} is saved already. Replace it with this one?" | No |
| `c_delete_loadout` | "Delete the loadout {loadout}? This cannot be undone." | No |
| `c_leave_embark` | "Go back to the world map? The skills and supplies you have set here are lost." | No |
| `c_melt_items` | "Mark {n\|unit\|units} of {what} for melting? Melted items are gone; the smelter gives back part of their metal as bars." | No |
| `c_dump_items` | "Mark {n\|unit\|units} of {what} for dumping? Dwarves will carry every one of them to a dump zone." | No |
| `c_dump_selection` | "Dump everything on these {n} tiles? Dwarves will carry it to a dump zone." | No |
| `c_slaughter_animal` | "Slaughter {animal}? It will be butchered for meat, hide and bone." | No |
| `c_slaughter_herd` | "Slaughter {animals}? They will be butchered for meat, hide and bone." | No |
| `c_suspend_workshop` | "Suspend {workshop}? Its current job stops and its orders wait until you resume it." | No |
| `c_deconstruct_building` | "Take apart {building}? Its materials are left where it stood." | No |
| `c_remove_zone` | "Remove {zone}? Its settings are lost." | No |
| `c_remove_order` | "Remove the order for {recipe}? Work in progress on it stops." | No |
| `c_tutorial` | "Is this your first fortress? The tutorial sets up a friendly site and walks you through the basics, a step at a time. Play it?" | No |
| `c_release_cage` | "Release {creature} from {cage}? It is set down beside the cage, as wild or hostile as it was." | No |
| `c_first_ignite` | "Set a fire on purpose? Fire spreads to anything that burns, your own floors and fields too, and rain is the only thing that puts it out." | No |
| `c_barrow` | "Open {graves}? It costs {cost} standing ({now}, then {then}), and so does each one after it.{limits} The keeper wakes: it stays within {night} tiles by night and {day} by day, and doors hold it. By daylight it lets pass whoever carries a good back: put every one back and it sleeps, and {amends} standing returns." | No |
| `c_lower_alert` | "{threat}. Lower the alert to {level}?" | No |
| `c_lower_alert_coming` | "{threat} Lower the alert to {level}?" | No |
| `c_move_all_grazers` | "Move all {n} grazers to {pasture}? It feeds {fed} of them, and the rest will go hungry there." | No |
| `c_melt_artifact` | "Melt {artifact}? It is worth {value} ☼, and nobody can make it again. The smelter gives back part of its metal as bars." | No |
| `c_dump_artifact` | "Dump {artifact}? It is worth {value} ☼. A dwarf will carry it to a dump zone." | No |
| `c_trade_artifact` | "Trade away {artifact}? What is traded will not come back." | No |
| `c_grave_good` | "Let the {good} out of its grave? Someone will carry it off to a stockpile. If the barrow at ({x},{y},z{z}) lacks it at sunset, it is robbed again.{cost}{keeper}" | No |
| `c_sortie_odds` | "In {n} of {of} tries nobody came home. Send them?" | No |
| `c_sortie_artifact` | "{dwarf} bears {artifact} ({value} ☼). If {dwarf} falls there, it stays there. Let it go along?" | No |
| `c_sortie_robs` | "{people} will not trade with us for two years, and will not forget. Their regard for us falls from {now} to {after}. Send them?" | No |
| `c_sortie_robs_deep` | "{people} will not trade with us for two years, and will not forget. Their regard for us falls from {now} to {after}, and while it is so low no caravan of theirs comes at all. Send them?" | No |
| `c_call_in` | "{who} would step on at the {edge} edge{hurt}. {foe} What they carry they lay down there, and from there they are under your orders. Call them in?" | No |
| `c_shuts_off` | "{tool}: this closes the only way. {what} Place it all the same?" | No |
| `c_sortie_hopeless` | "We won {n} of {of} tries, and {gone} of the {party} usually do not come home. Send them?" | No |

## Settings

| Setting | Values | Default |
|---|---|---|
| Auto-pause on danger | on / off | on |
| Auto-pause on alert | on / off | off |
| Hints | on / off | on |
| Colorblind palette | on / off | off |
| Zoom | Auto / 0.75 / 1 / 1.5 / 2 | Auto |
| Display | Glyphs / Graphics (also the `F6` key); a stored choice is kept, and a new player starts in the default | Graphics |
| Edge scrolling | on / off | off |
| Autosave each season | on / off | on |
| Snapshots kept | 2 / 4 / 8 | 4 |
| Combat log verbosity | all / hits only / off | hits only |
| Keybindings | table | defaults above |
| Master volume | 0 to 100 in steps of 10: every sound's loudness, over the three below (`02-systems/26-audio.md` § The mix) | 80 |
| Mute all | on / off: silences music, sounds and ambience at once (also the `Ctrl+Shift+M` key) | off |
| Music volume | 0 to 100 in steps of 10 | 50 |
| Music | on / off (also the `Ctrl+M` key) | on |
| Sound volume | 0 to 100 in steps of 10: the sound effects' loudness | 50 |
| Sounds | on / off: the sound effects (`02-systems/24-ui-and-input.md` § Sound effects) | on |
| Ambience volume | 0 to 100 in steps of 10: the bed of wind, rain, birds, cave drips and magma (`02-systems/26-audio.md` § Ambience) | 50 |
| Ambience | on / off | on |
| Intro at launch | first time / always / off | first time |
| Intro style | deep / hall | deep |
| Reduced motion | on / off: the map's designations do not blink, the graphical map is still, the intro shows its title still, an alert does not flash the log strip | the system's `prefers-reduced-motion` (off without it) |
| Wheel up goes | down a level / up a level: where a notch of the wheel up over the map takes the view; the wheel down goes the other way (T-673) | down a level |
| Graphics zoom | Auto / 1× / 2× / 3× / 4×: the scale of the graphical map; `Ctrl` + wheel and `Ctrl+↑` `Ctrl+↓` also set it; shown in graphics mode only | Auto |
| Minimap | on / off: the minimap and the level gauge over the map; shown in graphics mode only | on |

## Strings

Settings rebinding failures use the UI defaults `ui.settings.binding_modifiers` ("Use a key with optional Ctrl or Shift."), `ui.settings.binding_conflict` ("Conflicts with {context}: {action}"), `ui.settings.binding_fixed` ("{key} is a fixed key and cannot be rebound.") and `ui.settings.binding_browser` ("{key} belongs to the browser, which acts on it first."); its resets say `ui.settings.binding_reset` ("{action}: back to {key}.") and `ui.settings.bindings_reset` ("Every key is back to its default."). Context and action use the same headings and wording as Help.

A refused fixed-footprint placement names the building and explains that width and height cannot be changed; its named message and generic rejection text are string-registry defaults.

Pasture rejection defaults include `reject.not_tame` ("that animal is not tame") and `reject.not_grazer` ("that animal does not graze").

Player-facing text uses string keys. The UI reads `strings.json` together with the `UI_STRINGS` defaults in `ui/strings.ts`; a content row wins over a default of the same key. The few defaults that are drawn before the game has come stand in `ui/strings-first.ts` ([content-pipeline.md](../01-architecture/content-pipeline.md) § Strings). A story line of the log has other wordings beside its key's text, in `ui/voices-lines.ts` (24 § Announcements and the log, *More than one voice*). Screen wireframes list the keys per screen; announcement, thought, hint, milestone and confirmation texts above are their canonical values. Count placeholders in strings support plural forms `{count|singular|plural}` (such as `{n|table|tables}`), evaluating to `{count} singular` when `count` is 1 and `{count} plural` otherwise; prefixing the singular form with `!` (`{count|!singular|!plural}`) outputs only the chosen noun without the count number. The strings check audits both tables, used keys, and the bidirectional text mirrors for confirmations, hints, milestones and thoughts. It also reads every string and template literal of the UI's code (`ui/`: the screens, the panels, the widgets and the shared modules, all but the two files of the default table) and fails on one that reads as text for the player: a literal with a word in it that is not a key or id, a command type or a key name. A literal that only looks like text (a setting key, a stored setting value, a command or event type of one word, a size band a reader gives, a keymap binding name) is listed with its reason in the check's allow-list, and the check skips no file; the UI's words themselves, labels, key hints and the words that join a list (`ui.list.and` "{rest} and {last}", `ui.list.or`) alike, are keys. The keymap's action wordings are not keys: `keymap.json` carries each as its § Keymap row's own text, the keymap loader's table that names each wording with an action id is allowed whole, and Help and the keybinding editor draw the row's text; the section headings they draw are `ui.keymap.context.<context>` keys.
