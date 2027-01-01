# T-1917 — The Hearth alert shuts the hatch and stops the hall

**Closed:** 2026-12-31.

**Source:** [play-test 72](../../../reports/audits/2026-12-31-playtest-72.md), finding 2 · **Kind:** rule and words · **Severity:** high · **Size:** S to M · **Needs:** the owner's pick · **Status:** done (ways 3 and 1; way 2 is the owner's) · **See also:** [T-1881](../../work/T-1881-one-hatch-holds-a-siege.md) (what the hatch is worth), [T-1749](../../work/T-1749-a-day-behind-the-door.md) (what to do meanwhile)

## What was seen

Winter 14 to 20 of Year 5: a siege of 64 over an iron hatch set to "Lock on alert". The Hearth alert locks the hatch, and it sends every civilian to the shelter. For six and a half days 65 dwarves did nothing: no brewing, no smithing, no digging, twenty levels below the nearest goblin. And no medicine: "Nobody takes it: the 23 dwarves with the medicine labor are in shelter under the Hearth alert ... It waits until the alert is lowered." Ivar Oakbeard died of an infected wound before it was over. The midwinter feast, called and cooked, went by.

Lowering the alert opens the hatch under the feet of 61 goblins. So the player waits.

There should be a way out, which I only thought of afterwards and did not try: set the hatch itself to Locked by hand, then lower the alert. The hall could then work under the siege as on any day. Nothing says so.

## To choose from

1. **Words.** When a siege has found no way in for some hours under the Hearth alert, and a door holds it: "The iron hatch holds them. Lock it by hand ([k], Locked) and lower the alert [m] [1], and the hall can work again below."
2. **The Hearth alert keeps people in, not idle.** Under it a civilian does any work that can be reached without leaving the shut-off part of the hall (behind the doors that the alert locked). Only what lies outside waits.
3. **Medicine at once:** whoever has the labor tends the wounded that can be reached from the shelter, under any alert. This alone would have saved Ivar.

**My pick: 3 and 1 now, 2 as the real answer.** The siege then stays a threat to what lies above, and the days under it are days of play.

## Check

`out/t-playtest-72-saves/stormcrown-y5-winter15-siege-waits.deepholm`, left alone: today Ivar Oakbeard and Steinar lie untended while the alert stands. After: both are tended within the day, and the siege goes home as before. `test/unit/threats` for who may work under the alert; the sweep for 2.

## What was done

**Played first.** The siege of `stormcrown-y5-winter15` for seven days, in four ways:

| Alert | Jobs done below | Went outdoors | Locks | The siege |
|---|---|---|---|---|
| Hearth, as it was | next to none | nobody | held | home after 4 1/2 days |
| Watch ([m] [2]) | the hall at work | nobody | held all week | the same |
| Doors and hatches locked by hand, then Calm | the hall at work | nobody | held all week | the same |
| Hearth, with way 3 | the wounded tended | nobody | held | the same |

So nothing has to be locked by hand. Watch has kept the locks of the Hearth alert all along (14 § Doors and hatches); only Calm opens them. What was said above, "lowering the alert opens the hatch", is true of Calm alone.

Two more sieges, with the advice taken the hour it was given:

| Save | Hearth to the end | Watch once it is said | Dead, either way |
|---|---|---|---|
| `siege-late-p4` (57 goblins, 7 days) | no job done while they stood there | 242 jobs in five days | none |
| `stormcrown-y5-winter14` (8 days) | 49 jobs | 165 jobs | 5, all before it was said |

Nobody opened a hatch, nobody walked out to the goblins, and nothing broke in while the hall worked. Each is one play of one save. In two hordes that did get at the hall the line never came.

**Way 3.** Whoever has the medicine labor tends the wounds of whoever can be reached under a roof, by a way that passes no outer door and comes near no foe, in any alert. Patients were always tended; the wounded on their feet were not, and that was the "Nobody takes it" line: it stood for Steinar Coaldelve. From `winter14`, Ivar Oakbeard, who died of infection, now lives. From `winter15` he still dies: he is infected already and there is no brightleaf in the hall. The same four saves played with the old rule and the new: the two hordes and `siege-late-p4` end alike to the last dwarf, `winter14` has 5 dead for 6.

**Way 1.** When every raid and siege on the map has found no way in for four hours, none is being made and every alert door is locked, the log says once: "The goblins find no way in. Set the alert to Watch [m] [2]: the doors stay locked, and everyone inside can work." Threats says it under the party for as long as it is so. Mood no longer sends the player to Calm then. The question before the alert is lowered says what becomes of the locks: "Watchful (the doors stay locked)", "Calm (the locked doors open)".

## For the owner: way 2

All work going on under the Hearth alert would make it the same as Watch behind shut doors. Watch is there already and is safe behind doors that hold. What is lost without way 2 is the first hours of a siege, before it is known that the doors hold, and then it is right that everybody sits still.

**My pick: leave it out.** Hearth stays "everybody inside, now"; Watch is "the doors are shut, go on". If players still sit out sieges in the next play-tests, the next step is a button in the alert line that sets Watch, not a new rule.
