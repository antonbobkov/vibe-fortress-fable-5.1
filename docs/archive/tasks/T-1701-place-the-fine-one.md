# T-1701 — "In stock to place: a fine slate table", and Build takes a plain one

**Closed:** 2026-12-25.

**Source:** [play-test 48](../../../reports/audits/2026-12-25-playtest-48.md), finding 7 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

The Thane's first wish is a fine table and chair in the dining hall. Units says "In stock to place: a fine shale chair. Build [b]." Build › Chair takes one of 22 at random. `[x]` Material narrows it to the stone, seven presses in one hall. In the other there were four slate tables, one of them fine: I placed all four before the wish was met, one hour before the season ended.

I cheered both times. But I had won against the menu, not the season.

## How to reproduce

`b4-su28` in `out/t-playtest-48-saves/`: Build › Table › slate.

## What to do (own pick)

- Build takes the best piece of the chosen kind and material first. A player who places a table wants the good one seen.
- The line in Units places it at a key: "[Enter] places it".

## Done when

With one fine table among four of slate, the first one placed is the fine one.

## Decision

- The placement names the piece (`pieceId`), as for an artifact, so the builder fetches that one and no other. One forbidden or sent to the depot after gives way to any other.
- `[p]` in Units, not `[Enter]`: `Enter` opens the dwarf under the cursor there.
