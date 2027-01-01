# T-1905 — A door set to Lock on alert stands open when an ambush springs, and nothing says so

**Closed:** 2026-12-31.

**Source:** [play-test 70](../../../reports/audits/2026-12-31-playtest-70.md), cost 3 · **Kind:** line, or rule · **Severity:** medium · **Size:** S · **Needs:** decided by the orchestrator 2026-12-31 · **Status:** done

The help page, the hint and the door's own panel all say: set the door to Lock on alert. Against a raid that is right, for a raid is seen a day before. An ambush gives no warning, so the alert is Calm and the door is only a door, which goblins open. In both ambushes of Year 2 an archer stood in the doorway in the same second as the notice, and a door that somebody stands in does not shut.

**Ways:**

1. **Say it on the notice** (my pick): "An ambush has been sprung ... The front door is open." Then the player knows what [m] [3] can and cannot do.
2. **Say it on the door:** under Lock on alert, "Open until you raise the alert. An ambush gives no warning: a second door behind it, or a guard inside, is for that."
3. Leave it, as the price of a hall with one door.

**Check:** `out/t-playtest-70-saves/stormcrown-y2-autumn25-ambush.deepholm`.

## Decided and done (2026-12-31)

The orchestrator decided: way 1. The notice of an ambush says "The front door is open." before what the alert does, while the first door on the raiders' way in is set to Lock on alert and not locked (`threats.openFrontDoor()`; 18 § Player-facing behavior). It says nothing with the door locked, with a door in another mode, or with a nearer way in that has no such door.

**Checked** in the browser on `stormcrown-y2-spring2`, played on to the ambush of Spring 10: "An ambush has been sprung on Torfi Boarfoot at Stockpile #1, (42,61,z31)! The front door is open. The alert is Calm: ...". On the notice's one row the end of the advice is cut, as a long notice was before; the row keeps the button that sounds the alarm.
