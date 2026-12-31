# T-1893 — The hall is told that its drink is gone when the brook freezes, not before

**Source:** [play-test 68](../../reports/audits/2026-12-30-playtest-68.md), finding 2 · **Kind:** alert · **Severity:** medium · **Size:** S · **Status:** open

## What was seen

A hall that can reach open water is told about its drink only when none is left, and then by a plain note, because it can drink from the brook ([24](../02-systems/24-ui-and-input.md) § Announcements, Drink runs low). In summer that is right.

On Autumn 27 fourteen dwarves had 6 drinks left. No line had said so since the barrel alert of Autumn 19. On Autumn 28 came the note "The drink is gone. 14 dwarves drink water." On Winter 1 the brook froze, and only then came the alert "Drink is running low". A brew takes a day or two and wants a free barrel, and all thirteen barrels were in use.

## Proposal

From Autumn 14 on, water that freezes in winter no longer counts for this one line: outdoor water, in a place whose winter has frost. A well, and water under the ground, still count. The alert then says why: "Drink is running low: 20 left, about 4 days for 14 dwarves. The brook freezes in winter."

This changes a message only, and no rule of the hall. It gives up to two weeks for a second still or some barrels.

## Done when

A test shows a hall by a brook told in late autumn, and the same hall with a well not told. Save to look at: `out/t-playtest-68-saves/s07-au22-cavern`.
