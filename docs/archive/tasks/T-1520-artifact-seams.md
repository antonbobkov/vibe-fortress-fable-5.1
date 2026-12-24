# T-1520 — Artifacts: the first wave of traits and quirks at their seams

**Closed:** 2026-12-23.

**Source:** owner, 2026-12-23: implement [artifacts and inspiration, detailed](../../../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html), "as before, don't treat as strict spec" · **Size:** L · **Needs:** T-1519 · **Status:** open

Part of [T-1517](../../work/T-1517-artifacts-and-inspiration.md); the design page is the starting point, its decisions are there.

## What to do

Part B, the first wave: the eighteen trait kinds and six quirk kinds, each read through `items.effect` where a stone's effect is read today. A fight, a dig or a cast without an artifact does the same arithmetic in the same order and draws the same numbers. One small test for each kind.

## Decision

Every kind is read by kind at its seam; the table is in [25-runecraft.md](../../02-systems/25-runecraft.md) § Enchantments in combat. Eighteen trait kinds; of the quirk kinds `size_delta` (Heavy), `first_touch_wound`, `bearer_thought` and `thought_percent`. `sole_artifact` and `min_skill` are rules of the order that gives an artifact ([T-1522](../../work/T-1522-artifact-bearing.md)), `no_trade` one of the trade session ([T-1524](../../work/T-1524-artifact-traders.md)).

Departures from the design:

- The stones' `vs_deep_percent` stays its own kind beside `vs_kind_percent`; the largest that applies counts.
- A missile carries its launcher's id, not a copied percent, so a stray that strikes another kind is judged by whom it struck.
- `size_delta` and `range` are in the weapon row the fight reads (`getWeaponDef`), so aim, held shots, hunts and cooldowns follow without a second place.
- `block_missile` is for missiles with an item; a spell's bolt and a wyrm's breath meet the usual chance.
- Several staunch pieces over one part: the strongest counts. Bleeding is a whole number, rounded down, so a light cut (1) under a staunch piece does not bleed.
- A blade bites on the hour, looked up from 13's list by 17, so every way of taking it up is covered and no other seam looks. It passes over a hand it could take.
- A kill counts for the weapon in the killer's hand when the victim dies, one that bled out too.
- A wild cast has its own `Mishap` kind and line; no `SpellCast` comes. The wisp keeps the rule of a loose one, so at `MAX_CREATURES` or with no free tile the cast is only lost.
- A Frugal staff with a one-rune spell (emberbolt, frostbind) saves nothing: never under one, as the design says. The generator does not know the stone.

**The three-point traits on paper** (section 11 wants 25 to 40% sooner). A model of the blow, the parts and the bleeding, 6,000 fights each: an iron great axe at Strength 50, 57% hits, nobody hitting back; ticks to kill against the same axe plain, which takes 143 (a bare gloam warrior), 191 (in mail), 541 (a trollkin) and 531 (a troll).

| trait | bare warrior | warrior in mail | trollkin | troll |
|---|---|---|---|---|
| Light in the hand | 25% | 21% | 24% | 23% |
| Bloodletter | 17% | 24% | 22% | 24% |
| Old edge | 9% | 9% | 15% | 15% |
| a killer's +50%, beside them | 9% | 29% | 31% | 31% |

Old edge is clearly under the bound: +30% on a blow of 30 often needs as many blows as before. Light in the hand and Bloodletter lie at or just under its lower end. No number is changed here: [T-1529](../../work/T-1529-artifact-measure.md)'s arena decides. Stalwart, Arrow-turner and Rock-eager kill nothing sooner; Rock-eager halves a dig's time.

## Progress

- 2026-12-23: all seams. Tests: `t1520-artifact-seams`. Sweep: skipped (light-testing week).
