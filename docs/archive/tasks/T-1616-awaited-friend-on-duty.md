# T-1616 — A friend who is a soldier never comes to sit with the ghost

**Closed:** 2026-12-25.

**Source:** [play-test 41](../../../reports/audits/2026-12-25-playtest-41.md), finding 1 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Gunnar Stonebrook lingered from Summer 23, Year 5. His page said: "Wish: Signe Deepfist comes to sit a while." The alert was Calm, both were in the hall, and for 15 nights she did not come. Signe is in a squad set to Train. Followed for a day, she was "On duty" from about hour 15 until about hour 3, which is the whole time he stands there.

I set her squad to Off. She came the same night, and at sunrise he was gone. Thrain Oakhammer waited for Hrolf Marblebrook, also a soldier, and went the same way, the first night Hrolf's squad was off.

Nothing on the page or in the log says what holds the friend back. The unburied of a siege are mostly soldiers, and so are their friends, so this will be the common case.

## Why

The visit is made only at step 8 of behavior selection (`leisureOrIdle` in `src/systems/dwarves/brain.ts` calls `visitGrave`, which asks `Lingerers.visit`). A soldier that trains through the evening does not reach that step while a ghost stands.

## How to reproduce

Load `S07-warriors-slain` in `out/t-playtest-41-saves/` and play ten days: Signe does not come. Set The Cold Bolts to Off: she comes that night. (`S08-autumn10-fed` is the same hall later, with Thrain waiting for Hrolf.)

## What to do

- A soldier in Train, whom nothing threatens, and for whom a ghost waits, leaves its training for the one hour, once. Active squads and orders are left alone.
- While the awaited one cannot come, the ghost's page says why: "Wish: Signe Deepfist comes to sit a while. She is on duty."

## Done when

A test has a ghost wait for a soldier of a squad set to Train, under Calm, and the soldier sits with it within two nights; and the page names what holds back one whose squad is Active.
