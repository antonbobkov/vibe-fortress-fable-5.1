# T-1734 — The restless dead arm the hall in steel

**Source:** [play-test 50](../../reports/audits/2026-12-26-playtest-50.md), finding 8 · **Kind:** fun fault: keep, fix or decide · **Severity:** to decide · **Size:** S · **Needs:** the owner's word · **Status:** open

## What was seen

On an old battlefield some of the restless dead rise with a rusted iron sword in hand. At dawn they fall to dust and the sword stays. By Spring of Year 3 I had 54 "poor" iron short swords from the plain, without a fight.

The Mountainhome pays about 60 ☼ for each. I sold 44 dead men's swords for 2,760 ☼ and had steel mail and steel shields for them. A bar of steel by honest work comes much later.

## Cause

`giveRustedWeapon` in `src/systems/threats/risings.ts` spawns a new iron short sword for each that is chosen, each night.

## Keep, fix or decide

**My pick: keep it, make it smaller, and let the game tell it.** It is the best reason to settle on a battlefield, and it is funny. But it has no end.

- A sword of theirs is "rusted": worth 5 to 10 ☼, or good only for the smelter.
- Or each grave has one sword: who is buried or has given his sword rises with bare hands from then on.
- A line for it, once: "The dead have left us nine swords this autumn. Nobody has asked for them back." The Mountainhome's trader may have a word as well.

If it is kept, add it to `docs/fun-features.md`.

## Done when

The owner has chosen.
