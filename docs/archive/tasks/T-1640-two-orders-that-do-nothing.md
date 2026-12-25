# T-1640 — Chop marks undug rock, and "sooner" is refused for digs that wait their turn

**Closed:** 2026-12-25, in 0cb67479e.

**Source:** [play-test 42](../../../reports/audits/2026-12-25-playtest-42.md), finding 5 · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen, and why

1. **Chop trees took rock.** A box drawn over a meadow also marked 13 tiles of undiscovered rock at (39–42,30–33,z27), below it. Jobs then showed "Chop x13, no path: undug rock all round it" for good, and the status line spoke of digging in from an open side, about trees. Any designation is taken blind on an undiscovered tile (`validateDesignations` in `src/systems/terrain/commands.ts`, `plan` in `src/ui/panels/designate.ts`; 03 § Discovery, "the player can plan blind"). That is right for a dig. No player plans to chop a tree that nobody has seen.
2. **[p] in Jobs on "Dig x25, in its turn"** changed nothing and gave "Refused: that job is no longer waiting or under way" 50 times for two presses. Digs that wait for the one before them are `blocked`, and `applySetJobPriority` in `src/systems/jobs/commands.ts` takes only `open` and `claimed`. They are the very jobs a player wants sooner.

## How to reproduce

1: `au22-chop-rock-corpse`. 2: `au13-ghosts`, Jobs [j], [p] on the group of digs. Both in `out/t-playtest-42-saves/`.

## What to do

1. Chop and Gather skip undiscovered tiles, in the tool and in the command. The rest stay as they are. A mark of these two on an undiscovered tile in an old save is cleared on load.
2. A blocked job takes a priority as an open one does, and its tile with it. One refusal of a group is one line, not one for each job.

## Done when

A test for each; 03 and 11 say the new rules.

## Decision

2026-12-25 (orchestrator): Both.
