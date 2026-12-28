# T-1824 — Whoever fetches the dead dies on the same spot

**Closed:** 2026-12-27.

**Source:** [play-test 60](../../../reports/audits/2026-12-27-playtest-60.md), finding 5 · **Kind:** idea · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

In a valley of peril 1 the boars of one lake killed seven of eleven in the first summer. One had gone for reeds. Three were the squad. Three went alone to fetch a body, two of those twelve days after the squad had died there. Burying had been put first by the player, who thought of ghosts and not of boars; no line spoke of the way. Later a worker went to the same place for a pick that lay by the dead, and died there of bandits. In Year 3 a hunter was killed by two boars, alone.

## Cause, likely

A job is held as threatened only once a beast has gone for its worker (`threatInterrupt`, `src/systems/jobs/board.ts:2477`), and only while the beast threatens the place. Each dwarf learns it for himself, and nobody tells the next.

## Ideas

1. The hall remembers for some days where one of us was killed by a beast. Fetching from there waits until the beast is dead or has gone, or a squad stands there. Jobs says why.
2. The line of the death offers the choice: "Unn Hollowroot lies by the lake, where the boars are. [x] Leave her for now." To leave her has its price: she comes back as a ghost sooner, and her friends say what they think of it.
3. Two go together where the way is not safe.

**My pick:** 2, with 1 as what the key does. The choice is what I would have remembered.

## Done when

A second dwarf does not walk alone to a body beside the beast that killed the first unless the player said so.

## How to reproduce

`s02` to `s04` in the main checkout's `out/t-playtest-60-saves/`.
