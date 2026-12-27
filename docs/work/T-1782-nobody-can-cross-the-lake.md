# T-1782 — What lives in a cavern lives across the water, and still cannot come

**Source:** [play-test 55](../../reports/audits/2026-12-26-playtest-55.md), finding 1 · **Kind:** fault, balance · **Severity:** high: most halls still never meet what the game warns of · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

- Three caverns opened on present code, in two new worlds. All three times: "Cavern 1 is open at … What lives there can walk in", and in the same hour in Threats: "4 monsters, none can reach the halls".
- **Darkfell** lived with the first cavern open, no door, no squad and the alert at Calm, from Summer 4 to Winter 23 of its first year. Nobody came. **Thunderhome** the same, from Autumn 28 to Summer 26. Play-test 56 had an open cavern too, "and nobody comes out of it".
- As soon as I made a way myself (two floors over a strait; a tunnel round a lake) a crawler was in the hall within 13 to 30 hours, and it was the best the caverns have been.

## Cause

T-1762 lays the beasts on the cavern's ground, in any piece of it with `CAVERN_GROUND_LEAST` tiles or more (`layingTiles`, `src/systems/threats/caverns.ts`). But lakes and rock cut a cavern into 4 to 11 such pieces, and nobody asks in which of them the hall has come down. `clearTheBreach` then moves whoever is near at least 40 tiles off, which is nearly always into another piece. So the far shore is one that they cannot leave.

A probe over eight made maps (400 ways in each, taken at random over the ground; `pieces.test.ts` and `out.txt` in `out/t-playtest-55-saves/`). For cavern one I counted four that walk, and two of them are spiders, so its true figure is lower still:

| | Pieces | Largest piece | At the breach, one at least can reach the hall | A later comer lands in the hall's piece |
|---|---|---|---|---|
| Cavern one | 4–10 | 24–57 % | 0–16 % of ways in | 16–42 % |
| Cavern two | 4–11 | 25–56 % | 0–6 % | 18–37 % |
| Cavern three | 6–10 | 26–81 % | 0–9 %, one map 69 % | 15–39 %, one map 68 % |

And the later comers are few: cavern one starts with two crawlers of a cap of three, so there is one place. If that one lands across the water, the cap is full and no crawler ever comes again.

**The measured run of T-1762 did not see it**, because it cut its way in at the largest piece of ground (`test/perf/t1762_open_cavern.test.ts`, "Its largest piece of ground"). Its numbers are right for a hall that can be reached.

**An old hall never comes right.** Wolfgate (`W03` of play-test 53) has seven crawlers on its ledges. The cap is three. No crawler will come until those are dead, and nobody can get at them.

## What to do (own pick)

1. **At the breach** one of each kind that walks is laid in the piece the hall came down to, as far from the way in as it goes, at least `SPAWN_MIN_DISTANCE`. The others stay where they are: to see them go about across the water is one of the best things down there.
2. **Later comers** land in the hall's piece while none of their kind lives there, and anywhere otherwise.
3. **The cap** counts only those who can reach the hall. Those who cannot have a cap of their own, the same number. Then an old save comes right by itself.
4. A piece under some 60 tiles is no home. If the hall came down into such a nook, nothing is laid there, and rule 2 waits until it digs on.
5. Measure again as T-1762 did, with the way in at random and not at the largest piece. The aim: a squad behind a door loses hardly anybody; nobody answering loses some; not more than half a hall.

## How to reproduce

`T12-before-breakin`, `T13-wi25`, `U12-open` and `U14-before-tunnel` in `out/t-playtest-55-saves/`: open Threats. `T17-bridge` and `U15-tunnel` have the way made.

## Done when

On eight new maps, with the way in at random, one beast at least can reach the hall in nine of ten caverns with a piece of 60 tiles or more. A season beside an open cavern sees one to three visits. `W03` gets a crawler on its ground within a year.

## Decision

As picked, 1 to 5, in 18 § Cavern monsters, *The hall's own piece*. More than was asked, each because the measure or a save showed the need:

- **It sleeps on.** Everything asleep in the hall's piece sleeps 24 to 96 hours more once the cavern is open (`CAVE_SLEEP_HOURS`). Woken by the breach, one in ten was in a big hall within two hours.
- **The hall above does not wake it.** A dwarf wakes such a sleeper only on its own ground (`CAVE_HEARS_LEVELS`). By the rule for the wyrm's roost, twelve tiles through rock, a hall dug eight levels above the cavern woke it in the hour of the breach.
- **Half a day from the alert.** One that is told as able to come goes for nobody out of its sight for `CAVE_WAY_TICKS`. In U14 of play-test 55 the crawler stood in the tunnel four hours after the last tile was dug; now seventeen go by before it is in the dormitory.
- **It has its fill.** After three or four dwarves wounded (one at peril 0) it goes home for two weeks (`CAVE_FILL`, `CAVE_ENOUGH_DAYS`). Before it, one crawler ended a played hall of 55 that did nothing, three times in six. A soldier on duty does not count, so a squad fights to the end.
- **Peril 0** has half the harm, as the beasts of its surface.

No world hash moves at worldgen: the beasts are laid at the breach, not at the start. Changed from 4: the least is `CAVE_HOME_LEAST`, 60 tiles, as proposed; nine ways in ten into such a piece have one that can come (978 of 1077).
