# T-1851 — The dead one who is always late

**Closed:** 2026-12-28.

**Source:** [play-test 62](../../../reports/audits/2026-12-28-playtest-62.md), finding 4 · **Kind:** rule · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Our first raid opened a barrow and brought home a gold ring and a great axe. The log: "One of the dead of The Cold Watchers was not laid to rest. Some night soon it will come here for what was taken." A splendid threat, and I looked forward to it.

It came three nights, always at the corner of the map (0,0), and three times it "went with the night". I replayed the first night and followed it: by the last hour before dawn it had got to (31,37), about ten tiles from our door at (31,47). The next night it starts from the corner again. It can never arrive, and nobody in the hall ever sees it.

## Cause

`src/systems/threats/grave-walk.ts`: it walks in from an edge with a way to its things, however far. A wight does some five tiles an hour, and a spring night has eleven hours. Our store is further than that. Each night begins anew.

## Ideas

1. The second night it comes up where the sun took it the night before, and the third likewise. So it draws nearer, and the log can say so: "It was at the depot this time."
2. It walks in from the nearest edge from which it can be there by midnight.

**My pick:** 1. Three nights, each closer, is the better tale, and it gives the player time to put the axe back outside the door, or not.

## Done when

With an open way to its things and nobody in its way, it has them by the third night at the latest, on a map of the default size.

## How to reproduce

`s28-sp16-raid-home` in the main checkout's `out/t-playtest-62-saves/`: run to Spring 19, hour 20.

## Decision

Idea 1. The rules are in [18 § What a grave wants back](../../02-systems/18-threats-monsters-and-raids.md):

- The second and the third night it comes up where the sun took it, and the log says that it was nearer this time.
- On the third night, in the last hours in which it could still get there on foot, it is moved on along its way so far that it arrives before dawn, however far the store is.
- It opens a door that is not locked, as a dwarf does. Until now an ordinary front door stopped it, which nobody had meant. A locked door, a guard, a loaded trap and the thing laid outside stop it or end it, as before.
- Shut out, it goes to the nearest place it can reach and waits there, instead of walking to and fro.
