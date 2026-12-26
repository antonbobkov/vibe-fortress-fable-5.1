# T-1768 — Small lines from play-test 53

**Source:** [play-test 53](../../reports/audits/2026-12-26-playtest-53.md), finding 8 · **Kind:** faults and wishes, small · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

1. **"That material is not magma-safe" names none that is.** Laying floors over magma, "any" took one that is refused. The furnace's own screen says it well: "not magma-safe: [x] for …" (`ui.build.magma_pick`). Use it for floors too (`reject.not_magma_safe`, `src/systems/buildings/build.ts:866`). `A18-before-magma-smelter`.
2. **Look gives a wrong reason for a dig under a flooded stair.** The stair below was under water at z16, or under magma at z10. Look: "undug rock all round it", "open a side or a stair above". Say "the stair at (…) is flooded". `W03`, `A19-obsidian`.
3. **A stair cut down beside a lake floods without a word.** `W03`, z16.
4. **"No stair or ramp leads from z19 to z17. Cut a stair or a ramp between them"**: between them is air, and neither can be cut there. T-1760, item 6, is its neighbour.
5. **"Revna Pinefell is fighting a giant cave spider"** has no place. She stood in the guard room and shot up the chimney at a spider one level above. Ten minutes' search. The place of the foe would do. `A03-spider`.
6. **The list of materials for an order** offers for a wooden chair "drake's heart" and "black pelt log", of which there is none, before what lies in stock. Stock first.

## Done when

Each is mended or struck from this list with a reason.
