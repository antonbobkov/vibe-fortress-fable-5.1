# T-1798 — A slab cannot be carved for who fell abroad

**Closed:** 2026-12-27.

**Source:** [play-test 58](../../../reports/audits/2026-12-27-playtest-58.md), finding 1 · **Kind:** fault · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Sigurd and Halla fell on a raid in Autumn 3, Year 4, and were left there. The log: "Sigurd Stormheart has not left, body lost. A memorial slab [b > Furniture] or the wish in Look gives rest." Look: "Wish: a name on a slab". Two slabs were carved and set up. Both say "No name is cut in it, so it gives nobody rest. None of the dead waits for one." The two walked until a second raid brought their bodies home, 71 days later.

## Cause

`src/systems/buildings/burial.ts` writes a dead dwarf into `dead` at `CorpseCreated` only. Who dies on a raid and is not carried home has no corpse in the world. 27 (*Lost*) says that the hall "can carve him a slab". T-1672 mended the body out of reach at home.

## How to reproduce

`b07-wi17-after-the-feast` in the main checkout's `out/t-playtest-58-saves/`: Look at either memorial slab.

## What to do

1. Who dies abroad without a body brought home, or is `Lost` there, is known to the burials as a dead dwarf whose body is gone.
2. If the body comes home later, a coffin gives rest as well. Whoever has his slab already needs no second.
3. A save with such dead in it learns them on load.

## Done when

In the save above the slab offers both names, each ghost goes when his slab stands, and a test covers a body that comes home before the slab and after it.

## Decision

- Every dwarf of the hall whose death leaves no body here is written down, not only those of a raid: one given up in a cage after a year and one eaten whole had the same fault.
- Old saves learn the names from the grudge book of 27, which has all who were left behind. Whoever is alive is never taken from it.
- Who has his slab when his bones come home asks for nothing more: that was built already (`layBones`).
