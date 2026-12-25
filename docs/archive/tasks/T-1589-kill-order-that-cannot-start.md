# T-1589 — A kill order that cannot be carried out says nothing

**Closed:** 2026-12-24.

**Source:** [play-test 38](../../../reports/audits/2026-12-24-playtest-38.md), finding 5 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** done

## What was seen

Twice I gave a kill order against a beast and nothing happened, with no word why.

- **Shut in.** Under Hearth the Lock on alert doors hold the squad in. Military said "Now: 2 fighting" while both stood indoors. The troll had its night in the yard.
- **Stance hold.** A squad on hold keeps the order in its panel, "Orders kill: an old root", and does not go: eight hours.

Beasts bring this out because they are quiet: the player has to send somebody, and has just raised the alert the game suggested.

## What to do

- The order is answered at once with one line, for the squad: "The Hearthguard cannot reach the dawn troll: the west door is locked." or "… stand on hold: [i] pursue lets them go."
- Military's "Now:" says "shut in" or "holding", not "fighting".

## How to reproduce

`out/t-playtest-38-saves/N4-night2.deepholm` with a kill order under Hearth, and `W5-root-gate.deepholm` with the squads on hold.

## Done when

Both cases say why, and a test holds each.

## Decision

Built (`src/ui/held-back.ts`). `test/unit/ui/kill-order-held.test.ts`.

- The status row says it when the order is given, and an alert-coloured row under the squad's Orders for as long as it holds: a locked door (by name, and whether the alert keeps it locked), no way, the stance hold, or a beast that is gone until dusk.
- "Now:" counts "shut in", "on hold" and "waiting" in place of "fighting".
