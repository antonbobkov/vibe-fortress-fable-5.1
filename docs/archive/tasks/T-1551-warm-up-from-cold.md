# T-1551 — Dwarves work outdoors in deep cold until they are frostbitten

**Closed:** 2026-12-24, in 4ec50ee96.

**Source:** play-test 35 (`reports/audits/2026-12-24-playtest-35.md`, Noted, not filed) · **Severity:** minor · **Size:** S · **Needs:** nothing · **Status:** done on the branch

## What was seen

Below −25 °C every hour outdoors was a one-in-two chance of frostbite, from the first hour, and nothing in the dwarf's choices knew of it. In a scene at −30 °C with a hearth hall near and 900 tiles to channel, four miners took 77 frostbites and stopped for good on the second day, 206 tiles in.

A tundra or alpine winter is that cold for 13 to 24 hours of the day on snow, so forbidding the work would stop it for the season.

## Decision

- A dwarf that is up and busy keeps the cold off for `COLD_GRACE_HOURS` (16) in a row. One that sleeps, idles or stands on duty outdoors is wounded from the first hour, as before, so a party that digs no room still learns it on the first cold night.
- After `COLD_WORK_HOURS` (10) in a row a civilian breaks off, goes to where it idles if that is under a roof, and is back at work after the first hour in there.
- It finishes the walk to a job before it turns back, or far work would never be done. Carriers of the wounded and medics are not called off. With no roof it works on.
- The cost is one temperature read an hour for each dwarf outdoors.

The same scene over four days, before and after: work 5 to 35 tiles from the hall, 77 frostbites and 206 jobs done became 0 and 613; 45 to 75 tiles away, 83 and 191 became 12 and 344. Every need was held at zero there, so nothing else called the dwarves in: real hours out are fewer.

## For a later sweep to watch

Tundra and alpine fortresses: winter work done, frost wounds, deaths of the first winter; and raids that come while part of the hall is at the hearth.

## Tests

`test/unit/t1551-warm-up-from-cold.test.ts`.
