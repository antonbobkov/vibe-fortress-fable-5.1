# T-1888 — A squad cut off from its post is told only in its own panel

**Closed:** 2026-12-30.

**Source:** [play-test 67](../../../reports/audits/2026-12-30-playtest-67.md), finding 3 · **Kind:** words · **Severity:** medium · **Size:** S · **Status:** done

Spring 4 of Year 6: with the new "Lock on alert" the hatch shut at the alarm, and two squads that had to pass it stayed on the wrong side for nine hours while three dwarves held the passage. The squad's panel says it well: "Out of reach behind the locked doors: the squad waits where it is until Calm [1] opens them." The log and the alerts say nothing, and in a fight nobody opens six panels.

**Proposal:** one alert for an alarm, when an active squad's post lies behind doors that locked on the alert: "The Cold Bolts and The Iron Shields cannot get to their posts: the south hatch is locked. [m] [1] opens it." Once for each alarm, however many squads.

**Check:** a test: two squads, a post beyond a hatch that locks on alert, the alarm; one line that names both. In play: `s26-sp4-breach`.

## Picked

As proposed, by the orchestrator (2026-12-30).

## Progress

Done on `t-fight-words` (2026-12-30).

- One alert for an alarm: "The Iron Shields and The Mountain Guard cannot get to their posts: the east hatch is locked. [m] [1] opens it." A squad cut off later joins the same line. Asked as a door locks and each game hour (`src/ui/post-cut-off.ts`). It does not stop the game unless the player lets alerts do so.
- Found in play: a squad on Hold with a kill order still standing keeps its post, but its panel took it for a squad on its way to the kill and said nothing of the locked door. Panel and alert now go by the order the squad carries out.
- Played on a copy of `s26-sp4-breach`, with two squads posted under the hatch.
