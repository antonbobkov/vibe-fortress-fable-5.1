# T-1230 — Four Benches: the embark screen says what the party brings

**Closed:** 2026-12-15, in a22a4282.

**Source:** [T-1227-four-benches-embark](T-1227-four-benches-embark.md); the Four Benches design's [spec changes](../../../reports/designs/2026-12-14-four-benches-spec-changes.html), § 02 Embark and loadout, Player-facing · **Size:** S · **Status:** open

## Why

With studies on, a dwarf who has a workshop's craft at level 5 brings that workshop (12 § Studies, Brought). The embark screen does not say so, so a player cannot see that a crafter at 5 is worth a miner, and the Balanced party (which brings nothing) gives no hint that the rule exists. T-1227 turned studies on for new games at the arrival but left the embark screen as it was.

## What to do

As the design's 02 § Player-facing says, with its strings (`ui.embark.brings`, `ui.embark.party_brings`, `ui.embark.would_bring`):

- beside a skill bar at `CRAFT_KNOWN_LEVEL` or more that brings a workshop, "brings the <workshop>" (12's reader `bringsOf`);
- on the Dwarves tab, "The party brings" and the workshops;
- in the Presets menu, what each preset brings (Miner's Guild the wood furnace, the smelter and the mechanic's; Warband the forge; Balanced and Farmstead nothing).

Only while new games study (`STUDIES_AT_EMBARK`), and not in testing mode.

## Tests

UI unit tests of the three places; the e2e embark-custom spec raises a skill to 5 and sees the line.

## Decision

- **The switch reaches the screen through its host** (`EmbarkHost.studies`): the app passes `STUDIES_AT_EMBARK`; a test build may set it, and the new game's studies with it, by `?studies=on` or `?studies=off`, so the e2e and the screenshots see the screen with studies on while the switch is still off on master.
- **Strings take a list** (`{workshops}`, not the design's `{workshop}`): smelting brings two. "the smelter and the wood furnace", named in the buildings table's order everywhere (skill row, party section, presets).
- **Below "The party brings"**, "nothing more" when it brings none, then "Every hall can build the carpenter's workshop, kitchen, mason's workshop and still." (the workshop types no study opens), one line at 1920 × 1080.
- **The presets menu** gives a bringing preset a second row (the dropdown's option `note`, with the workshops' pictures in graphics mode).
- **Found:** a brought workshop is known only from the first tick (12 hears `Embarked` then), not on the paused arrival: [T-1231-brought-at-arrival](../../work/T-1231-brought-at-arrival.md).
