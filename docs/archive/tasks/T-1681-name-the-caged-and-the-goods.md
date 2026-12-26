# T-1681 — The caged, arms and stolen goods cannot be named on the send screen

**Closed:** 2026-12-25.

**Source:** [play-test 46](../../../reports/audits/2026-12-25-playtest-46.md), finding 2 · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Two of ours sat in a cage at Wind's Rib. The send screen, set to sneak, said "Einar Coppercrown and Ketil Mossfoot is held there. They look for the cage first." Six went. They walked past the cage to the hoard, fought there, and lost two dead and one more to the cage (pictures 1 and 2 of the report).

At a goblin camp the column "What they take first" says "Nobody has said what lies there", even after scouts have been, while the head of the same screen says "Holds their weapons, somebody in a cage and a wand".

## Why

- `goodId()` in `src/ui/sorties/draft.ts` gives nothing for goods without an id of their own: arms, a captive, a wand, stolen goods. So they are never offered.
- A sneaking party lets a captive out only if the order names `captive` (`nextGood()` in `src/app/pocket-party.ts`). No order from the screen can.
- `ui.send_sortie.held_there` (`src/ui/sorties/send-words.ts`) is shown for a sneak too.

A storm that wins does let them out. That part works.

## How to reproduce

`i-sp21` in `out/t-playtest-46-saves/`: open Wind's Rib and choose Sneak.

## What to do

1. Offer all that the place is known to hold, by its plain name: "whoever is in the cage", "their weapons", "stolen goods", "a wand".
2. When one of ours is held there, "Einar and Ketil, in the cage" stands first and is chosen.
3. Name our own things there: "our 5 iron bars". Needs the ruling of T-1682-own-things-lie-in-the-camp.
4. "are held there" for two.

## Done when

- From `i-sp21` a sneak goes to the cage first. A test in a pocket has a captive freed by a sneak ordered from the screen's own draft.
- A scouted camp never says "Nobody has said what lies there".
