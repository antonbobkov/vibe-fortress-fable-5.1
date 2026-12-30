# T-1872 — A long fight outside at Calm does not say how to send help

**Source:** [play-test 64](../../reports/audits/2026-12-29-playtest-64.md) · **Kind:** missing words · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

In Summer of Year 4 the Thane fought a crocodile by the trade depot, alone, for ten hours, and died. The log said eighteen times that he was fighting it. Seventeen soldiers were on Train at the time and none came. Set to Active with a kill order, two of them ended it in half an hour.

The rule is known and good: a squad on Train comes to a fight within `DRILL_COMRADE_TILES` (16) steps of its barracks, and a soldier on his station shift comes to a foe near his post (16 § Squads, *From the drill*). In Spring of Year 5, with the stations moved up to the yard, the same squads dealt with two crocodiles by themselves. But nothing in the game told the player that the place of the station decided it.

An ambush does say what to do: "The alert is Calm: [m] [3] sends the civilians to shelter, Active [v] wakes the squads". A fight with an animal says nothing.

**Way to mend it:** when one of the hall who is no soldier has been fighting alone for an hour at Calm and a squad on Train is out of reach, add it to the fight's line, once a fight: "The squads are at their drill, too far off to come: [m], Active [v]." The Station line of a squad on Train could say what it guards: "On Train they come to a fight near here."

**Check:** a unit test of the line, and none when a soldier is there or on the way. Saves: `out/t-playtest-64-saves/s16-su7.deepholm` and `s17-su10-croc.deepholm`.
