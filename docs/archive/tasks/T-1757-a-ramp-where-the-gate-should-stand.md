# T-1757 — A ramp stands where the gate should, and no tool takes it away

**Closed:** 2026-12-26.

**Source:** [play-test 54](../../../reports/audits/2026-12-26-playtest-54.md), finding 5 · **Kind:** fault, wish · **Severity:** medium: it stops canals, moats and cisterns alike · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A channel leaves a ramp under it. In a canal every tile is then a ramp, and a floodgate will not stand on one: "Floodgate needs a floor". A wall says more: "cannot stand on a ramp: channel the ramp away first". But that digs through to the next level, so a canal or a moat has a hole where its gate was to be. Remove says "No construction here to remove", and Dig passes a ramp by.

So my moat fills and cannot be drained, and a row of ramps stands in the cistern like teeth.

I got my first floodgate in only because that gallery was dug from the side.

## Cause

03 § Tile transitions: `dig` takes a wall or a boulder, `remove` a construction, `channel` a ramp with everything under it. The rule for the gate is `ui.build.rule.floor` (`src/ui/strings.ts:1843`), the better words are `ui.build.rule.on_ramp` (1851).

## How to reproduce

`p15-moat` in `out/t-playtest-54-saves/`: Build, Floodgate, at (16,22,z27). In a dry place: channel three tiles in a row and try a floodgate on the middle one below.

## What to do (own pick)

- **Dig on a ramp levels it**: the tile becomes a floor of the same material, nothing drops, half the time of a wall. The tool says "Dig: 3 designated (2 ramps levelled)".
- What needs a floor and is held over a ramp says so: "stands on no ramp: level it with Dig [d]". The wall's words change with it.

## Done when

A canal cut from above can have its gate without a hole beside it, and no ramp needs to be left in a cistern.

## Decision

- As the file says, with one departure: a dig box that holds rock as well as ramps leaves the ramps and says so, "3 ramps kept: a box of ramps alone levels them". A ramp may be the only way out of a pit, and a box drawn over a slope to dig the rock behind it never took them before. A box with nothing but ramps levels them, and the tool then calls itself "Level ramps: 3 designated."
- Whoever levels a ramp stands on the edge above it where he can, so he does not take away his own way out.
- A built ramp is not dug: "stands on no ramp: take the built ramp down with Remove first."
