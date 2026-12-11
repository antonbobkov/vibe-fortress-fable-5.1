# T-1107 — A ward is a faint wash after its dome fades, and a hex it stops looks like one that hurt

**Closed:** 2026-12-10, in 6fddfc32.

**Source:** the third graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest-3.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

The Ward cast reads beautifully: a cyan dome closes over each warded creature (25 § Spells, `Warded`). Then it fades within a second, and what stays for the ward's 600 ticks is the shimmer of 23 § Creatures, a 20 to 35% cyan wash over the body (`layers/creatures.ts`). On a dwarf in dark clothes, on grass at dusk, it does not show at zoom 2 and barely at 4: in the ward scene the warded Lofn Darkstair, two tiles from the caster, looks like the unwarded dwarves beside her.

And the moment the ward is for does not read: a Frostbind bolt struck the warded Lofn for 0 (`DamageDealt` amount 0: the ward took it all), and the picture was the same cold flash and rime a full hit plays. The player cannot see that the ward held.

- Reproduce: `npm run record -- --fixture played-fortress --scene ward --center 44,93,27 --ticks 130 --every 1 --fps 12 --zoom 3 --size 480x300 --stills 2 --out out/ward.png` (the ward at tick 75, the bolt that does nothing at 85 to 88), and `--center 42,93,27 --zoom 4 --size 320x240` for the close-up.

## What to do

Decide in 23 § Graphical mode › Creatures and › Effects:

- **Who is warded.** Keep a faint shell of the dome (the impact's last frame, `impactWard` f = 5) over a warded creature while the ward lasts, at a low opacity that pulses with the shimmer, or draw its outline in `ward_cyan`; Reduced motion keeps it still.
- **The hex the ward stops.** A spell or blow on a warded creature that the ward brings to 0 plays a short cyan flare on the shell where it struck (a "glance") in place of the hurt animation; a hit that still hurts plays the hurt as now. The renderer learns it from the `DamageDealt` (amount 0) of a warded defender.

## Tests

Unit: a warded creature draws the shell (or outline) on every frame of its ward, none after; a 0-damage hit on a warded creature plays the glance and not the hurt. Picture golden: `iso/effects-volley` if it holds a warded creature; look at it.

## Decisions

- **The shell.** `fx:ward/shell` is the closed dome (its floor ring, outline and faint facets, the impact's last frame without its glint) drawn over a warded creature by the creatures layer as light (not dimmed by the night), at `ISO_WARD_SHELL_ALPHA` 0.55 / 0.8 stepping with the shimmer's frame, 0.55 still with Reduced motion. It starts once the ward's cast and impact frames less the last have played since the creature was seen becoming warded (so the closing dome is not spoiled), at once for a creature first seen warded, and ends with the ward. The `ward_cyan` shimmer stays as it was (that colour is dark: it is a glyph background).
- **The glance.** `fx:ward/glance`, three frames, two drawn facings: the dome lit, a cyan glow and white star where it was struck, on the side toward the striker (the defender's `DamageDealt.attackerId`; +u with none), light running along the shell both ways, sparks off it. The effects layer hears `DamageDealt` of amount 0 and plays it on a defender under a `ward` effect; a spell bolt whose target glanced plays no impact. Any 0 hit on a warded creature glances, armour's share included: the ward was part of what held.
- **The attack flash.** The red attack flash (the first attack of a pair) is not drawn on a warded creature for the second after its glance, so a held hit does not read as a hurt. The scene's flash and glyph mode are unchanged.
