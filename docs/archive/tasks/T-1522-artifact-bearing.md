# T-1522 — Artifacts: giving one to a bearer, the kit look, death and burial

**Closed:** 2026-12-23, in e9ad20597, 81fc050a4.

**Source:** owner, 2026-12-23: implement [artifacts and inspiration, detailed](../../../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html), "as before, don't treat as strict spec" · **Size:** M · **Needs:** T-1519 · **Status:** open

Part of [T-1517](../../work/T-1517-artifacts-and-inspiration.md); the design page is the starting point, its decisions are there.

## What to do

Part G rules 1 to 7 and 9: `SetBearer`, borne is kept, the kit bonus, by order only, a bearer's death and burial, the confirmation dialogs, loss recorded. A borne artifact stays with a dwarf who leaves its squad, though the rest of the kit is handed in (T-1515).

## Decision

Built as part G writes it. The spec is 16 § Bearing an artifact, 24 § Choosing its bearer, 13 § Artifacts. Where it departs from the page:

- `BearerSet` is emitted by 13, which moves the thing, and carries `fell`, `name`, `bearer` and `tile` when a bearer no longer holds it by no order: the line has its words when the dwarf is gone.
- More refusals than the page has: arms that cannot hold it (`no_hands`), a wand or a staff for a dwarf with no runecraft (`no_caster`), a jealous thing beside another (`jealous`), a proud one (`too_proud`).
- The bonus of 0.5 a trait point holds for shields and channels as for weapons and armor.
- Artifact clothes fall at a death like the kit, so no artifact is ever buried and burial needs no rule of its own.
- `Item.art.lastBearerId` remembers the last bearer, whose grief the loss is (15 `artifact_lost`).
- A borne crutch sits in the shield hand. A member with a borne shield or crutch is armed with a one-handed weapon of melee.
- The game has no madness and no dwarf that leaves the fortress. The general rule covers them: an artifact that leaves its bearer's hands by any path but the order is free where it lies, with the alert.
- What a dwarf bears cannot be marked for melting, dumping or forbidding (`borne`): it is taken back first. The page is silent on it.
- The trade screen has no "all goods" key, only "all of this row", which names the thing. The confirmation (`c_trade_artifact`) asks at the offer and at the gift.

## Progress

- 2026-12-23: the order, the kit look, tools, death and hand-in (first commit); the picker in Look, the confirmations, Stocks and the depot passing over artifacts, the thought, the alert, the hint (second).
