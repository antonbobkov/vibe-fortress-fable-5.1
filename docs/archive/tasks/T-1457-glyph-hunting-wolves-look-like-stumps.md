# T-1457 — In glyph mode a wolf pack hunting the fort is grey `W`s in the forest, and nothing finds it

**Closed:** 2026-12-24.

**Source:** play-test 30 (`reports/audits/2026-12-22-playtest-30.md`, finding 3) · **Severity:** minor (decide) — wolves killed 7 of Silentreach's 12 dead, and in glyph mode I could not see them coming · **Size:** S–M · **Needs:** a decision · **Status:** done on the branch

Mock-ups: [the glyph wolves and tombs page](../../../reports/designs/2026-12-22-glyph-wolves-and-tombs.html) (2026-12-22; my pick C: a beast hunting or attacking a fortress creature keeps its colour on a red ground, with `End` going to the nearest such beast, a place on the arrival line, and "hunting" in the Animals panel; patches in its folder)

## Why

Silentreach (`deep-102-1` (9,33), taiga, "Wildlife dangerous: wolf, bear"), glyph mode, 1920 × 1080. Three wolf packs came in Year 1 ("6 wolves have come to the valley", Summer 13; "3 wolves …", Autumn 14 and Winter 8). They killed Melkorka, Ylva, Bodil (the Thane), Egil (the Broker), Ranulf, Embla and Berit.

What a glyph player had to find them with:

- **The map.** A wolf is its species glyph `W` in its species colour, a mid grey. In the taiga it stands among stumps (`↑`), boulders and dead trees of the same grey, on a dense green-and-black field (picture `wolves-in-the-forest`, and its zoom). The restless dead and the Gloam, the `hostile` class, are drawn red and are easy to see; a wolf in the middle of killing a dwarf is `wild` (23 § Map compositing, step 6: hostile is `hostile*` or `deep`), so it keeps the grey.
- **`End`** ("go to the newest danger") said "No danger line has a place to go to." on Summer 13 with six wolves on the map: "6 wolves have come to the valley" is an alert, not a `danger` line with a place.
- **The Animals panel** listed "wolf x6 … 46 E ↓1 sleep", then "idle" while they were closing in. Its rows have no "hunting" or "attacking".

The hint ("[n] then [2] says where it is; a click on its row shows it") works, and a kill order on a wolf works once it is found. The trouble is seeing the pack before it strikes, at 4×.

## What to do

Decide:

- **A. A beast that hunts dwarves draws as `hostile`.** A wild creature whose diet or temper makes it a threat (the ones that raise the "A beast that hunts dwarves is near" hint) takes the `hostile` colour in glyph mode while it is on the map, as raiders do. Pro: the pack reads at a glance; one rule in step 6. Con: a sleeping wolf far off is red too.
- **B. Only while it hunts.** Draw it `hostile` from the moment it targets a fortress creature (its hunt or attack state) until it flees or loses the target. Pro: red means "coming for you". Con: no warning before it turns.
- **C. Give its arrival line a place.** "6 wolves have come to the valley" carries the pack's tile as its focus, so `End` and a click on the line go to it, and the Animals row says "hunting" when it is. Pro: no colour change. Con: a glyph player still can't see the pack on the map.

My pick: **B plus C**.

## Spec

- `docs/02-systems/23-rendering.md` (§ Map compositing, step 6: creature classes and colours).
- `docs/02-systems/24-ui-and-input.md` (§ Announcements and the log: the beast arrival line's focus; the `End` key).
- `docs/04-implementation/ui-screens/panels.md` (§ Animals: the Doing column).

## Tests

- A render test: a wolf that has targeted a dwarf draws in `hostile`; a grazing deer does not (B).
- A UI test: after "N wolves have come to the valley", `End` centres the view on the pack (C).

## Decision

**Owner, 2026-12-24:** A: a wild beast of a species 08 calls dangerous draws in `hostile` while it is on the map, asleep or not. The patch is `reports/designs/2026-12-22-glyph-wolves-and-tombs/t1457-A.diff`. The three things beside the colour come with it, as the page recommends them for every option: `End` goes to the nearest beast hunting or attacking a fortress creature, the arrival line has a place, and the Animals panel says "hunting" or "attacking".

## What was done

- **Colour.** In glyph mode a wild beast of a species 08 calls dangerous draws in `hostile`, awake or asleep, whatever it is doing. The scene says so in one flag (`threat`), so the map asks 08 once a creature. A tame one keeps its colour, and so do the dead whose row says `own colour`. Graphics mode is as it was.
- **`End`.** With no raid banner, it goes to the wild beast hunting or attacking a dwarf or a tame animal that is nearest its quarry, where it is now; then to the newest danger line, as before.
- **The arrival line.** It already took the first animal's place; a pack's line of several keeps it. A test holds it now.
- **Animals panel.** The Doing column says `hunting` or `attacking` for a beast after the fortress. A species' row is of the one of them most to be feared, so a pack with one wolf at a dwarf's throat does not read `idle`, and a click on the row goes to that wolf. The Species column gave up two cells for the word.

`End` does not go to a pack that has only arrived: with nothing hunting it still says no danger line has a place. A click on the arrival line goes there.

## Done when

- [x] A wolf on the map is red in glyph mode, asleep or not; a deer is not.
- [x] `End` goes to the nearest beast after the fortress.
- [x] The arrival line has a place.
- [x] The Animals panel says `hunting` or `attacking`.
