# T-1459 — A stair that touches a cavern only at a corner announces "What lives there can walk in", but nothing can

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** play-test 30 (`reports/audits/2026-12-22-playtest-30.md`, finding 6) · **Severity:** minor (a false alarm with advice that cannot be followed, and a gather hint for plants out of reach) · **Size:** S · **Needs:** a decision · **Status:** open

## Why

Stonetor (`deep-102-1` (24,31), alpine, Fungal Depths), glyph mode. I dug a stair down a rock pillar at (54,47) from z33 to z17, the floor of Cavern 1. On Spring 9 the stair reached z18, and:

- "! Cavern 1 is open at (53,46,z18). What lives there can walk in." (an alert);
- the hint "A cavern lies open to the fortress, and what lives there can walk in. Wall the opening off [b > Constructions] or hang a door in it set to Lock on alert." (pausing);
- the hint "A glowcap patch: gather it [d g] for glowcap and, sometimes, its seed."

But (53,46,z18) touches the stair tile only at its corner. The stair's four sides at z18 and at z17 were all rock. 22 § Edges allows a diagonal step only when neither side tile is a wall, so no one could cross. Designating Gather over the cavern floor gave "Gather plants: 0 designated, 567 skipped (… 85 out of reach …)". Digging the one rock tile north of the stair at z17 opened the cavern for real; then the same drag gave 31.

The cause: `CavernBreached` comes from discovery, which marks a dug tile's 26 neighbours (03 § Discovery), corners and the levels above and below included. "Open" in the line means "seen".

## What to do

Decide:

- **A. Breach on connection, not on sight.** Emit `CavernBreached` when the cavern's walkable floor first shares a connectivity label with the fortress (22's labels), and name that tile. Discovery still marks the tiles as seen. Pro: the line, the hint and the cavern's spawns all start when something really can walk in. Con: the spawn table's start moves later (11/18 read `CavernBreached`); a paired sweep is needed.
- **B. Two lines.** Keep the event as it is but say "Cavern 1 lies beside the dig at (53,46,z18): dig into it to enter." when the cavern is seen but not connected, and the present line when it connects. Pro: the player learns of the cavern early. Con: two events to keep in step.
- **C. Only the wording.** Say "Cavern 1 is seen at …" in the alert and make the hint wait for a connection. Smallest change.

My pick: **B**. A player digging to a cavern wants to know it is there, and the walling advice matters only when it is open.

## Spec

- `docs/02-systems/03-terrain-and-mining.md` (§ Discovery; § Events emitted: `CavernBreached`).
- `docs/03-content/ui-keymap-and-screens.md` (the hints table: `hint_breach` and the glowcap hint, their triggers).
- `docs/02-systems/18-threats-monsters-and-raids.md` (`cavern_spawn` starts at a breach), if A.

## Tests

- A system test: a stair dug down a pillar whose four sides are rock, beside a cavern only at a corner, gives no "can walk in" line (B, C) or no `CavernBreached` (A); digging one side tile gives it.

## Decision

(2026-12-22, build agent, owner away.) **B**, the file's pick. `CavernBreached` keeps its moment and its effects (discovery, 18's monsters and spawns, 08's animals), and gains `open`: whether a walker steps (22's `edges`, either way) between the dug tile and one of its cavern neighbours. When not, the line is a note, "Cavern 1 lies beside the dig at (53,46,z18): dig into it to enter.", the threats row reads "1: seen at (…), not open", and 03 watches the cavern (`cavernWatch`, saved): at the start of each tick it compares the walker labels of the dug tile and the floor under the breach tile, and the first time they match it emits `CavernOpened { cavern, tile }`, the alert "Cavern 1 is open at …" with the floor tile. `hint_breach` waits for an open breach or `CavernOpened`. No other system reads `open` or `CavernOpened`: only the fortress's lines change. Left as it is: the glowcap patch hint, which still comes when a patch is seen (gathering it says "out of reach" until the cavern opens), and 18's heralding, which already waits for a monster that can reach the halls.
