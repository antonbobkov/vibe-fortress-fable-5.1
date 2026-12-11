# T-1068 — Caravan elves seen from behind look like green bottles

**Closed:** 2026-12-10, in d1d9f11a.

**Source:** the graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

The caravan is one of the few visits the fortress gets, and the merchants stand round the depot for days. Their facing is the way they last stepped, so most of them are seen from behind; the elf's back view (`creatures-humanoid.ts`, `elf`: the cloak over the torso, long pale hair over the head, no arms drawn past the cloak) is a narrow green body under a blond knob: a bottle. The wildwood bearers' back view is their wicker pack, a tall striped column with no person under it. Six of them in a ring on lime merchant rings read as a set of skittles.

- Clip: `npm run record -- --fixture played-halls --skip 450 --scene caravan --ticks 300 --every 3 --zoom 2 --size 640x400 --center 14,19,32 --stills 10 --out out/t-gfx-playtest-shots/halls-caravan.png`
- Stills: `out/t-gfx-playtest-shots/halls-depot-zoom4-frames/000.png` (zoom 4), `out/t-gfx-playtest-shots/halls-caravan-frames/050.png`.

## What to do

- Give the elf's and the bearer's back views shoulders and arms past the cloak or pack, hair that ends at the shoulders with the ears showing, and boots under the cloak's hem, so they read as people.
- While the caravan waits at the depot (`atDepot`, `unload`), turn its members to face the depot's centre, as a creature striking faces what it strikes (23 § Creatures), so the stall shows faces as well as backs.

## Tests

Unit: the elf's back frame is at least N px wide at shoulder height and has skin pixels at the ears; the bearer's back frame shows boots below the pack. Graphics goldens with a caravan re-recorded and named.

## Decisions (made in the work)

- The elf's back: a cloak from the shoulders to the knee as wide as the back (a pixel wider each side below the hips), the arms past it, the legs and boots under it; the hair ends a row below the head, the long ears showing past it, two pixels each.
- The bearer's back: the head and its ears above the pack, the wicker pack between the shoulders from the nape to the belt with a bedroll on it, the arms past it, the legs and boots below it.
- A member of the caravan (faction `trader:<civ>`) standing or asleep faces the middle of the nearest built depot on its level while 20's caravan is `atDepot` or `unload`; walking, striking or lying it faces as before.
