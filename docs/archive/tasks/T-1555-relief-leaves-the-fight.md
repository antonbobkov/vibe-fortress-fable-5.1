# T-1555 — Relieved soldiers sit down to talk while the raid is at the door

**Closed:** 2026-12-24.

**Source:** [play-test 36](../../../reports/audits/2026-12-24-playtest-36.md) · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

An ambush of 24 on Autumn 18, Year 1, peril 4. The squads stood in the hall under the gate, eight soldiers. Raiders came down the stair one by one. In the first minutes seven of the eight were off duty in all but name: "Talking", "Resting", "Drinking", "Eating", with five to eight raiders within twelve tiles, two levels up. Two soldiers climbed to the gate alone, one after the other, against seven raiders. One of them died, while the others sat below. Played again from the same save, two again fell at the gate one at a time.

The same in Autumn, Year 3, with a raid of 34 inside the hall itself: four of the nine soldiers were at their wants while the others fought.

Traced over 3,000 ticks: each soldier's watch was 1,200 to 2,200 ticks old (`WATCH_HOURS` is 24 hours, 1,200 ticks). The alert had stood for longer than a day, so all their watches ended within hours of each other, as the raid came.

## Why

`brain.ts`, the `relieved` branch. A soldier is kept from its relief only while it is `engaged`: a hostile in its sight that it can come at. A raider on the stair above is out of sight, so for the soldier there is no fight. And every watch begins with the alert, so the whole squad is relieved together.

## What to do

Two parts, each small:

1. No relief while the raid is near: a hostile that can come at the soldier's post within `WATCH_FOE_TILES` (say 20) steps of way, on any level, counts as a fight for the `relieved` branch. Wants past their hold marks are still served, as now.
2. Relief by turns: a soldier is relieved only while at least half of its squad is on watch.

It changes the runs of the seeded worlds: measure on the arenas and the three-year script, and re-record what moves.

## How to reproduce

Seed `hall-9`, Silenthowe, peril 4, a gate at the top of a two-level stair and two squads with a station at its foot; set `watchful` one day before a raid. Or a scenario test: a room, a stair two levels up, one squad stationed in the room, `watchful` for 25 hours, then six raiders at the stair's top. Count the soldiers with a need errand as the first raider steps down.

## Done when

In that scenario no soldier starts a talk or a rest while raiders are within the distance, and a squad under a long alert still eats, drinks and sleeps.

## Decision

- Both parts are built as written. Only a hostile of a party counts as a raid: a beast in its lair under the hall would else end relief for good.
- "Half the squad" leaves out the wounded, and is rounded down, so a squad goes in two rounds and nobody stands two days.
- One thing more: with a raid near, a soldier that leaves for a need past its mark serves only such needs. A thirsty one took its talk first.
- Rest past its hold mark still sends every tired soldier at once, as before.
