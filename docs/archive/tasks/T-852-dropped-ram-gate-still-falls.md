# T-852 — A dropped ram's survivor still breaks the iron gate within the siege's stay

**Closed:** 2026-11-30, in a782e8db..671979d1.

**Source:** T-841 (a dropped ram slows the door), its ram arena · **Size:** S · **Needs:** T-841 · **Status:** open

## Why

T-841 made a breaker without a ram take twice the ram's time at a door (`RAM_STRIKES`, 14 § Doors and hatches), so the crew's survivor of a dropped ram needs four days at an iron door the ram had not begun. A siege loiters five days (`LOITER_DAYS_SIEGE`), so the survivor still has time. In the ram arena's `iron+marks` (24 sieges against an iron gate, two Skilled marksdwarves behind fortifications) the ram was dropped in 16 sieges, 8 of them after the crew had begun the gate; those 8 gates all still broke, on average about 1,170 ticks (a day) later than before (a mean of 2,620 ticks after arrival → 3,790, from 2,690 to 4,530). The other 8 dropped rams were in sieges that retreated (casualties or morale) before the gate fell, before and after. "Kill one of the crew and the ram is dropped" slows the gate, but in the arena it saves none.

## What to do

**Decided (orchestrator, 2026-11-30, under the owner's rule to decide without asking): the first option, the design's general rule.** The crew's survivor leaves the face and does not strike it again; a player reads "kill one of the crew and the ram is dropped" as "the gate holds", and the design says the breaker's work stops. Keep T-841's `RAM_STRIKES` for every other breaker. The fun-features row "The ram is dropped and the knocking goes on" gets a note that T-852 ends it.

The question was whether a dropped ram should save a gate the marksdwarves cannot see from where they stand, and if so how. Options:

- The siege design's general rule ("if the breaker is killed, caged, downed or put to flight, its work stops, and in v1 no one else takes it over"): the crew's survivor leaves the face and does not strike it again. Narrow, only for the ram's pair; a plain trollkin of the siege that wanders to the door by chance still breaks it at the slower rate.
- `RAM_STRIKES` 3, so a lone trollkin takes six days at metal, past a siege's stay. Moves every raid's and the cavern troll's door times again.
- Leave it: the gate falls a day later, which gives a player that day to answer at the gate (a squad posted inside, a second line).

Re-run the ram arena's `iron+marks` (`T822_ARENA=1 T822_KINDS=iron+marks`) and report gates broken against rams dropped; sweep paired with its base.

## Decisions made in the work

- **The face is the crew's plan's building when the ram is dropped**, the face it was working or walking to. It is kept on each of the crew (`Hostile.leftFaceId`, saved; absent in older saves, where a survivor goes on as before) and the door-breaking step skips that one door for them. The survivor then follows its party like any trollkin (it leaves the face when its leader stands elsewhere) and breaks any other locked door it stands beside: the rule is "its work stops", not "it never breaks a door". A ram dropped before the crew had planned a face leaves none.
- **The ram's work on the face is kept.** Another of the siege's trollkin that comes to the gate goes on from it at one strike a tick (`RAM_STRIKES` unchanged), as the design's "no one else takes it over" is about the breaker's purpose, not a door that forgets its damage. A unit test covers both: the survivor beside the door adds nothing, a plain trollkin beside it adds a strike a tick.

## Measurements

- **Ram arena, `iron+marks`** (`T822_ARENA=1 T822_KINDS=iron+marks T822_OUT=out/t822-arena.jsonl`, `measure.yml -f suite=perf`, 24 trials). Base `858cc352` (run 46542148240): the gate broke in **14** of 24, the ram was **dropped in 16** (18 crew dead), every one after the crew had begun the gate; **8** of those 16 gates broke all the same, 2,690 to 4,530 ticks after arrival (mean 3,790), the other 8 sieges retreated; the 6 gates broken with the ram still carried broke at 2,680; 29 of 48 marksdwarves fell (T-841's figures, unchanged). T-852 `a782e8db` (run 46542152307, at the docs commit `09603331`, the same code): broken **7**, dropped **16** (19 crew dead); of the 16 gates whose ram was dropped, **1** broke (seed 21, at 4,070 ticks, where in the base it broke at 2,690: the ram had nearly finished, and the siege's other trollkin came to the gate) and 15 held until the siege retreated; of the 7 that had broken before, 6 sieges left on the loiter clock (6,690 to 7,740 ticks after arrival) and 1 on its casualties (2,590); the 6 gates broken with the ram carried and the 2 sieges that retreated without dropping it are as before; 28 of 48 marksdwarves fell. Dropping the ram now saves 7 of the 8 gates it saved none of.
- **Sweep, paired** (base `858cc352` run 46515994498; T-852 `a782e8db` run 46516006049, judged from its seed artifacts with `npm run sweep:compare`, its verdict job cancelled in the queue): **pass**, 0 of 80 timelines moved. Deaths 186.5 → 186.5 (0, ± 0), living 1043 → 1043 (0, ± 0).
- **Defence check** (`suite=defence_seeds`, run 46516012009, judged locally from its seed artifacts with `defence_year_seeds_verdict.test.ts`): **pass**, 6.38 of 8 seeds turn every announced raid back and 6.25 of 8 see a soldier's kill (T-841's figures).
- **Instrument** (`suite=instrument`, run 46516018301, judged locally from its eight shift artifacts with `wildlife_year_verdict.test.ts`): **pass**: pooled median 13, worst 9.25, second-worst 11, living 154.75, wildlife-free 9.88, none extinct, no starved year, no need deaths (T-841's figures).
- **CI** (run 46517176090, `09603331`): pass; checks, unit shards 1 to 4, e2e 47 passed.
