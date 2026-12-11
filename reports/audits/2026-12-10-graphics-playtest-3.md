# Graphics play-test 3, 2026-12-10

**Build:** `master` @ `3a226b3a` plus this branch (`t-gfx-playtest-3`) · **CI:** see the branch's commit (`Gates:`) · **Tools:** the clip recorder (`npm run record`, five new scenes and `--keep`), `npm run screenshot -- --screen --display graphics`, and small scripts driving a real `Game` on the raster canvas · **Scope:** how the game's events read in graphics mode at 1280 × 800 and 1920 × 1080 (24 px cells). Earlier today: [the map in motion](2026-12-10-graphics-playtest.md), [the interface](2026-12-10-graphics-interface-playtest.md), [the new player](2026-12-10-graphics-playtest-2.md); nothing they found is repeated here.

**Method.** For each kind of event I set it down on a played fixture (`played-fortress`, `played-halls`) with a clip scene, recorded it at zooms 1 to 4, logged its events tick by tick, and then took the whole screen at both sizes at its worst moment, with the log, the feed's cards and Look on the creatures involved. The question each time: can a player tell what happened from the picture alone, and do Look and the log fill the gap? Events: a Gloam raid and a hexer raid; a ward cast by a squad's runecaster against the hexers; a lightning storm, a fire, a flood in the halls, a raiders' powder blast in the hill; a caravan and a trade; four dwarves sulking at one day's turn; a dwarf's death and burial; and the halls played a season (33 600 ticks). Dwarves are not born in v1 (10 § Population), so births were not looked at. The pictures live under `out/pt3/` (not committed; the commands below make them again).

## Summary

Fights, fire, storms and blasts read well: swings, hit stars, blood, bolts, flames and the blast's flash all say what happened, and the feed's card names the sides of a fight. The ward's cast is a fine cyan dome. What does not read is everything **quiet or slow**: water deep enough to drown in is drawn as water a dwarf can wade (the worst: four dwarves drowned in what looks like a wet floor), a tantrum is a chair that silently vanishes, a burial is a dwarf walking empty-handed to a coffin that never changes, and a ward that stops a hex looks like the hex hurt. Look explains most of it once you know whom to click; the log's lines are vague where it matters (which piece of furniture, struck where, by what).

## Found, ranked

1. **Drowning water looks wadeable.** 04 drowns at level 4 (`FLUID_DEEP_LEVEL`), and 23 draws levels 3–4 as the pale "where a dwarf can wade" band; deep blue starts at 5. In the `flood` scene four dwarves and a cat drown round the hearth in 300 ticks under a see-through wash. The minimap is right (deep blue) and the cards name the dead, so the player learns after. Filed: `T-1104-iso-drowning-water-looks-wadeable`.
2. **A tantrum leaves no mark.** At one day's turn four dwarves sulk: two break furniture, one weeps, one takes the day off. The table and chair vanish eight ticks later with no effect, far from the sulkers; the weeper and the one off work look idle. The log says "broken a piece of furniture in a temper" with no piece or room. Look on the weeper is good ("Had a good cry", "Feel better after that") but its activity says "Retreating". Filed: `T-1105-iso-sulk-leaves-no-mark`.
3. **Carried things are invisible; a burial is unreadable.** The dead dwarf's body lies pale for 560 ticks, then vanishes as Knud picks it up; he walks empty-handed to the coffin, which looks the same full as empty. Hauling and the trader's goods are the same. Filed: `T-1106-iso-carried-goods-and-bodies`.
4. **The ward fades to a faint wash, and a stopped hex looks like a hit.** After the dome, the 600-tick ward is a 20–35% cyan tint, unseen on dark clothes at zoom 2. A Frostbind bolt that the ward brought to 0 played the same flash and rime as a full hit. Filed: `T-1107-iso-ward-faint-and-held-hex`.
5. **The frost hit hid its victim.** A Frostbind impact's first frames were an opaque ball of light over the struck dwarf (71% of the body box). **Fixed** (below).
6. **Who fights whom.** The fight reads as a fight, but pairs only by who stands beside whom; Look says "Activity: Attacking" with no name. Filed: `T-1108-gui-look-names-the-foe`.
7. **Raider tags under the cards.** The alert moment's name tags avoid the minimap and gauge but not the feed's cards: "gloam archer" reads "m archer" at 1920. Filed: `T-1109-gui-raider-tags-under-cards`.
8. **Cards that do not say where or why.** "A fire has started. ×6" during a storm names neither the lightning nor the place (the camera key goes there). Minor; noted, not filed.
9. **The trade's ring of elves.** Twelve caravan members ring the depot alike: merchants, guards and bearers cannot be told apart (the backs are `T-1068`'s). The trader's walk into the ring reads well.
10. **A season at zoom 1.** The halls' surface over a season changes little but the trees going bare; the fixture's hearth alert keeps ten dwarves hungry in the halls with the food outside (the card says so plainly). Nothing new for graphics.

Tooling: `screenshot.mjs --screen --display graphics` draws the old level after the level keys, and `--at … --z` at 1920 leaves the status's level behind. Filed: `T-1110-tool-screen-level-keys-stale`.

## Fixed

- **Frostbind's hit flash is see-through** (`src/render/sprites/art/effects.ts`, `FROST_FLASH_ALPHA` 0.5): the star and rime stay opaque, the cold glow over the chest is half, so the struck creature shows through. Test: `test/unit/render/sprites/art/gfx-playtest-3-art.test.ts` (under 30% of the body box opaque in the first two impact frames; 71% before). Before and after: `out/t-gfx-playtest-3-shots/frost-hit-before.png`, `frost-hit-after.png`.
- **Five clip scenes and `--keep`** (`src/app/clip-scenes.ts`, `scripts/record.mjs`, `tooling.md` § Clips): `sulk`, `funeral`, `blast`, `ward`, `trade`; `--keep` saves the game after the last frame for a whole-screen shot of that moment. Test: `test/unit/gfx-playtest-3-clip-scenes.test.ts`.

## Filed

| File | Title |
|---|---|
| `docs/work/T-1104-iso-drowning-water-looks-wadeable.md` | Water deep enough to drown in is drawn as water a dwarf can wade |
| `docs/work/T-1105-iso-sulk-leaves-no-mark.md` | A tantrum leaves no mark on the map: the chair just vanishes, the sulker looks like everyone else |
| `docs/work/T-1106-iso-carried-goods-and-bodies.md` | What a dwarf carries is not drawn: a burial is a dwarf walking empty-handed to a coffin |
| `docs/work/T-1107-iso-ward-faint-and-held-hex.md` | A ward is a faint wash after its dome fades, and a hex it stops looks like one that hurt |
| `docs/work/T-1108-gui-look-names-the-foe.md` | Look on a fighter says "Attacking" but not whom |
| `docs/work/T-1109-gui-raider-tags-under-cards.md` | Raiders' name tags are cut by the feed's cards |
| `docs/work/T-1110-tool-screen-level-keys-stale.md` | The graphics screenshot draws the old level after the level keys |

## Clips for the daily page

| File | Shows | Command (`npm run record -- …`) |
|---|---|---|
| `ward-stops-a-frost-hex.png` | The squad's runecaster wards four dwarves (cyan domes); a hexer's frost bolt strikes a warded dwarf and does nothing, though it looks like a hit | `--fixture played-fortress --scene ward --center 44,93,27 --ticks 140 --every 1 --fps 12 --zoom 3 --size 480x300` |
| `gloam-charge-blows-open-the-hill.png` | A raiders' powder charge by the gatehouse: the flash, and a square bitten out of the hill | `--fixture played-halls --skip 450 --scene blast --center 24,13,32 --ticks 240 --every 2 --fps 10 --zoom 2 --size 480x300` |
| `trader-walks-through-the-caravan-ring.png` | The elves' caravan rings the depot; goods are sent; the fortress's trader walks in | `--fixture played-halls --skip 450 --scene trade --center 14,18,32 --ticks 720 --every 4 --fps 10 --zoom 2 --size 480x300` |
| `burial-body-carried-to-the-coffin.png` | A dwarf falls in the hall; later a friend carries the body (unseen) to the stone coffin | `--fixture played-halls --scene funeral --center 24,14,26 --ticks 660 --every 6 --fps 10 --zoom 2 --size 480x300` |

## Fun

| What | Where | Keep / fix / decide |
|---|---|---|
| A raiders' powder charge by the gatehouse bites a square out of the hill, and four of the gatehouse's guards bleed out from it within 200 ticks; by night the same blast sets the wooden gatehouse alight | `gloam-charge-blows-open-the-hill`; `--scene blast` without `--skip` | keep |
| A ward's domes close over the squad and a frost hex strikes one of them for nothing | `ward-stops-a-frost-hex` | keep (the picture filed as `T-1107-iso-ward-faint-and-held-hex`) |
| Helga sulks by having a good cry and feels better after it, while two others smash a table and a chair | `--scene sulk`, Look on Helga | keep (the picture filed as `T-1105-iso-sulk-leaves-no-mark`) |
