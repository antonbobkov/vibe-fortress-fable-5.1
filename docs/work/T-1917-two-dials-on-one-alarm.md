# T-1917 — The Hearth alert shuts the hatch and stops the hall

**Source:** [play-test 72](../../reports/audits/2026-12-31-playtest-72.md), finding 2 · **Kind:** rule and words · **Severity:** high · **Size:** S to M · **Needs:** the owner's pick · **Status:** open · **See also:** [T-1881](T-1881-one-hatch-holds-a-siege.md) (what the hatch is worth), [T-1749](T-1749-a-day-behind-the-door.md) (what to do meanwhile)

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
