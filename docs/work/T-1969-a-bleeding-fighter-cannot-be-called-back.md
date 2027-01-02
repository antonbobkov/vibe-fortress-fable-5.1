# T-1969 — A soldier who bleeds to death in a fight cannot be called back

**Source:** [play-test 78](../../reports/audits/2027-01-02-playtest-78.md), fault 1 · **Kind:** rule, or words · **Severity:** medium to high: two soldiers died so, one of them in the main game · **Size:** M · **Needs:** nothing · **Status:** open

The alert of T-1948 says: "Dagr Thunderhammer will bleed to death in 6 hours, and is still fighting. [End] goes there, [m] calls the squad back." There is time enough to save him. But nothing in [m] takes him out of the fight.

**Seen, main game** (save `10-au20-h12-dagr-bleeding`, Hearth): hold and a station below the stair, then Off. Two hours later he stood where he had stood, lost an arm, and died at the third hour.

**Seen, side copies** (save `36-sp17-h12-y3-picklock-ran`): Calm, all squads on pursue with a kill order on the captain. At hour 17 "Knud Elkfist will bleed to death in 3 hours, and is still fighting". Three tries from there:

| What I did | What the panel said | What he did |
| --- | --- | --- |
| Off | "Mode: off", "Now: 4 fighting" | fought on at (51,60,z29), lost a limb in the first hour |
| Kill order cancelled, hold | "hold: keep the post", "Now: 4 fighting" | the same |
| Kill order cancelled, hold, station at (50,62,z27) | "Now: 4 fighting" | the same |

What I think is the cause: whoever has a foe beside him keeps him as his target, whatever his squad is told. I have not proved it in the code.

## To do

One of the two, whichever plays better:

1. A soldier whose wound kills him before help comes leaves the fight when his squad is called back (Off, or hold with a post elsewhere), at the cost of the blows that whoever turns his back takes.
2. If nobody is to leave a fight, the alert names what does help: a second squad sent to him.

## Done when

From the save, one action named by the alert brings Knud away from his foe, or the alert names none; a unit test.
