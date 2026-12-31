# T-1889 — A fight stops the game again and again with nothing left to order

**Source:** [play-test 67](../../reports/audits/2026-12-30-playtest-67.md), finding 4 · **Kind:** interface · **Severity:** medium · **Size:** S to M · **Status:** open

Two cases, both seen several times in Years 5 and 6.

1. **Below.** "A cave crawler is fighting Ulrik Ashstone in cavern 1" stops the game. A guard stands there, on my order, for just this. Up to eight stops in three hours of game time.
2. **Under the Hearth alert.** Each wounded dwarf shut outside stops the game once more, though the only order left has been weighed and refused.

**Proposal:** a fight stops the game when it begins and when one of ours dies in it. What happens between goes to the log. A fight of guards at their post does not stop it at all unless one of them falls.

**Check:** count the stops in `s23-wi15-Y5-after-feast` and the days after it, before and after.
