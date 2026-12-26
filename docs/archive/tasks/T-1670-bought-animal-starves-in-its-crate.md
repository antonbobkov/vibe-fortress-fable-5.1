# T-1670 — A bought cow starves in its crate at the depot

**Closed:** 2026-12-25.

**Source:** [play-test 45](../../../reports/audits/2026-12-25-playtest-45.md), finding 1 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

I bought a cow and a goat and gave both to Pasture #1 in Animals, which took them. Six days later: "The cow is starving: Pasture #1 feeds 1 of 2 grazers. Pasture #2 has 83 grass." I looked at the grass. The cow had never left the depot: it still sat in the merchants' crate. The milking job said "unconscious, shut away, caged or out of reach".

Only Look on the crate itself says what to do: "Place it to tame, keep or free what is in it: [b] [f] Cage." That means building two cages in the meadow, opening each panel, pressing [r] and answering a question. Then the cow was fed and milked within a day.

## Why

A caravan's animal is spawned caged (`src/systems/trade/caravan.ts`) and stays so when it is sold. The hourly hunger in `src/systems/animals/index.ts` spares the merchants' animals but not a caged one of ours, so it goes on to starve. The pasture, the alert and the milking do not ask whether the animal is in a cage.

## How to reproduce

`su18b` in `out/t-playtest-45-saves/`: the two crates lie on (50,45,z27). `su14b` is just after the purchase.

## What to do

1. A tame animal in a crate that is given a pasture is let out: a handler goes to the crate and leads it there, and the crate stays as a cage. No cage to build for a beast that is tame already.
2. A tame animal of ours in a crate that nobody has let out: the starving line says so in place of the grass: "The cow is starving in its crate at the depot: give it a pasture."
3. Animals [n] shows "in a crate" for such an animal, not only its pasture.

## Done when

On `su14b` both animals stand in Pasture #1 within two days of being given it, with no cage built. A test for each of the three.

## Decision

- The handler opens the crate where it stands, the depot too; the animal then walks to its pasture as any animal given one does. Nobody walks it there: one job with one place of work.
- An animal marked for slaughter comes out as well, or its butcher waited for ever.
- A beast that eats no grass (a dog, a hen) can be given no pasture, so it comes out by itself once its crate lies off the depot.
- With a pasture given and nobody to open the crate, the line says that no dwarf with animal care has let it out yet.
- Look on such a crate no longer says that a cage must be placed.
- On `su14b` cow and goat stood in the open within a day and on the pasture on the next.
