# T-1637 — The great moments of the first year pass in a grey line

**Closed:** 2026-12-25.

**Source:** [play-test 42](../../../reports/audits/2026-12-25-playtest-42.md), finding 2 · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

- **The first cavern.** My stair met a cave of giant mushrooms on Day 10. The only word was a grey "Cavern 1 lies beside the dig at (58,31,z22)". Rabbits and an idle workshop pushed it off the three lines on the screen. I found the cave three days later, looking for a stair that would not be dug. The second cavern on Summer 26 went the same way.
- **The midwinter feast.** Eight days of preparing, and then one grey line, cut off at the end just where it names the dead they drank to. No pause, no camera. A player who runs the days at speed never sees it.
- **The question before it.** "Midwinter is 10 days off. Shall the hall keep a feast? Short of 3 table seats." names no key. The answer is Units [u], then [f]. The line can be clicked, and does not say so.

The ambush shows how well it can be done: pause, camera, a coloured frame, the keys.

## Why

`CavernBreached` with `open: false` is registered as a note (`src/systems/terrain/index.ts`), and only a cavern that can be walked into is an alert. `MidwinterFeast` is a note too.

## How to reproduce

`d13-cavern` (open the log) and `wi14-feast` in `out/t-playtest-42-saves/`.

## What to do

1. The first sight of each cavern is an alert in a voice of its own, with a line of wonder before the place, and the camera goes there once: "The pick breaks through. Below lies a cave with mushrooms as tall as trees."
2. The feast: the game slows to normal speed and the camera goes to the hall at sunset. The dead get a line of their own, so that nothing cuts them off.
3. The question names its keys: "[u] [f] answers."

The first two change what the player sees: show a mock-up before building them.

## Done when

A newcomer who runs at full speed sees both.

## Decision

2026-12-25 (orchestrator): All three, with what the game has: the cavern is an alert under the player's own pause and camera settings, once for each cavern; at the feast the game slows and the camera goes to the hall once, under the same settings. No new look, so no mock-up. The words may be fine ones.
