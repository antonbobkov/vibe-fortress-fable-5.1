# T-1627 — A raised comrade is fought under the dead man's name, so the log reads as murder

**Closed:** 2026-12-25.

**Source:** [play-test 43](../../../reports/audits/2026-12-25-playtest-43.md), finding 2 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A bone-caller raised our dead in the hall. The log went on with "Signe hits Dagny: 11 edge." 25 times over, and ended with "Signe Deepfist has slain Dagny Copperspark." Dagny had been killed by a goblin minutes before. The same with Jarl and Bodil. I took it for a second kind of friendly fire and saw what it was only by comparing the times of death.

The line at the raising is very good ("The bone-caller has raised Bodil Embereye at (70,47,z32). It is not Bodil Embereye."). The lines after it forget it.

## Why

A risen dwarf carries the dead one's name (25 § Summons, The risen). `isRisenDwarf` in `ui/announcements.ts` keeps its death from being told as a dwarf's, for `CreatureDied` only. `KillRecorded` (about line 660) and `creatureLabel`, which names both sides of a blow, do not ask.

## How to reproduce

The siege with the bridge up and the squads on hold (`A05-siege-warned` in `out/t-playtest-43-saves/`), until the bone-caller is in the hall.

## What to do

Name it "the risen Dagny" in blows, in engagement lines and in the kill line: "Signe Deepfist has put the risen Dagny Copperspark to rest." A thought for the one who did it would be worth having; check whether 25 gives one already.

## Done when

A test kills a risen dwarf, and no line says that a dwarf of ours was hit or slain.

## Decision

2026-12-25 (orchestrator): As written: "the risen Dagny" in every line, and the kill line puts it to rest.

## Outcome

A raised dwarf is "the risen Dagny" in blows and "the risen Dagny Copperspark" in every other line, and is put to rest. 25 had a thought for the dead one's friends (`friend_is_still`) and none for the one who did it: that is now `put_to_rest`, in place of `killed_hostile`.
