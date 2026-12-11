# T-962 — Graphics: the raid banner, the red edges and raiders' tags

**Closed:** 2026-12-08, in a32bb110.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-957, T-942 · **Status:** open

Phase 4. Owns the named screens' and panels' graphics-mode layouts; parallel with every other phase 4 task (each owns different files).

## Why

The moment a raid arrives should look like one, and say what to do ([24 § Graphical interface](../../02-systems/24-ui-and-input.md#graphical-interface)).

## What to do

- The banner across the map view's top for a raid's arrival with its party, count and the three actions as buttons with their keys; the `danger` tint on the map view's edges while the hearth alert stands or a raid is on the map; raiders' red rings and name tags on the map (in the creatures layer's hook); the Threats panel with hostiles' portraits, the morale gauge and renown as a bar.
- The glyph layout of every file touched is unchanged: its tests pass as they are and every render golden is byte-identical.
- Every fact, number and action of the glyph layout stays, with its key and its click; a picture that stands for a fact carries the fact in its tooltip.

## Files

Owns: `src/ui/raid-lines.ts`, `src/ui/panels/threats.ts`, `src/ui/graphical/banner.ts` (new), the tag hook in `src/render/iso/layers/creatures.ts` (one function, after T-942 merges).

## Spec

Written: 24 › Graphical interface. Edit only where the screen must differ, and say how in 24 or its `ui-screens/` document.

## Tests

Unit: the banner appears on `RaidArrived` and closes on `Esc` or a click; its buttons do what their keys do. Golden `gui-siege`.

## Gates

lint, typecheck, docs:check, strings:check; the unit tests and goldens named; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard); CI on the branch (`e2e: N passed`). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions

- **The cell route (D-256).** The banner, the red edges and the tags are cells written over the map's hole cells in graphics mode, as the feed's cards are (`ui/graphical/banner.ts`); the map's draw list has no text, so a name cannot be drawn there. In glyph mode nothing is written and no key or click is taken: every file under `test/golden/render/` is byte-identical.
- **The banner** opens on a raid's danger line (`RaidArrived` of a raid, a siege or bandits, or `AmbushSprung`: `raidArrival`), in place of any banner before it. It is a `danger` card across the map view's top, inside its edge: the arrival line's words as the log has them (cut with `»`, the whole line its tooltip), then the party, its count on the map and what it is doing, what it is made of and its morale ("Gloam raid: 7, coming · 4 warriors, 2 archers, a captain · morale steady", read every frame), then its buttons on as many rows as they take. It closes on `Esc`, on a press anywhere on it (a button also acts), when its party is gone, and on a new or loaded fortress; it is presentation state and is not saved. `Esc` with the banner showing closes it and backs out one step as the `Esc` that dismisses a danger line does, opening no game menu.
- **Its buttons do what their keys do.** `[m] [3] Sound the alarm` opens the Military panel and raises the alert to Hearth (`MilitaryPanel.setAlert`, what `3` does there); it is dim while the alert is already Hearth, its tooltip saying so. `[Space] Pause` pauses; while the fortress is paused it is hot and does nothing, since after a danger line the pause key only dismisses (24 § Announcements and the log) and a button named Pause must never resume. `[Esc] close` closes. `Go there` centres the view on the party where it is now (its leader, else its first member the map shows: `partyLeadTile`, which the Threats panel's Active line now uses too), else on the line's focus, and marks it, as a click on its card does.
- **Go there has no key of its own.** The keymap has no "go to the danger line" row, and a keymap row is content (`src/content/keymap.json`), outside a presentation-only task. Its tooltip names the keyboard way to the same place, the Log's go-to (`[a]`, the line, `[Enter]`). Follow-up T-1016.
- **The feed does not repeat the banner.** The fortress hands the feed the log less the line the last banner told (`RaidBanner.feedLines`), so the arrival is a banner and not also a card; the feed starts under the banner, with a map row between.
- **The red edges** are the map view's outer ring of cells, `░` in `danger` on `ghost_bad`, while the hearth alert stands or a raid is on the map (`raidOnMap`: a member of an active raid, siege, bandits' or ambush party on the map, out of a cage and shown). A cell is opaque, so this is a red frame over the map's outermost cells, not a see-through tint; a translucent vignette needs a painter that can wash the map's pixels (follow-up T-1015).
- **Tags.** Each raider on the view's level that the view shows has a one-row `danger` card over it, the hostiles' icon in its first cell and its name (`creatureNameOf`: its own name, else its species') after it, centred over its feet and its lower edge `RAIDER_TAG_LIFT_LEVELS` (2.5, *unmeasured*, set by eye on the played fixture) levels above them, kept inside the edge. The fortress finds a raider's pixel by `MapView.screenOf` and the level's height by the tile one level up; the cell size comes from a new optional `FortressHost.cellPx()`, which `app/game.ts` answers with the atlas's cell (one line outside the task's files: no other way from the fortress to the canvas's cell size). The tags are drawn before the banner and the feed, which cover them.
- **The rings** are the creatures layer's hook (`drawRaiderRing`, one function called from `drawOne`): a raider wears a `danger` ring round its hostile ring and a fainter one round that, whose opacity steps 0.6, 0.45, 0.3, 0.45 on the frame clock (held at 0.6 with Reduced motion). The layer reads the party's purpose from 18's reader; `render/` does not read `ui/`, so the layer keeps its own copy of `RAIDER_PURPOSES`, and a unit test pins the two lists equal.
- **The Threats panel in graphics mode** adds, and drops nothing: renown as a bar on a row of its own under the renown line, filled toward `nextPerilRenown()` (none where renown cannot raise the peril), the renown line and the line under it as its tooltip; under each party's makeup, its members the Active line counts as 2 × 2-cell portraits a blank apart, as many as the row holds, each one's name in its tooltip; after the morale line's words, the rest of its row a gauge of the party's morale out of 100 (`moraleOf`), "Morale 90 of 100: steady" in its tooltip. The rows the graphics layout adds push the rest of the panel down, as the Population panel's portraits do.
- **Files outside the task's list:** `src/ui/screens/fortress.ts` (the `banner` field; one line in `onEvents` opening it on a raid's danger line; `banner.reset()` in `resetSession`; the banner's draw before the feed, which takes `banner.feedLines`; `bannerScene()`; the `Esc` line in `keyPress`; the click line at the top of `pointerDown`; `cellPx?()` on `FortressHost`), `src/app/game.ts` (`cellPx: () => this.atlas.cellPx` in the host), and `src/ui/strings.ts` (eleven keys: `ui.banner.*`, `ui.threats.morale_tip`).
- **Goldens.** `iso/gui-alert` is new (named as the orchestrator asked; the work file said `gui-siege`): the played fixture with its bandits, a Gloam raid of six arriving from the east, the view on it, the Threats panel open; the map's own pixels zeroed but for the interface's cells over it. `iso/creatures-raid` and `iso-surface` move: the played fixture's bandit is ringed (394 px of view 0 change, all in the rings' rows). Every other picture golden and every file under `test/golden/render/` is unchanged.

## Spec text (made at merge by the orchestrator; the MapView cellPx note is in the code)

24 § Graphical interface › The alert moment, in place of its paragraph:

> While the hearth alert stands or a raid is on the map (a member of a raid, a siege, bandits or a sprung ambush on the map, out of a cage and shown), the map view's outer ring of cells is red, `░` in `danger` on `ghost_bad`. Each raider wears a red ring round its hostile ring, and a fainter one round that which swells and fades on the frame clock (still with Reduced motion); each raider on the view's level has its name on a one-row `danger` tag over it, the hostiles' icon first, its lower edge `RAIDER_TAG_LIFT_LEVELS` levels over the raider's feet.
>
> A raid's arrival line (`RaidArrived` of a raid, a siege or bandits, or `AmbushSprung`) also shows as a banner across the top of the map view, inside its edge, in place of any banner before it: a `danger` card with the line's words, then the party, how many of it are on the map, what it is doing, what it is made of and its morale ("Gloam raid: 7, coming · 4 warriors, 2 archers, a captain · morale steady"), then its buttons: `[m] [3] Sound the alarm` (the Military panel opens and the alert goes to Hearth; dim while it is Hearth), `Go there` (the view goes to the party's leader, else its first member the map shows, else the line's focus, marked), `[Space] Pause` (pauses; hot, and doing nothing, while paused) and `[Esc] close`. `Go there` has no key of its own: its tooltip names the Log's go-to, which reaches the same place. `Esc` or a press anywhere on the banner closes it (a button also does what it says); `Esc` backs out one step as it does after a danger line, and opens no game menu. It closes too when its party is gone, and with a new or loaded fortress; it is not saved. The feed does not show the banner's line as a card, and starts under the banner.

24 § Graphical interface › Graphical layouts, a paragraph after the creature view's:

> The Threats panel adds renown as a bar on a row under the renown line, filled toward the renown that next raises the schedule's peril (none where renown cannot), the renown line and the line under it as its tooltip; under each active party's makeup, the portraits of its members the Active line counts, two cells square a blank apart, as many as the row holds, each one's name in its tooltip; and after the morale line's words, a gauge of the party's morale out of 100 to the row's end, "Morale 90 of 100: steady" in its tooltip.

24 § Tuning constants: `RAIDER_TAG_LIFT_LEVELS` = 2.5 (*unmeasured*), how far over a raider's feet its tag's lower edge stands, in levels of the view's height (`ui/graphical/banner.ts` until it moves to `ui/constants.ts`).

23 § Graphical mode › Creatures, after the state rings' sentence:

> A raider (24 § Graphical interface › The alert moment) wears, round its hostile ring, a ring in `danger` and a fainter one round that, whose opacity steps 0.6, 0.45, 0.3, 0.45 on the frame clock, held at 0.6 with Reduced motion.

`01-architecture/graphical-mode.md` § Module map, under `ui/graphical/`: `banner.ts  the alert moment: the raid's banner, the red edges, the raiders' tags`. § `MapView`'s paragraph: the fortress screen's host also answers `cellPx()`, the canvas px of a cell, which places the raiders' tags.
