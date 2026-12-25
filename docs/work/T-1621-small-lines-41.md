# T-1621 — Small lines about the dead that mislead

**Source:** [play-test 41](../../reports/audits/2026-12-25-playtest-41.md), finding 6 · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen, and why

1. **"Thrain Oakhammer was seen last night at …"** comes in the same hour as "Thrain Oakhammer has not left", on the first evening he appears. The sighting is made at sunset (`sightings` in `src/systems/dwarves/lingering.ts`), and `announce.lingerer_seen` says "last night". Better: "Snorri Steeleye has seen Thrain Oakhammer at …".
2. **Two barrows robbed in one hour** both say "Hillfolk standing: 1, now -4." It was 6, then 1, then -4. `barrowLineParams` in `src/ui/barrows.ts` reads only the last entry of 20's log, for every line of that tick.
3. **A ghost's page says "Body: lost: only a slab will do"**, one row below a wish that will also do, and against the log's own "or the wish in Look".
4. **The page tells the death twice, in two tenses:** "Was a swordsdwarf. Died on Day 6 of Spring, Year 5." and then "Thrain Oakhammer has bled to death." One line would do: "Bled to death on Day 6 of Spring, Year 5."
5. **A lost body is not explained.** "Vera Forgestair has not left, body lost." It went in the raiders' powder blast, or in the fire that it lit. The log does tell of bodies that a wolf ate or raiders carried off, and the page could tell all of them: "Body: lost: gone in the blast."

## How to reproduce

In `out/t-playtest-41-saves/`: 1, 3 and 4 `S08-autumn10-fed`; 2 `S17-bandits`, played to Winter 14; 5 `S20-sp1-y6-attack`, played to Spring 3.

## Done when

Each line is right in a test or in the strings, and the barrow lines add up.
