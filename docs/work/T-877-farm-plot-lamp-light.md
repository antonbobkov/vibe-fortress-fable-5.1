# T-877 — 14's mixed-light refusal reads lamp light as daylight, so a cave plot partly under a lamp is refused

**Source:** [T-875](../archive/tasks/T-875-cave-strip-zone-rejected.md), reading 14's `CreateZone` validation · **Size:** S · **Needs:** — · **Status:** open

## Why

14 § Zones: "A farm plot's tiles must also be all lit or all dark (07)." 07 § Farm plots decides a plot's kind by crop light: `buildings.cropLitAt`, which under a lamp's 3×3 reads the light bit recorded before the lamp (14 § Special buildings: "lamps do not make dark crops sunlit"). But a built lamp sets the tile's `lit` flag (`Buildings.noteSpecial`, src/systems/buildings/build.ts), and `Zones.mixedLight` (src/systems/buildings/zones.ts) counts the raw `lit` flag.

So a dark plot larger than a lamp's 3×3, with a lamp over part of it (a cave plot that 07 calls `cave`, the player's glowcap corner), is refused whole as `bad_zone_tiles`; a plot drawn over a lamp alone is taken. The reverse also slips through: a sunlit plot that runs onto dark tiles under a lamp is taken by 14 and is `mixed` to 07, so no crop can be set on it. The three-year script builds no lamps, so its timelines do not reach this.

## What to do

- `mixedLight` reads `host.cropLitAt` (the same light 07's `plotKindOf` reads), falling back to the flag when the host has none; the same for `ResizeZone`.
- A unit test: a 5×3 dark plot with a lamp at one end is taken and is a `cave` plot; a lit plot running onto lamp-lit dark tiles is refused.
- 14 § Zones names crop light in the farm plot rule. Defence and instrument as for a 14 change; the sweep should not move.
