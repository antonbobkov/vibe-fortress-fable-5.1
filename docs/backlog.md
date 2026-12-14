# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-1051 | [The frames after a turn, a level change or a light step within 8 ms, with margin for a hauled item](work/T-1051-iso-new-view-frames.md) | [T-968](archive/tasks/T-968-iso-frame-budget.md) | — | open |
| T-1115 | [Measure the graphical frame at zoom 1 over a big fortress](work/T-1115-gfx-frame-at-zoom-1.md) | [src](../reports/audits/2026-12-10-graphics-playtest-4.md) | — | open |
| T-1161 | [The reference fortress's new day and hours still take 20 to 50 ms a tick at 4×](work/T-1161-reference-new-day-tick.md) | [src](archive/tasks/T-1154-full-stockpiles-return-hitch.md) | — | open |
| T-1162 | [With a tool panel open, the camera bar, gauge and minimap sit mid-map, where the tool's clicks go](work/T-1162-gfx-map-widgets-beside-tool-panel.md) | [src](../reports/audits/2026-12-13-playtest-8.md) | — | open |
| T-1165 | [At 4× one routine sound plays once or twice a second: the hearth slurps, the halls creak](work/T-1165-routine-sounds-at-speed.md) | [src](../reports/audits/2026-12-13-playtest-9.md) | — | open |
| T-1166 | [Music plays under half the time in a running fortress](work/T-1166-music-silence-share.md) | [src](../reports/audits/2026-12-13-playtest-9.md) | — | open |
| T-1168 | [Over two years a dwarf spends more of its day walking to its bed, food and the hearth than using them](work/T-1168-walks-to-needs-pacing.md) | [src](../reports/audits/2026-12-13-playtest-9.md) | — | open |
| T-1169 | [After Add order from a workshop, the game drops from the workshop's cards to the plain Orders list](work/T-1169-gui-add-order-lands-on-plain-orders-list.md) | [src](../reports/audits/2026-12-13-ui-sweep.md) | — | open |
| T-1187 | [The reference fortress's carpet of goods lies mostly off its stockpiles, so the darker stockpile goods barely show there](work/T-1187-gfx-goods-off-stockpiles-not-darker.md) | [src](archive/tasks/T-1182-gfx-dwarves-lost-in-stockpiles.md) | — | open |
| T-1192 | [The farm screen marks crops that cannot grow there](work/T-1192-farm-crops-that-cannot-grow.md) | owner 2026-12-14 | — | open |
| T-1193 | [The main screen shows how much food, drink, wood and other key stock is left](work/T-1193-hud-stock-summary.md) | owner 2026-12-14 | — | open |
| T-1194 | [A hill above the view's level is one blank grey slab: by day a car park, by night a black hole again](work/T-1194-gfx-hill-cut-blank-slab.md) | [play-test 11](../reports/audits/2026-12-14-playtest-11.md) | — | open |
| T-1195 | [After rain every tree and shrub stands on a bright dry diamond in a dark wet meadow](work/T-1195-gfx-dry-diamonds-under-plants.md) | [play-test 11](../reports/audits/2026-12-14-playtest-11.md) | — | open |
| T-1196 | [A fire's light falls on the cut rock round its hall: warm smudges on solid stone](work/T-1196-gfx-fire-light-on-rock-cut.md) | [play-test 11](../reports/audits/2026-12-14-playtest-11.md) | — | open |
| T-1197 | [Continue after a reload opens the graphics view two or three tiles from where the game was saved](work/T-1197-gfx-continue-view-drifts.md) | [play-test 11](../reports/audits/2026-12-14-playtest-11.md) | — | open |
| T-1198 | [The puddles on wet grass read as brown dirt or blood, not water](work/T-1198-gfx-puddles-read-as-dirt.md) | [play-test 11](../reports/audits/2026-12-14-playtest-11.md) | — | open |
| T-1199 | [Stones dug from a hall lie on its floor as hollow black outlines](work/T-1199-gfx-stones-vanish-on-own-floor.md) | [play-test 11](../reports/audits/2026-12-14-playtest-11.md) | — | open |
| T-1200 | [A dwarf asleep behind the wagon shows through it as a blue-rimmed pill](work/T-1200-gfx-sleeper-silhouette-pill.md) | [play-test 11](../reports/audits/2026-12-14-playtest-11.md) | — | open |
| T-1201 | [The frame measurement's pairs favour their second side](work/T-1201-gfx-pair-second-side-bias.md) | [src](archive/tasks/T-1160-profiled-frame-pixels-off-by-one.md) | — | open |
| T-1202 | [The Node atlas build fails its budget on slow runners](work/T-1202-perf-atlas-build-budget-runner-noise.md) | [src](archive/tasks/T-1160-profiled-frame-pixels-off-by-one.md) | — | open |
| T-1203 | [The three-year script and the defence seeds still lay out their fortress at the old edge wagon site](work/T-1203-three-year-script-builds-round-wagon.md) | [src](archive/tasks/T-1191-wagon-site-near-centre.md) | — | open |
| T-1204 | [An open side panel can hide the wagon the view starts on](work/T-1204-panel-hides-centred-wagon.md) | [src](archive/tasks/T-1191-wagon-site-near-centre.md) | — | open |
| T-1205 | [A soldier stands two days at its post past its hold marks while a siege's archers stay in sight](work/T-1205-soldier-held-by-hostile-in-sight.md) | [src](archive/tasks/T-1178-shelter-holds-hunger-thirst.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
