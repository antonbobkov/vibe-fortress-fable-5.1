# T-1607 — A stray bolt at a bear makes the squads kill the caravan

**Source:** [play-test 40](../../reports/audits/2026-12-24-playtest-40.md), finding 1 · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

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
