# T-1276 — "The river runs again." on a site with no surface water

**Closed:** 2026-12-16, in 43e513d94.

**Source:** play-test 18 ([`reports/audits/2026-12-16-playtest-18.md`](../../../reports/audits/2026-12-16-playtest-18.md), Noted, not filed: "No water to freeze or thaw") · **Size:** S · **Needs:** — · **Status:** open

## Why

Stillfield has no brook, pond or spring, and its cavern lake never freezes (05: underground water does not). Still, the spring line read "Spring, Year 2. The river runs again." The line was the fixed text of `announce.season.0`, said on every spring of every site.

## Decision

- The spring line says "The river runs again." only when outdoor water froze or thawed since the last spring line: 04's `TileFrozen` and `TileThawed`, which only the outdoor water of `outdoorWaterTiles` raises (a river, a brook, a pond, a spring's pool, water the player let out under the sky). Otherwise it is "Spring, Year 2.", like the other seasons' lines. A thaw counts as well as a freeze, so ice laid down before the first event the log saw still earns the line.
- The memory is presentation state (`waterFroze` in the UI section, saved; absent in an older save, which then says the plain line once). It clears at each spring line.

## Spec

- 06 § Registrations (the season line); `schemas/system-state.md` (`UiState.waterFroze`).

## Tests

- `test/unit/ui/t-new-river-line.test.ts`: a spring with no ice since the last says "Spring, Year 2."; after a `TileFrozen` "… The river runs again." once; a `TileThawed` counts; the flag round-trips through the UI section.
- `fortress.test.ts`'s season-line check now feeds a `TileFrozen` before the spring line it expects to name the river.

## Progress

- Done on branch `t-pt18-notes`.
