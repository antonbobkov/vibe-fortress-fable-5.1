# T-1893 — The hall is told that its drink is gone when the brook freezes, not before

**Closed:** 2026-12-31.

**Source:** [play-test 68](../../../reports/audits/2026-12-30-playtest-68.md), finding 2 · **Kind:** alert · **Severity:** medium · **Size:** S · **Status:** done

## What was seen

A hall that can reach open water is told about its drink only when none is left, and then by a plain note, because it can drink from the brook ([24](../../02-systems/24-ui-and-input.md) § Announcements, Drink runs low). In summer that is right.

On Autumn 27 fourteen dwarves had 6 drinks left. No line had said so since the barrel alert of Autumn 19. On Autumn 28 came the note "The drink is gone. 14 dwarves drink water." On Winter 1 the brook froze, and only then came the alert "Drink is running low". A brew takes a day or two and wants a free barrel, and all thirteen barrels were in use.

## Proposal

From Autumn 14 on, water that freezes in winter no longer counts for this one line: outdoor water, in a place whose winter has frost. A well, and water under the ground, still count. The alert then says why: "Drink is running low: 20 left, about 4 days for 14 dwarves. The brook freezes in winter."

This changes a message only, and no rule of the hall. It gives up to two weeks for a second still or some barrels.

## Done when

A test shows a hall by a brook told in late autumn, and the same hall with a well not told. Save to look at: `out/t-playtest-68-saves/s07-au22-cavern`.

## Progress

Done on `t-newcomer-mends` (2026-12-31). The rule is in [24](../../02-systems/24-ui-and-input.md) § Announcements and the log, *Drink runs low*.

- From Autumn 14 (`DRINK_FROST_DAY`) water that freezes in winter no longer counts for this line. The alert says "The water outside freezes in winter."
- **What still counts in winter:** water under a roof or in the ground, a warm spring, a well over such water, and any water in a place whose winter has no frost. A well over open water does not count: it freezes too.
- Frost is judged by the coldest hour of a clear winter day, not by noon. On the save `s07-au22-cavern` a winter day runs from -5 to 7 degrees, and the brook is frozen for a good part of the winter.
- Only the message changed. No rule of the hall did.

**Tests:** `t1893-drink-before-the-frost`: a hall by a brook is told from Autumn 14 on and not before, a hall with a covered well is not, nor one in a place without frost. Each part was taken out and its test failed.

**Every way to drink in winter** (10 § Eating and drinking): drinks in store, a working well, and liquid water in reach at any depth. Cut ice is building stuff; no recipe makes water or drink of it.
