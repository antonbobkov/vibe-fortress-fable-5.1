# T-1807 — "No path" blames a bridge that is not there

**Closed:** 2026-12-27.

**Source:** [play-test 59](../../../reports/audits/2026-12-27-playtest-59.md), finding 2 · **Kind:** fault · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** done

## What was seen

- A digger's tile in the hall's own tomb, at (79,70,z32): "No path: the bridge at (68,56) lands on a stalk fern: fell it [d] [t]." There is no bridge at (68,56) and no fern in the tomb. (68,56) is a ramp in cavern 1, fifteen levels below. The true reason was that coffins stood across the only way in. A dwarf was shut in behind that tile, and starved while I looked for the bridge.
- The same line stood on every tile of the tunnel in cavern 3 that was too far to walk to. Another time it was "the bridge at (23,77)", which is none either.

## Cause

`bridgeBlocking` (`src/ui/bridge-landing.ts`) asks whether the job's place has a walk that some "landing" also has. The great walk of the hall and its caverns touches everything, so any landing in the list serves. And the list counts a floor that is no bridge (`builtTreeLandings`). `src/ui/messages.ts` shows the answer before any other reason.

## What to do

1. Name a bridge only when it is one: a built floor over water or air, on the way between the hall and the place.
2. Never name one when the hall itself is joined to the place, or when it lies on another level far away.
3. With nothing known, say what is known: "No walk leads there from the hall." For a place shut in by furniture, name the furniture, as the alert for the shut-in dwarf already does ("Coffin #61 at (78,73,z32) shuts Thurid Veindelve off").

## Decision

- A bridge is a floor somebody built (its Constructed flag), over water or air. It is named only when the hall walks onto it and not to the job's place. "The hall" is where most of the dwarves can walk to, so a dwarf shut in behind the coffins does not make his cell the hall.
- The search for what holds a job took a new stair through the rock for as cheap as moving a coffin (6 and 6), and named the rock. A building costs 2 now: `d05` says "No path: the coffin at (77,67,z32) stands in the way. Take it down, or go round."
- With nothing known: "no walk leads there from the hall", and where the ground is joined and the walk failed all the same, that. The tunnel at (24,74,z4) is walked to since T-1806.
- A soldier whose post no walk leads to is "with no way there" in the squad's line, and not "on the way".

## How to reproduce

`d05-false-reason` in the main checkout's `out/t-playtest-59-saves/`: look at (79,70,z32) and at (24,74,z4).
