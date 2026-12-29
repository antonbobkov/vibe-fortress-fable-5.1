# T-1838 — The warning of a beast in a cavern comes a second before the fight

**Closed:** 2026-12-28.

**Source:** play-test 61 (`reports/audits/2026-12-27-playtest-61.md`), finding 7 · **Kind:** bug · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

"A blind stalker is about in cavern 2 ... 1 of us is down there. [h]" came two game hours before the fight that killed Ivar Boarroot: a little over a second at full speed.

## Cause

The alert comes at the hour a beast can walk in, and cannot come earlier: until then it sleeps or is not there. It only flashed, and did not say who was below.

## Decision

- The first such alert of a danger that finds one of ours below, with no order against the cavern, stops the game while either auto-pause setting is on. The line stays on the strip and ends "[Space] goes on."; the view goes to the dwarf nearest a beast. A pause was chosen over a slowdown because the game has pauses of this kind already, with a setting to turn them off.
- A danger lasts till nothing is about in that cavern. Whatever else comes meanwhile stops nothing.
- One dwarf alone below is named.
- A dwarf who walks down later, to a beast already told of, does not stop the game: that would be a stream in a hall that works its caverns.

## Checked

`test/unit/ui/t1838-cavern-stops-once.test.ts`. Ivar's own case could not be replayed: the save is from after his death, and replays from the save before it took another course.
