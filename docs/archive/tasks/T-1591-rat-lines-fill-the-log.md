# T-1591 — Rats make up more than half of the log

**Closed:** 2026-12-24.

**Source:** [play-test 38](../../../reports/audits/2026-12-24-playtest-38.md), finding 7 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** done

## What was seen

Boarvault, from summer to winter of Year 4: of 191 lines I counted in two stretches of play, 110 were about rats. Every day has "A rat has been killed by a dog." and "A dog has slain a rat.", and often "A rat has arrived." The arrival of a caravan and the stolen axe stand between them. Play-test 37 noted three lines for each rat and did not file it; it is the same in both halls, and it hides what the beasts' lines say.

## What to do

- A rat killed by a pet gives no line of its own. The pet's page keeps the count.
- Once a season one line: "The cats and dogs took 26 rats this season."

## How to reproduce

`out/t-playtest-38-saves/N6-statue.deepholm`, ten days, then [a].

## Done when

A quiet week in a hall with pets has no rat in its log, and a flood of rats still tells.

## Decision

Built. `test/unit/ui/vermin-lines.test.ts`.

- No line for a rat that comes, is struck, dies or is killed; at the season's end "The cats and dogs took 26 rats this season." "There are rats in the larder" stays, once a season.
- Turned down: a count on the pet's page. The season's line tells it.
- The other new animals: a harmless wild kind that comes again and again ("A reindeer has arrived.") is told once a season, a herd as one line with its count.
- `N6-statue` run for 21 days: 7,135 lines before, about 60 after, two of them about rats.
