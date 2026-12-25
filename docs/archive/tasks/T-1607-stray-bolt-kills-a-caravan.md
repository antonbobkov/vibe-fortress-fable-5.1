# T-1607 — A stray bolt at a bear makes the squads kill the caravan

**Closed:** 2026-12-25.

**Source:** [play-test 40](../../../reports/audits/2026-12-24-playtest-40.md), finding 1 · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

On Autumn 18, Year 3, the Wildwood caravan stood at the depot and an ice bear was among the dwarves in the yard. Two squads shot at the bear. One bolt hit a merchant. From there:

- the guards fought back, and "2 dwarves are fighting an ice bear and 3 elves";
- the bear died within three hours, and Ivar Mossdelve went on shooting. By the fourth hour of the next day he had killed four guards and a merchant, with no order from me;
- "The Wildwood caravan has been lost." Nearly all its goods were ours: food went from 0 to 980 and drink from 18 to 959, for one barrel paid;
- the Wildwood did not come the next autumn.

The hall was dying of thirst, so it was the best thing that could have happened. That is the trouble: nobody chose it, and it paid better than any trade.

## Why

`20` § Movement, step 5, takes any hit on a member as an attack, unless it comes from the caravan's own. A dwarf's stray missile counts, so the guards take the archer as their target. A guard who strikes a dwarf is then a foe to the squads (`16`), and they do not stop.

## How to reproduce

Load `16-caravan-in-time` in `out/t-playtest-40-saves/`, set two squads to Active with a station at (60,43,z32), and play a day. The shots are chance, so it may take several tries; a test can aim at a bear with a merchant behind it.

## What to do

- A missile of the fortress's that was aimed at something else and hits a caravan's member is not an attack, as with the guards' own arrows. It is told: "Ivar's bolt went astray and hit a Wildwood merchant." A small loss of standing is fair.
- A squad does not go for a caravan's member unless the player orders the kill.
- Keep the way to rob a caravan on purpose, by a kill order, with its ban.

## Done when

A test shoots at a beast with a merchant in the line, the merchant is hit, and neither the guards nor the squads start a fight.

## Decision

- **The event says whom it was meant for.** `AttackResolved` of a missile that hits another carries `aimedAt` (16 § Ranged resolution). One rule reads it, `wentAstray`: between two of the hall or its guests it is a mishap, and nobody strikes back.
- **Told and priced.** "Ivar's bolt went astray and hit a Wildwood merchant."; −2 standing once a visit. A member who dies of one costs −10 and no ban; a merchant's death so sends the caravan home with all its goods, so a mishap never pays.
- **Aimed at one of the caravan it is an attack**, whichever member it hits. A kill order robs it as before: guards fight, −50, the ban, the goods.
- **Squads.** A soldier on duty lets go of a caravan's member its squad has no kill order for, unless that one goes for the squad.
- **The other ways to hit a friend by mistake.** Mended by the same rule: a Firebloom that catches a guest; a guard's or a comrade's stray arrow into a soldier off duty, who fought back at the shooter; a stray into the hall's own musk oxen, whose ring charged the shooter. No war, left as they are: a blast (it has no attacker, and blames nobody); the fire and extra damage of an enchanted bolt; a trap, which springs on guests only when it is set to spring on all: the caravan then leaves and a death is blamed on the hall with the ban, but a trap is no foe to fight.
- **Holding fire for guests:** below; it was left out at first.

## Seen

`16-caravan-in-time`, an ice bear set down behind the caravan for six hours and both squads sent to kill it, three days, four starts. Before: the whole caravan killed each time, "lost", −100 and the ban. After: no fight, and no goods of theirs; three to five of the caravan's 28 (21 of them beasts) died of stray bolts and the rest went home. Standing fell to between −32 and −52, and at −50 a people stops coming, so one start in four ended in a ban all the same. That is a far harder test than play: with the bear left to walk as it does in the save, six starts gave no hit on the caravan before or after.

## Added after: dwarves hold their fire for guests

- **The same rule as for their own** (16 § Ranged resolution, Guests): no shot with one of a caravan on the line before the target or two tiles past it; another target or a step aside if there is one; and the careless shoot anyway now and then. Newcomers on the way in and the hall's tame animals were covered already, as fortress creatures.
- **A raider behind guests is not safe for long.** A shooter that has waited 50 ticks (an hour) for guests alone sends one shot at a raider, then waits again. A beast gets that shot only when it stands beside the one it is after. The first build let it through at any beast that had a target, and every stray left in the bear replay came from that.
- **A kill order on the caravan ends it**, and so does holding one of them as a target.
- **Not changed:** Firebloom, traps, engines, and the caravan's own guards, who hold for their own only.
- **Wording:** the creature's name is now "Wildwood bearer".

Measured from `16-caravan-in-time`, before (the rule above only) and after:

| | Before | After |
|---|---|---|
| Bear set down behind the caravan, 4 starts: dead of strays | 3, 3, 5, 4 | none |
| Standing | −32, −32, −52, −42 | 0 each time |
| Ticks the bear lived | 211 to 229 | 363 to 718 |
| Dwarves hurt | 1 | none |
| Ten raiders set down beyond the depot, 12 starts: caravan dead | 73, 54 of them by dwarves | 20, 10 of them by dwarves |
| Starts that ended in a ban by standing | 5 | none |
| Dwarves dead, hurt | 5, 12 | 3, 13 |
| Raiders dead (the rest fled) | 89 | 90 |
| Ticks to the last raider's death, mean | 482 | 579 |

The limit of 50 ticks never came into play in those fights: 150 and no limit gave the same outcome in every start. It is there for a raider who stands still among guests, as in the unit test.
