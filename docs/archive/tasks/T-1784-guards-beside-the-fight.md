# T-1784 — Guards who drill beside a fight, and wait before a beast that lies senseless

**Closed:** 2026-12-26.

**Source:** [play-test 55](../../../reports/audits/2026-12-26-playtest-55.md), finding 4 · **Kind:** fault, idea · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Thunderhome, Autumn 1 to 3, Year 2. A guard room with a door lies before the cavern, just as the hint asks. The squad is in Train.

1. A crawler comes to the door. Vera Hollowspark, of the squad, happens to be outside. They fight for some six hours until both lie senseless side by side. **Two of her comrades stand in the guard room four tiles away and drill.** She bleeds to death two hours later. The danger line did say that Active sends them. But I had put a guard at a door, and thought that this is what a guard does.
2. Then Active and a kill order. The crawler lies in the passage: "Unconscious, Pain 134". The panel: "3 in sight of it, waiting for the others · 1 on the way." Those three stood on the stair two levels up. It took about five hours to kill what could not move.

## Cause

1. By the rule: Train drills, and only Active answers (16 § Squads). There is no mode for "stay here, and answer what comes to this door".
2. `stepMuster` (`src/systems/combat/muster.ts`) does not ask whether the prey is conscious. `nearPrey` counts two levels up and down "walls aside", hence "in sight".

## What to do (own pick)

1. A squad that drills in a barracks answers a foe who fights one of the hall within ten tiles' walk of it, and goes back to the drill. No new mode and no key.
2. No gathering for a prey that is unconscious or that nobody could be hurt by: the first to come ends it.
3. The panel says "near", not "in sight", or the test asks for sight.

Not wanted: that Train becomes a second Active. The ten tiles are the point.

## Done when

`T17x-ignored` in `out/t-playtest-55-saves/`, squad in Train: the two in the guard room go to Vera's help. A test has a kill order on an unconscious crawler and the first soldier there strikes at once.

## Decision

As picked, 1 and 2; of 3 the word: "near it, waiting for the others". Changed from 1: the walk is `DRILL_COMRADE_TILES`, 16 and not ten, stairs counted by the level. The guard room of play-test 55 stands beside the cavern, but a guard room at the head of its stair is seven or eight levels up, and ten tiles end on the stair. Only those who drill at that hour go; who sleeps or eats stays. In T17x-ignored the crawler lies senseless too, and nobody is fought any more, so nobody goes; played from T17-bridge with the squad in Train they go down each time.
