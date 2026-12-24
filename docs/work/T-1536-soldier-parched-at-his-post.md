# T-1536 — A soldier stands two days at his post, parched

**Source:** the unquiet dead in the sweeps (`reports/audits/2026-12-23-unquiet-dead-sweeps.md`), seen in one timeline · **Severity:** low, seen once · **Size:** S · **Needs:** nothing · **Status:** open

## Why

In `three-years-p4-2` at shift 50, played on master `07d123770` with the remembered dead switched off (run 51469695910), the check `dwarf.frozen-2d` failed: a soldier on duty stood in one place for two days, thirst 91.2, while a raid's alert was up. A soldier should leave his post to drink long before that. Nobody has looked into it.

## What to do

- Play the timeline on the current code; close the task if it no longer happens.
- If it does, find what kept him from drinking: no drink within reach behind shut doors, the watch's own rule (`WATCH_HOURS`), or a job that is offered and refused each tick.

## Done when

- The cause is known, and he drinks or has a reason the player can read.
