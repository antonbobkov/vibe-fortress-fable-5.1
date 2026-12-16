# Backlog

Every open item, and nothing else. A row is added when an item is accepted and deleted in the commit that closes it; git is the history. How to pick up, work and close an item is in [`process/agent-workflow.md`](process/agent-workflow.md).

- **Id.** New items take the next free `T-1nn`. The older ids below (`U-`, `F-`, `C-`, `B-`) keep theirs until they close; nothing new gets one.
- **Source.** The audit, report or plan that produced the item. An item without a source is not accepted.
- **Needs.** Items that must be closed first. "—" means it can start now.
- **Status.** `open`, `in progress (who or which branch)`, or `blocked (why)`.

**Who has what (2026-10-11).** The cloud agent ([`../agents/cloud-agent.md`](../agents/cloud-agent.md)) stopped on 2026-10-11 after closing T-111, T-196, T-144, T-197, T-198, T-199 and T-212; its log is [`../reports/cloud-agent-log.md`](../reports/cloud-agent-log.md). Everything open is the local orchestrator's again.

| Id | Title | Source | Needs | Status |
|---|---|---|---|---|
| T-1257 | [Decide: a planting job takes one seed, not the whole stack](work/T-1257-plant-job-one-seed.md) | [src](archive/tasks/T-1252-plot-scan-counts-reserved-seeds-twice.md) | — | open |
| T-1259 | [Cavern monsters never move, and a dig beside them stays "threatened" forever](work/T-1259-cavern-monsters-stand-still.md) | [play-test 17](../reports/audits/2026-12-16-playtest-17.md) | — | open |
| T-1262 | [A full tomb says nothing, and the dead wait for a month](work/T-1262-full-tomb-says-nothing.md) | [play-test 19](../reports/audits/2026-12-16-playtest-19.md) | — | open |
| T-1263 | [Mood's Helps lines miss the real cause: the Hearth alert and the stench](work/T-1263-mood-helps-miss-alert-and-stench.md) | [play-test 19](../reports/audits/2026-12-16-playtest-19.md) | — | open |
| T-1264 | [In a grown hall everyone is friends with everyone](work/T-1264-everyone-is-friends.md) | [play-test 19](../reports/audits/2026-12-16-playtest-19.md) | — | open |
| T-1265 | [Stocks reopens on the last row, so `f` forbids the wrong thing](work/T-1265-stocks-reopens-on-last-row.md) | [play-test 19](../reports/audits/2026-12-16-playtest-19.md) | — | open |
| T-1266 | [The pet and burial lines name nobody](work/T-1266-pet-and-burial-lines-unnamed.md) | [play-test 19](../reports/audits/2026-12-16-playtest-19.md) | — | open |
| T-1267 | [A hunt says "brought down" when the prey only fled off the map](work/T-1267-hunt-kill-when-prey-leaves.md) | [play-test 18](../reports/audits/2026-12-16-playtest-18.md) | — | open |
| T-1268 | [A channel dug from a ramp in a pit drops its digger: the Thane fell five levels into the cavern lake and drowned](work/T-1268-channel-drops-digger-from-ramp.md) | [play-test 18](../reports/audits/2026-12-16-playtest-18.md) | — | open |
| T-1269 | [A body no one can reach waits for burial for ever; the alert says only "coffins are free"](work/T-1269-burial-blocked-by-unreachable-body.md) | [play-test 18](../reports/audits/2026-12-16-playtest-18.md) | — | open |
| T-1270 | [A keep-in-stock brew order brews the hall's last food](work/T-1270-brew-order-eats-last-food.md) | [play-test 18](../reports/audits/2026-12-16-playtest-18.md) | — | open |
| T-1271 | [Wild yaks and reindeer cannot be marked for hunting: "Refused: no such species"](work/T-1271-hunt-toggle-refused-for-wild-herds.md) | [play-test 18](../reports/audits/2026-12-16-playtest-18.md) | — | open |
| T-1272 | [Tundra animals freeze on their own tundra: yaks and a snow leopard lie unconscious under a stack of "light frost"](work/T-1272-tundra-animals-freeze.md) | [play-test 18](../reports/audits/2026-12-16-playtest-18.md) | — | open |
| T-1273 | [Glyph mode at a snowy surface runs at 33 ms a frame, even paused](work/T-1273-glyph-surface-frames.md) | [play-test 18](../reports/audits/2026-12-16-playtest-18.md) | — | open |

The latest balance evidence is in [balance-status.md](balance-status.md). Walking speed is ×1.5 since T-140's measurement. Of B-008 to B-012, read against T-145's peril-0 sweep (2026-10-17): B-009, B-011 and B-012 are closed; B-008 (year-1 wealth above the model) is T-380 and B-010 (raid sizes at peril 2) is T-381. Their older measurement journal is in the [decision archive](archive/decisions-archive.md).
