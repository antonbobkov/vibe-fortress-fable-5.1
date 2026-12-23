# T-1461 — Dig designations planned blind over what turns out to be a cave stay as "Dig x17: no path" for good

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** play-test 30 (`reports/audits/2026-12-22-playtest-30.md`, finding 8) · **Severity:** minor (a standing blocked line in Jobs, with help that points the wrong way) · **Size:** S · **Status:** open

## Why

Silentreach (`deep-102-1` (9,33)), glyph mode. On Spring 1, before anything was dug, I designated a hall at z22 (52..62, 47..52) and a corridor south of it (56..58, 53..58), all undiscovered rock ("Designations can be placed on undiscovered tiles (the player can plan blind)", 03 § Discovery). Digging the hall opened a small cave below and beside it ("Cavern 1 is open at (54,52,z21)", Spring 4). Nine of the corridor's tiles were the cave's open air at z22, and the rest lay past it.

From then on, all year:

- The map read `kind` open (0) with a `dig` designation on 9 tiles of air at z22: (56..57, 53), (56..58, 54..55), (56..57, 56).
- The Jobs panel, Spring 12 and still on Autumn 2 (save `peril-au2-y1-before-gloam.deepholm`): "24 blocked · Dig x17 no path · 17 jobs over (56,53)-(58,58), z22. … No path: blocked by water, a locked door or undug rock. A Floor over water is a bridge: [b] Constructions."

Air can't be dug, so these jobs can never be done, and the help talks of water and bridges. 03 § Tile transitions says "When a designation is applied to a tile that no longer matches its precondition … the designation is cleared silently". But it is only checked when a dwarf comes to work it, and no dwarf can reach these.

## What to do

- When a tile is discovered (03's `EntitiesMoved` discovery) or changes kind, clear any designation whose precondition it fails, with its job: `dig` on open space, `channel` on open space, `chop` with no tree. The same "cleared silently" rule, applied at discovery as well as at work.
- Optionally, a line the first time it happens: "17 planned digs fell in a cave and were cleared."

## Spec

- `docs/02-systems/03-terrain-and-mining.md` (§ Tile transitions: when a precondition fails; § Discovery).

## Tests

- A system test: designate dig over undiscovered tiles that the generator made open (a cavern pocket); dig into the pocket; after discovery, those tiles hold no designation and no job.

## Decision

(2026-12-22, build agent, owner away.) As the file says: 03 checks a designation against its precondition when its tile is discovered (any way: a dig's 26 neighbours, a breach's flood, a dwarf walking by), as it already did when a tile changes kind, and clears it silently if it fails; 03's producer cancels the job at its next scan. The optional line ("17 planned digs fell in a cave and were cleared") is left out: the cleared marks are visible on the map, and the change stays out of the pathfinder.
