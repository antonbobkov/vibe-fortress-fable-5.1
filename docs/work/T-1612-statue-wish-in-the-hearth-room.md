# T-1612 — "A statue in the hall" is not met by a statue in the room with the hearth

**Source:** [play-test 40](../../reports/audits/2026-12-24-playtest-40.md), finding 6 · **Severity:** medium · **Size:** S · **Needs:** nothing (kin of T-1598) · **Status:** open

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
