# T-853 — Three look-panel slips met while taking screenshots

**Closed:** 2026-11-30, in 861ce4e5.

**Source:** the daily email's screenshots of 2026-11-30 (T-837, T-834, T-823 scenes) · **Size:** S · **Needs:** — · **Status:** open

## Why

Making the day's screenshots turned up three things the Look panel says wrong:

- **The charge line is cut off.** T-837's "A charge of 2 kegs; the fuse is lit." is 37 characters, one more than the 36-column sidebar, so it shows as "...; the fuse is »" and the player never reads "lit". "...the fuse waits for the zone to clear." is cut too.
- **A Gloam corpse is a "skull corpse".** The corpse's name is taken from the wrong field (a glyph or body-part word rather than the species' name).
- **A picklock at work reads "Approaching".** The picklock picking the lock (the Threats panel says 25% picked) and the raid members loitering behind a gate both show `Activity: Approaching`.

## What to do

- Wrap the charge line, or shorten it ("2 kegs; fuse lit" / "2 kegs; fuse waits"), so it fits 36 columns. A unit test at the sidebar's width.
- Name a creature's corpse after its species ("gloam warrior corpse"); find where the name comes from, check what the spec says, and check the other species' corpses too.
- Give the breakers' work and the loiter their own activity words ("Picking the lock", "Ramming the gate", "Digging a tunnel", "Waiting"), in strings.
- Display only: no timeline can move, so no sweep. Render or UI unit tests as fit.
