# T-905 — A sheltering dwarf at critical thirst walks past the well inside to the drink outside

**Closed:** 2026-12-06, in 37d2c36a.

**Source:** [T-897's work file](T-897-ambush-in-the-halls-year-six.md), its trace of `three-years-p4-1` at peril 4 (six-year probe, run 47597196193 at `2e141b81`, days 409 to 411) · **Size:** S · **Needs:** — · **Status:** open

## Why

On day 410 of that timeline the fortress had sheltered eight days from a siege behind the second line. The cistern's well stood in the halls (its steps all done since day 304), and 40 units of drink lay behind the line, yet 17 to 23 dwarves were at critical thirst, and as the line stood open after the look found an ambush they went up through it, past the ambush at the stair's foot, to the 31 units of drink outdoors (the snapshots' `stores`: `drink:out` fell from 31 to 16 while `drink:in` stayed at 40).

10 § Eating and drinking ranks the sources as alcohol in a barrel on a stockpile, then in a barrel elsewhere, then a well, then water, whatever their distance; 10 § Behavior selection step 2 lets a critical need leave the shelter "wherever the food, drink or bed is". So a dwarf at critical thirst takes a barrel outside the shelter, under the alert, over the well a few steps away. T-897 shortened the time the line stands open after a look's find, but any opening of the line (a let-in, a look) meets the same stream.

Two questions:

- Why the 40 units of drink behind the line went undrunk (forbidden, set aside for the Thane's whim, not in a barrel, or out of the walker region): trace it.
- Whether a sheltering dwarf at critical thirst (or hunger) should serve it from inside its shelter first, a well or drink there, before it goes out (as the want-level rule of step 2 already does). That would be a rule change in 10; judge it with a paired sweep.

## What to do

- Re-run the probe's window (`T873_WINDOW=409-411`, `T873_ALL=1`, `T896_WOUNDS=1`) and add each thirsty dwarf's chosen drink target and where it lies.
- Decide the rule (10 § Behavior selection step 2, § Eating and drinking), test it, and measure it.

## What the trace found

The probe's `T905_DRINK=1` (added here) logs, in a window's snapshots, the drink by where it lies and how (container, stockpile, forbidden, reserved), the wells, and every dwarf at critical thirst or on a thirst errand with the target it chose and the barrel a search from its tile finds first. Run 47638902264 replays T-897's timeline (`2e141b81` with the trace, `T873_WINDOW=403-411`):

- **The 40 units behind the line were loose drink:** two stacks of 20 in no barrel on a stockpile behind the line (`in:none+sp`). § Eating and drinking takes drink in no barrel only after every barrel, well and water (D-120's last resort), so nothing touched them while the well worked. Nothing was forbidden or set aside.
- **The barrels behind the line were drunk out first.** At the siege's start (day 403) 120 units in barrels lay on stockpiles behind the line; by day 406 none were left, and from then on every thirsty dwarf walked to the well (stand tile (−8,27,−6) relative to the gate's stair, 27 tiles south of the hearth hall, in a well room). The well is not in the hall, so want-level thirst waited (step 2) and every drinker went at its critical mark: 5 to 26 dwarves at critical thirst in each snapshot from day 406, all of them on their way to the well.
- **When the look opened the line (t491420), the barrels on the stockpile by the still outdoors (`out:barrel+sp`, 42 units) became reachable,** and the search ranks a barrel on a stockpile first whatever its distance. Of 23 at critical thirst at t491560, 10 now went out and 11 still to the well; the outdoor stockpile fell from 42 to 1 by t491800. The line locked at about t491960 with those dwarves outside; 6 died on day 410 and 22 on day 411.

So the cause is the rule, not the script: a sheltering dwarf at critical thirst goes wherever step 4's search sends it, and that search prefers a barrel outdoors over the well indoors.

On today's master (run 47637107573, `d9919ff5`, window 405-412) the timeline no longer holds that siege on those days, but it shows the same ranks at work outside an alert: from most tiles behind the line the first barrel the search finds is on the surface stockpile by the still, which lies in a nearer search ring (`FIND_RADII` count a level as one tile) than the stockpiles on the hall level.

## Decisions made in the work

- **A rule change in 10 § Behavior selection step 2.** A sheltering civilian's critical hunger or thirst is served first by § Eating and drinking's search over targets on tiles that are not `outdoor`, with its ranks applied there, and only when nothing indoors serves it by the search with no filter. Indoors, not the shelter area of a want-level need: in p4-1 the well and the loose drink lay behind the line but outside the hearth hall, so the shelter area would not have changed the case. The outdoors is where a party of the alert waits, and the front of the line (the gatehouse, the shaft) holds no food or drink. Critical rest is unchanged: it still goes to its bed wherever it is (the shelter holds no bed as a rule, and a floor indoors would always win).
- **The trade-off is kept and logged** in [fun-features.md](../../fun-features.md) ("Well water under siege"): under siege a thirsty dwarf drinks well water, or the loose drink of the last resort, and grumbles (`drank_water`), while the ale stands outside; a hungry one eats raw food indoors before meals on a stockpile outdoors.
- **Want-level needs unchanged.** A well outside the hall still leaves the shelter's thirsty waiting to their critical mark; whether the shelter should reach the well room is a separate question, not taken up here.

## Measurements

All on `ae56a617` (the rule, its spec and its test; later commits are documents), base `t905-base` = master `af1d7cb4`.

- **Unit test** `test/unit/dwarves/t905-critical-need-inside-first.test.ts`: a sheltering dwarf at critical thirst drinks a barrel in the hall, or one indoors outside the hall, before the barrels on a stockpile in a yard open to the sky; at critical hunger it eats raw food indoors before the yard's meals; with nothing indoors it still goes out. The first three fail on the base (it goes outdoors). T-200's hearth-needs tests, the shelter, retreat and defence unit files pass unchanged.
- **World-hash and seed-hash expectations** (`test/golden/world-hashes.test.ts`, `test/unit/t176-seed-hashes.test.ts`): unchanged (no alert in those runs).
- **Paired sweep** (base run 47638522253, change run 47653463540): 32 of 80 timelines moved (none at peril 0); deaths 113.75 → 111.25, paired −2.5 (± 4.68, −0.53 noises); living 1093.75 → 1097.75, +4 (± 10.6, +0.38 noises); deaths rose in 11 seed-shifts and fell in 14 (−0.6 noises). Verdict **pass**. Largest movers: `three-years-p4-2` shift 100 (+7 deaths), `three-years-p4-5` shift 150 (−6).
- **defence_seeds** (run 47653466352): turned back 7.13 of 8, a soldier killed 6.38 of 8; pass.
- **instrument** (run 47653469288): median 13, worst 9, second-worst 10.13, living 152.13, wildlife-free 9.13, no extinct, no starved year, no need deaths; pass.
- **Six-year probe** `three-years-p4-1:4:1` (base run 47638503084, change run 47653472469): dwarf deaths by year 0/15/4/5/19/33 (76) against 0/15/8/5/16/15 (59); living at the end of Year 6 48 against 71. The timelines part in Year 3 (+4 deaths there, two of them bled out in a raid); Year 6 falls from 33 dead to 15.
- **CI** (run 47653475393): green.

## Follow-ups

None filed. Noted: a shelter whose well stands in a well room outside the hearth hall leaves every sheltering dwarf to wait for its critical thirst before it drinks (want-level needs are served only inside the shelter area, step 2), so a week's shelter keeps 5 to 26 dwarves at critical thirst at a time walking to the well. Harmless in the trace (nobody died of thirst), and with this change they no longer go out; worth a look only if a probe shows thirst deaths under a long alert.
