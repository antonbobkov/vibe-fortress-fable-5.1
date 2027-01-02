# T-1969 — A soldier who bleeds to death in a fight cannot be called back

**Closed:** 2027-01-02.

**Source:** [play-test 78](../../../reports/audits/2027-01-02-playtest-78.md), fault 1 · **Kind:** rule, or words · **Severity:** medium to high: two soldiers died so, one of them in the main game · **Size:** M · **Needs:** nothing · **Status:** done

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

## Done

**Cause** (save `10-au20-h12-dagr-bleeding`). Under Hearth a squad on Off is on duty all the same, and a soldier keeps the foe he has for as long as he can strike him; hold and a post change nothing of that. A foe within reach also keeps a patient on duty. At Calm, Off makes him a civilian whom the next blow "catches", and he fights on as one.

**Now: way 1** (16 § Squads, Called back; `combat/called-back.ts`). Called back with Off, or with hold and a post elsewhere, a soldier who would bleed to death within 8 hours lets go of his foe and walks to his bed, or under the roof. The foes strike at his back. Nobody else leaves, and nobody without the call. The alert names the keys, only when he would go: "[m] [o] calls The Hearthguard back.", and `[m]` opens Military on his squad. While the alert is not Hearth it says "[m] [3] sounds the alarm, then [o] calls The Hearthguard back." The log says "Dagr Thunderhammer leaves the fight to get bandaged."

**Measured** on saved fights with a soldier bleeding to death in them (saves of earlier fight trials and play-tests, each fight played with and without the call, 4000 ticks; the first such soldier of each squad; 95% intervals over fights):

| | fights | of those found bleeding live, no call | with the call | all dead a fight, with the call against without |
| --- | --- | --- | --- | --- |
| Hearth, Off | 403 | 38 of 612 | 142 | +0.12 [-0.29, +0.52] |
| Hearth, hold and a post | 403 | 38 of 612 | 145 | -0.10 [-0.63, +0.40] |
| Calm, alarm and Off | 268 | 41 of 401 | 155 | -4.15 [-5.52, -2.81], mostly the alarm's doing, I think: not measured alone |
| Calm, Off alone | 719 | 115 of 1093 | 298 | +3.43 [+2.61, +4.27] |
| Calm, hold and a post | 719 | 115 of 1093 | 348 | +0.76 [+0.14, +1.40] |

So under Hearth the call saves the one who bleeds about one time in four instead of one in sixteen, and costs the hall nothing that can be seen in the count of the dead. In the fights forced on a hall (ambushes) Off cost it +0.61 [+0.04, +1.21]; over all kinds it evens out. At Calm, Off alone stands the whole squad down. It cost as much before this rule (+2.75 [+1.60, +3.98] over 268 fights; the rule's own share is +0.48 [-0.37, +1.35]). That is why the alert names the alarm first.

Fights nobody calls: the world hash is as before in 1036 of 1042 under Hearth, and in 394 of 394 at Calm. The six others are the longer reach of *Brought in*, below.

**Brought in from farther off.** While no foe is in his sight a soldier outside the locked doors is brought in, or let in, from any distance. In save `26-su17-y2-sally` Marr is let in from 31 steps; he still bleeds to death, later and indoors, before the bandage comes. Save `27-su18-y2-marr-outside` plays as before: his medic is already on the way, and then the rule leaves him to her. He dies.

Not reproduced: Knud's own fight (save 36) took another course when it was played again.

Tests: `test/unit/combat/called-back.test.ts`, `carry-in.test.ts`.
