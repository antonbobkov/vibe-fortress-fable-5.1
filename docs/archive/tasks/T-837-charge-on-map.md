# T-837 — Show packed charges and their fuse on the map

**Closed:** 2026-11-30, in b0572941.

**Source:** [T-829](T-829-powder-blast-core.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-829 built the blast designation and the charge's fuse (03 § Blasting). Before the packing the designation tints the face (`des_remove`), and the blast tool shows the cube and the fuse zone's ring under the pointer. Once a miner has packed the kegs, the designation is gone and nothing on the map says a charge is there or where its zone runs: the player learns of it from the log lines `announce.charge_packed` and `announce.fuse_lit`. A packed charge whose fuse waits for a dwarf who cannot walk out (03: the fuse waits) looks like nothing at all.

## What to do

- Draw a packed charge's face as the keg (`δ`, `charcoal_gray`) on its tile, from 03's `terrain.charges()`, and, while the designate panel is open or the charge's tile is looked at, its fuse zone (`terrain.fuseZoneAt`) as the blast tool's ring (`∙`).
- The look panel names it: "A charge of 2 kegs; the fuse waits for the zone to clear." or "… the fuse is lit." (`litAt`).
- Say in 23 § Compositor and 24 § Inspection. Render golden for the new cell.

## Follow-ups

- [T-851](../../work/T-851-burst-rune-glyph.md): a burst rune charge (and a rune on a floor) draws `?`, since its glyph is not in the map's glyph set.
