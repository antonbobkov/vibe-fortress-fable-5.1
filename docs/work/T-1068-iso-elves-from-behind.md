# T-1068 — Caravan elves seen from behind look like green bottles

**Source:** the graphics play-test of 2026-12-10 ([report](../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

The caravan is one of the few visits the fortress gets, and the merchants stand round the depot for days. Their facing is the way they last stepped, so most of them are seen from behind; the elf's back view (`creatures-humanoid.ts`, `elf`: the cloak over the torso, long pale hair over the head, no arms drawn past the cloak) is a narrow green body under a blond knob: a bottle. The wildwood bearers' back view is their wicker pack, a tall striped column with no person under it. Six of them in a ring on lime merchant rings read as a set of skittles.

- Clip: `npm run record -- --fixture played-halls --skip 450 --scene caravan --ticks 300 --every 3 --zoom 2 --size 640x400 --center 14,19,32 --stills 10 --out out/t-gfx-playtest-shots/halls-caravan.png`
- Stills: `out/t-gfx-playtest-shots/halls-depot-zoom4-frames/000.png` (zoom 4), `out/t-gfx-playtest-shots/halls-caravan-frames/050.png`.

## What to do

- Give the elf's and the bearer's back views shoulders and arms past the cloak or pack, hair that ends at the shoulders with the ears showing, and boots under the cloak's hem, so they read as people.
- While the caravan waits at the depot (`atDepot`, `unload`), turn its members to face the depot's centre, as a creature striking faces what it strikes (23 § Creatures), so the stall shows faces as well as backs.

## Tests

Unit: the elf's back frame is at least N px wide at shoulder height and has skin pixels at the ears; the bearer's back frame shows boots below the pack. Graphics goldens with a caravan re-recorded and named.
