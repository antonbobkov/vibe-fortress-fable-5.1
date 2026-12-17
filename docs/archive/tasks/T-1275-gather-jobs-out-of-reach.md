# T-1275 — A gather box marks shrubs no dwarf can reach, and their jobs wait at "no path" all game

**Closed:** 2026-12-16, in 43e513d94.

**Source:** play-test 18 ([`reports/audits/2026-12-16-playtest-18.md`](../../../reports/audits/2026-12-16-playtest-18.md), Noted, not filed: "Gather plants over the surface") · **Size:** S · **Needs:** — · **Status:** open

## Why

At Stillfield a Gather box over cut terrain at z27 said "Gather plants: 97 designated, 992 skipped (…) · 80 out of reach: open a side (not a corner) or a stair." (`out/t-playtest-18-shots/11-designations.png`); later boxes said "63 out of reach". 446 gather jobs then sat at "no path" in Jobs for the whole game.

**Why they are made.** The shrubs lay in valleys between ridges that no ramp joins to the wagon's: 22's walker labels part them from every dwarf, and the job board (11 § Blocked jobs) and the designate tool's reach check (24 § Input model) agree on it. The tool says so, but by the spec its check "is presentation only: it changes no designation and no job", which is right for digging (the box itself, or other designations, can open the way, as a stairwell does) and wrong for gathering: a gather job leaves the shrub as it was (03 § Tile transitions), so it never opens a way to anything, and a shrub out of reach when marked stays out of reach until the player builds a way. The job waits for ever.

## Decision

- **Stop making them.** A gather box leaves out the shrubs (and webs) no dwarf can reach, by the same check the status row already makes (every designation already made worked through with it, so a shrub behind a dig box that will open the way is kept). They count among the skipped tiles as `out of reach`: "Gather plants: 12 designated, 30 skipped (20 floor, 10 out of reach)."; a box with only such shrubs sends nothing and says "Gather plants: 0 designated, 10 skipped (10 out of reach).".
- Every other designation keeps the old rule (marked, and the status row and log say what is out of reach).
- The daily gather zone is left as it is: it re-marks only what is in the zone each day, and the player draws it where dwarves go. Not seen in the play-test.
- UI only: no simulation change.

## Spec

- 24 § Input model: the reach check changes no designation and no job, but for gathering.

## Tests

- `test/unit/ui/t-new-gather-out-of-reach.test.ts`: a box over two open shrubs and two shut in a ring of granite marks the open two and says "2 out of reach"; a box of only the shut ones marks nothing and says why; a dig box is still marked whole.

## Progress

- Done on branch `t-pt18-notes`.
