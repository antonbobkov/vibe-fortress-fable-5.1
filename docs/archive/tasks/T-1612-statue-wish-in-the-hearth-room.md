# T-1612 — "A statue in the hall" is not met by a statue in the room with the hearth

**Closed:** 2026-12-25.

**Source:** [play-test 40](../../../reports/audits/2026-12-24-playtest-40.md), finding 6 · **Severity:** medium · **Size:** S · **Needs:** nothing (kin of T-1598) · **Status:** open

## What was seen

The Thane wished for a statue in the hall. A bronze one was cast and set up in the room where the hearth burns, at (71,47), three steps from it. The season ended with "The Thane wished for a statue in the hall, and did not get it." The Hearth hall zone there is 12 tiles drawn around the fire, and the statue stood outside it.

T-1598 mended this for the dining hall's furniture. The statue rows (`whim_statue_hall`, `whim_ivory_statue`) still look in the drawn zone alone.

## How to reproduce

Load `06-won` in `out/t-playtest-40-saves/`.

## What to do

- For these two rows, the whole room that holds the hearth is the hall.
- While a piece stands elsewhere, the wish's line says so: "A bronze statue stands at (71,47), outside Hearth hall #1."

## Done when

The save's statue meets the wish.

## What was done

- For the statue rows, and for the dining hall's (T-1598), the hall is the whole room the hearth stands in: the floor joined to it as far as a wall, a door or a gap one tile wide, at most 400 tiles (`HEARTH_ROOM_MAX`).
- A piece that stands elsewhere is named with its place: "Not counted: a bronze statue at (28,14,z25), outside the hearth's room."
- `06-won`: the statue at (71,47) meets the wish.
- Tests: in `test/unit/dwarves/t1611-wishes-met-by-what-is-used.test.ts`.
