# T-1611 — "A masterwork, any masterwork" is not met by a masterwork that is put to use

**Closed:** 2026-12-25.

**Source:** [play-test 40](../../../reports/audits/2026-12-24-playtest-40.md), finding 5 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

On Summer 1, Year 4, the Thane wished for a masterwork, any masterwork. On Summer 25: "Mette Boarspark has created a masterwork bed." On Autumn 1: "The Thane wished for a masterwork, any masterwork, and did not get it." The bed had gone straight to one of 15 places that waited for one. In winter he wished for it again. All that time a soldier of the hall wore Goldtongue, a masterwork helm that **the Thane himself had made** that spring.

## Why

`whim_masterwork` is a `stock` row (`content/whims.json`): it counts units that lie in stock at the moment it looks. Beds that wait for a bed take it at once.

## How to reproduce

Load `24-y4-su` in `out/t-playtest-40-saves/`, order 15 beds with 15 places waiting, and play to Autumn 1.

## What to do

- A masterwork made by a dwarf of the hall during the wish's season meets it when it is made ("The Thane has seen Mette's bed. It will do."), whatever becomes of it.
- When the wish is drawn, a masterwork that is worn, borne or built counts as one the hall has.

## Done when

A test makes a masterwork bed that is built at once, and the wish is met.

## What was done

- What is made in the season of a wish for goods counts for it, whatever becomes of it (`whim.made`). A masterwork just made meets the wish at once, and the line says whose: "The Thane has seen Mette's masterwork bed. It will do: the wish was met." An engraving and a work of inspiration count too.
- For "any" item, what is worn, borne or built counts as had. In `24-y4-su` and `28-y4-wi13` the wish is met within the hour; at the draw it would not have been wished.
- Tests: `test/unit/dwarves/t1611-wishes-met-by-what-is-used.test.ts`.

## All the wishes, asked once: does a sensible player who does what the words say meet it?

| Wish | Before | Now |
|---|---|---|
| a masterwork; something superior | Only what lay in stock | Made, worn, borne, built and engraved count. The line names the dwarf nearest to it |
| a barrel of mead; something strong; fine meals; a store of cheese | Eaten or drunk as fast as it was made, it never reached the count. The line named the workshop alone: play-test 40 had 121 honey and did not know that it is mead | What was made counts. The line says what a batch takes and what lies in stock: "Made at a still from 4 honey (121 in stock)" |
| a store of cheese | Wished for with four cheeses in stock and no milk in the hall | Only where the hall can make it |
| a statue; a statue of ivory; a lantern; a fine table and chair | The zone drawn, or the hearth's square | The whole room of the hearth (T-1612) |
| a smooth hearth hall; a smooth bedroom; an engraved bedroom | Asked for the tile under the hearth, and for walls behind a chest or a statue, which nobody can work. `06-won` stood at 11 of 12 for good | Only what a dwarf can work counts |
| a grander hearth hall | Right: the line says what raises it. Its "smooth 1 tile" could be the tile under the hearth | That tile is no longer named |
| a featherbed | Wished for by a Thane with no bedroom, with nothing said of feathers | Only by a Thane with a bedroom, and the line says what to order and where it goes |

Not mended:

- **The featherbed's bedding goes where the haulers like.** Feather bedding may be laid on another dwarf's bed, and a bed that holds other bedding has to be emptied by hand. It needs a rule for whose bed is made up first.
