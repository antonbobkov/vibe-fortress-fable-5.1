# T-1353 — Decide: a fortress of 80 can go seven years with no Thane and nothing says so; a tier whim says no way to meet it

**Closed:** 2026-12-17, in 718424246.

**Source:** play-test 25 (`reports/audits/2026-12-17-playtest-25.md`, finding 6) · **Size:** S · **Needs:** a hint or standing line for vacant titles; the whim line for a `tier` whim · **Status:** open (decide)

## Why

The three-year fortress carried on to seven years had no Thane and no Chief Medic in any save (Year 4 to Year 8, both seeds). Its Warden and Broker were set. With no Thane there are no whims and no `thane_hall_*` thought. In my Year 4–7 play nothing in the log, the hints or the Mood panel ever mentioned the empty seat. I found it only through Units `[t]` ("Thane (vacant)").

Partly that is the script, which never names a Thane. But a player who doesn't open `[t]` is in the same place. Spec 10 has a line for a title vacated by a death, and nothing for a title never given.

When I named one (Melkorka Veincrown, Spring 23, Year 4), the summer whim came:

- "wishes for a grander hearth hall by the end of summer: Fine now, Grand wished for, not yet." (`thane-whim.webp`).
- Unlike a `stock` whim's "Made at a kitchen", it gave no way to meet it. The hall's own panel did: "Grand at 400: 228 to go · enclose it for x1.5". But the hall is 63 `Tab` presses down the Zones list (the zones-list work file).
- The fortress had no stone (Stone 0) at the time, so the whim was missed.

The autumn whim was "something superior, of anyone's make by the end of the season: 312 of 1 in stock". It was met the moment it was set (fun table: decide).

## What to do

- A hint, once, when the fortress reaches `THANE_HINT_POP` dwarves (say 20) with no Thane: "A Thane makes a wish each season; meeting it cheers everyone. Units [u], [t] to give a title." Possibly the same for the Chief Medic once a hospital exists.
- For a `tier` whim, the units line names the hall and what raises it, from `roomDiagnostics` ("…not yet. The hall needs 228 more: enclose it [z]."), and `[Enter]` on the line opens the hall's panel.
- Decide whether a whim met at its draw (312 of 1) should be drawn at all. Spec 10 allows it ("one such item … in stock"). It is harmless and a little funny.

## Spec

- `docs/02-systems/10-dwarves.md` § Titles, § The Thane's whim, the units panel's Thane line.
- `docs/02-systems/24-ui-and-input.md` § Hints.

## Tests

- A UI test: a fortress of 20 with no Thane gets the hint once.
- A UI test: a `tier` whim's units line names what the hall needs.

## Decision

2026-12-17, by the orchestrator: say it. With no Thane for a season after the fortress could have one, a calm note names how to appoint one. A tier whim names what meets it (for example "a hearth hall of N tiles with a smoothed floor"). A whim already met when drawn is drawn again.

## Progress

- `hint_thane`: at a `SeasonChanged`, a fortress of `THANE_HINT_DWARVES` (20) living dwarves with no living Thane is marked; if the next season change finds the same, the calm hint shows once: "Nobody is Thane. A Thane wishes for something each season, and a wish met cheers the whole fortress. Units [u], then [t] on a dwarf, to give a title." A Thane named, or fewer dwarves, clears the mark (24 § Hints, 10 § Titles).
- A `tier` whim not met names what raises the hall, from the hall's own settings: "… Modest now, Royal wished for, not yet. Hearth hall #1: Grand at 400: 244 to go; Raises it: smooth 100 tiles (+300). Zones [z]." With no hearth hall zoned: "Zone a hearth hall round the hearth to raise it: Zones [z]." The Thane line may wrap to six rows.
- The draw skips a row already met at the draw (10 § The Thane's whim): a sim change, for fortresses with a Thane only.
- Tests: `test/unit/ui/t1353-thane-unprompted.test.ts` (the hint once, a season on; a Thane clears it; under 20 no hint; the tier line; `whim_superior` never drawn with four superior statues in stock, which fails without the fix).
- Paired sweep (run 50209493571 against base 50206294716 at 4a4face95): **pass**, deaths +8 (+0.67 noises), living -0.5 (-0.01 noises), 74 of 80 timelines moved (only fortresses with a Thane draw differently). One job, p4-6 at shift 50, failed its witnesses (five bedrooms of seven): the timeline lost a Year-2 wave; left as `T-1354-p4-6-shift-50-five-bedrooms`.
