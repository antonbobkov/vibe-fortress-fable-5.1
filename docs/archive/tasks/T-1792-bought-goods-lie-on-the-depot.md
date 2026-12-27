# T-1792 — What is bought lies on the depot until the caravan has gone

**Closed:** 2026-12-26.

**Source:** [play-test 57](../../../reports/audits/2026-12-26-playtest-57.md), finding 4 · **Kind:** usability · **Severity:** middle · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Summer 5, Year 1: I bought cloth, leather, turnips and raw meat. Everything stayed on the depot, among my own goods for sale, until the caravan left on Summer 10. The beds waited for "9 cloth at the depot", which was the cloth I had bought for them. The meat was rotten on the 11th. Summer 17, Year 2: "The sheep is starving in its crate at the depot. Give it a pasture: [n] [p]."

## Cause

An accepted offer sets `ItemFlag.AtDepot` on everything the hall takes (`transfer` in `src/systems/trade/index.ts`), so it may be offered again. Nothing takes the flag away before `CaravanDeparted` (20 § Moving goods to the depot). An item with it is not available to any order and is not hauled.

## What to do

1. What the hall takes in an offer is ordinary stock when the session closes: no `AtDepot`, and hauled as anything else.
2. A thing bought by mistake can be sent back with `[m]`, as any other.
3. The sheep's line, where there is no pasture yet: "It has no pasture: draw one with [z] [p] on grass, then [n] [p]." Today [n] [p] offers only "Off pasture", and says nothing of how to make one.

## Tests

- Cloth bought on the first day of a visit is in a bed on the second.
- Raw meat bought is at the kitchen or in the larder before it rots.
- An animal in a crate, no pasture on the map: the line names [z].

## Decision

- **Ordinary stock at once, not when the session closes.** `Esc` only hides the trade screen; the session stays open until `[x]` or until the caravan packs, which is what the player waited for. The game is paused while the screen is open, so nothing is carried off before he has done.
- **What this takes away:** a thing bought can no longer be offered again in the same breath. It must be carried to the depot with `[m]` first, a trip of a few tiles.
- **A beast that eats no grass** comes out of its crate the same day, since the crate lies among the hall's own goods (08 § Cages).
- **The starving line** with no pasture on the map: "The sheep is starving in its crate at the depot, and there is no pasture: draw one on grass, [z] [p]." It does not add "[n] [p]", as in the task: a grazer in a crate is let out onto a new pasture without being told (08 § Cages, *Let out*).
