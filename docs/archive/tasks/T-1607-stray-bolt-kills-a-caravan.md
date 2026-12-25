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
- **Left as it is.** A shooter holds its shot for its own side only (16 § Held shot), so dwarves still shoot past merchants, and a merchant can still die of it.

## Seen

`16-caravan-in-time`, an ice bear set down behind the caravan for six hours and both squads sent to kill it, three days, four starts. Before: the whole caravan killed each time, "lost", −100 and the ban. After: no fight, no ban, no goods of theirs; three to five of the seven died of stray bolts (standing −32 to −52) and the rest went home. That is a far harder test than play: with the bear left to walk as it does in the save, six starts gave no hit on the caravan before or after.
