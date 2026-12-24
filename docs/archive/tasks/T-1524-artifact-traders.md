# T-1524 — Artifacts: old work with a trader

**Closed:** 2026-12-23, in 26c4a6ce8.

**Source:** owner, 2026-12-23: implement [artifacts and inspiration, detailed](../../../reports/designs/2026-12-23-artifacts-and-inspiration-detailed.html), "as before, don't treat as strict spec" · **Size:** S to M · **Needs:** T-1519 · **Status:** open

Part of [T-1517](../../work/T-1517-artifacts-and-inspiration.md); the design page is the starting point, its decisions are there.

## Decision

Departures from the design:

- `heldArtifact` keeps the artifact alone, with no `shown` count: what is held has been shown once by definition, and one shown twice is not held. The active caravan's `oldWork` says which good it is and whether it is the last showing.
- No row `old_work` in the goods table: an extra row there names one item and its materials. The rule is constants and the artifact sources' rows, as blasting oil's is, and `caravan-goods.md` says so.
- `TraderArtifactShown` also carries `itemId`, for the note's sentences.
- On the trade screen the old work heads the merchants' list, which can be 25 rows long, and every artifact shows its sentences there. The look is plain until the mock-ups.
- An artifact named by a pair ("steel gauntlets") has no article in the announcements.
- A caravan that leaves the edge without reaching a depot has shown its artifact, so its people bring it once more only.

## What to do

Part D whole: the extra good on `20.artifacts`, carried once more by that people's next caravan when not bought, selling and giving artifacts, Ill-omened.
