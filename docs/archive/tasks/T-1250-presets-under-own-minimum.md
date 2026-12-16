# T-1250 — The Warband and Farmstead presets bring less than the embark hint's minimum

**Closed:** 2026-12-16, in b9ad416e8.

**Source:** play-test 15 (`reports/audits/2026-12-15-playtest-15.md`, finding 3) · **Size:** S · **Needs:** — · **Status:** open (decide)

## Why

The embark screen's hint says "Two picks and one axe are the minimum for a working start." (`ui.embark.hint`, embark-catalog § Rules of thumb). Two of the four presets break it:

- **Warband:** 1 iron pick (`warband-supplies.webp`).
- **Farmstead:** 1 iron pick.

Since T-1230 the embark also says what the party brings. With the Warband, Signe Hollowdelve's Armorsmithing 5 brings the forge: "The party brings: Forge · Signe Hollowdelve" (`reports/audits/2026-12-15-playtest-15/warband-brings-forge.webp`). But the Warband carries no anvil, and the forge is built from an anvil and 3 blocks (`buildings.json`). So the one workshop the preset brings cannot be built, and no study at the forge can start. That includes the step-6 forge kit studies. Only the Miner's Guild brings an anvil. In my game no caravan came by autumn, so the forge stayed out of reach all year.

A player who takes a preset trusts it to be a sound start. The Warband is the combat start; its armoursmith brings a forge she cannot use, and its one miner digs with the only pick.

## What to do

Decide, per preset:

- **Warband:** add a second iron pick (108) and either an iron anvil (270) or swap Signe's Armorsmithing 5 for a skill whose workshop the party can build. The preset totals 1,453 of `EMBARK_BUDGET_BASE` 1,500. With only 47 left, the anvil needs a trade: for example, one iron helm and one of the two war dogs. Or move the armoursmith to 4, so the party does not claim the forge.
- **Farmstead:** add a second pick (108) against some food or a seed packet. Or say in the catalog why one pick is enough for it.
- Or soften the hint ("…for a hall that digs") if one pick is meant to be a trade-off.
- Optional: when the party brings a workshop it cannot build from its supplies, the "The party brings" row says so ("Forge · Signe Hollowdelve — needs an anvil").

## Decision

Both presets meet their own minimum, two picks and one axe, and the Warband brings an anvil, so the forge its armorsmith brings can stand (the orchestrator, 2026-12-16). Totals stay within `EMBARK_BUDGET_BASE`:

- **Warband 1,453 → 1,485.** Added an iron anvil (270) and a copper pick (72). Paid for with the two iron helms (two leather caps in their place, −172: helms are what the forge makes), the 25 iron bolts (25 copper bolts, −30), one of the two war dogs (a dog, −36) and the 10 easy meals (20 more turnips and 20 cabbages, −72), so its food is 80 units in place of 50, none of it ready-cooked. The two iron axes, shields and jerkins, the crossbow, the linen and the brightleaf stay.
- **Farmstead 1,460 → 1,482.** Added a copper pick (72), paid for with the 5 cheese (30) and the third linen bag (20).
- The hint stays as it is, and the catalog's rule says every preset brings the minimum. The optional "needs an anvil" note is not added: no preset now brings a workshop it cannot build.

## Spec

- `docs/03-content/embark-catalog.md` § Presets (Warband, Farmstead) and § Rules of thumb; the totals must still match `embarkPresets.json`.
- `docs/02-systems/02-embark-and-loadout.md` § Player-facing behavior (the Dwarves list's "The party brings" and the preset menu), if the "needs an anvil" note is added.

## Tests

- The preset export test still balances each preset's total.
- If the note is added: an embark UI test with the Warband shows it on the Forge row, and not once an anvil is in the supplies.
