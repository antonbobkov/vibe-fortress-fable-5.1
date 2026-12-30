# T-1872 — A long fight outside at Calm does not say how to send help

**Closed:** 2026-12-29.

**Source:** [play-test 64](../../../reports/audits/2026-12-29-playtest-64.md) · **Kind:** missing words · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** done

In Summer of Year 4 the Thane fought a crocodile by the trade depot, alone, for ten hours, and died. The log said eighteen times that he was fighting it. Seventeen soldiers were on Train at the time and none came. Set to Active with a kill order, two of them ended it in half an hour.

The rule is known and good: a squad on Train comes to a fight within `DRILL_COMRADE_TILES` (16) steps of its barracks, and a soldier on his station shift comes to a foe near his post (16 § Squads, *From the drill*). In Spring of Year 5, with the stations moved up to the yard, the same squads dealt with two crocodiles by themselves. But nothing in the game told the player that the place of the station decided it.

An ambush does say what to do: "The alert is Calm: [m] [3] sends the civilians to shelter, Active [v] wakes the squads". A fight with an animal says nothing.

**Way to mend it:** when one of the hall who is no soldier has been fighting alone for an hour at Calm and a squad on Train is out of reach, add it to the fight's line, once a fight: "The squads are at their drill, too far off to come: [m], Active [v]." The Station line of a squad on Train could say what it guards: "On Train they come to a fight near here."

**Check:** a unit test of the line, and none when a soldier is there or on the way. Saves: `out/t-playtest-64-saves/s16-su7.deepholm` and `s17-su10-croc.deepholm`.

## What was done (2026-12-29)

- The fight's line says it once the fight is an hour old, and is told anew that one time: "Gerd Thunderdelve is fighting a crocodile. The squads are at their drill, too far off to come by themselves: [m] [S-k] sends one to the kill." With all squads off: "No squad is on duty: …". With every squad on Hold: "Every squad is on Hold: [m] [i] lets one go, and [S-k] sends it to the kill." Nothing with a soldier in the fight or on the way, with a kill order given, under a raised alert, in a cavern, or in a hall with no squad at home.
- The advice is the kill order and not Active: an active squad comes by itself only from within 30 tiles, a kill order sends it from anywhere.
- "Eighteen times" was one line of the log, which takes the time of its latest blow: the log saved in `s17` holds it once. A unit test holds that ten hours of a fight are one line, told twice.
- Not done: the Station line of a squad on Train ("On Train they come to a fight near here"). The military panel was not touched.
- Seen on the save `s16-su7`: the line comes 53 ticks into the fight. A kill order then to the three squads at their drill brings them about 80 ticks later, and the crocodile dies 519 ticks sooner; Gerd Thunderdelve, who had bled for an hour, dies all the same. The same order to the squad on Hold brings nobody, which is why Hold has words of its own.
