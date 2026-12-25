# T-NEW — Small things other tasks saw and left, 12-25

**Source:** [T-1611](../archive/tasks/T-1611-masterwork-wish-misses-what-is-used.md), [T-1605](../archive/tasks/T-1605-sleepwalking-animals.md), [T-1606](../archive/tasks/T-1606-two-hunters-down.md), [T-1607](../archive/tasks/T-1607-stray-bolt-kills-a-caravan.md), [T-1574](../archive/tasks/T-1574-monster-measurements.md) · **Severity:** low · **Size:** M · **Needs:** nothing · **Status:** open

## What to do

1. The Thane wishes for a featherbed, the hall makes the feather bedding, and a hauler lays it on another dwarf's bed. While the wish stands it goes to the Thane's bed.
2. A trade session can be opened with a merchant who lies unconscious. It cannot: another merchant trades in his place, or the panel says why.
3. A soldier carried under the roof of the hearth hall for want of a bed reads "Carried to the hospital". And no test covers one for whom no roofed tile can be reached.
4. Creature names with a people in them in lower case, such as "hillfolk bandit".
5. The embark site lists the badger among "Dangerous animals": the list says what is true for every animal on it.

## Done when

A test for each change of behaviour; world hashes and goldens checked, and re-recorded only for these.

## Decision

- **1, the featherbed.** While the wish stands and is not met, the Thane's own bed is filled before any other, with feather pieces alone. A feather piece that only waits to be carried to another bed is called off for it. The feathers take the place of what the bed held, which drops on its tile: before, a bed with other bedding had to be emptied by hand, and the haulers could bring the same pieces back. A feather piece already in a hauler's hands goes on to where it was going, and beds already made up are not robbed.
- **2, the merchants.** One rule for all the ways in: the session is with a merchant who is awake. With none awake the request is remembered as one sent ahead of the caravan is (`tradeAsked`), and the trader goes when one wakes; an open session whose merchant falls goes to another, or closes and is asked for again. A refusal would have made the player ask again each hour. A caravan that leaves while its merchants still lie there says nothing of the request: the line at the depot has said it all along.
- **3, the roof.** "Carried to the hearth hall", beside "Going to the hearth hall" of one who walks. The Care line spoke of a hospital bed in one case, a foe by the place he is carried to, and is put right too. One for whom no roof can be reached did lie where he is; the test is new, the rule is not changed.
- **4, the names.** Two in the content have a people in them: "Hillfolk bandit", now with its capital, and "Wildwood bearer", which had it. Many lines wrote every creature's name in lower case, so the capital was lost there; they write it as the content does. A capital was also the sign of a proper name, so a bearer's body read "corpse of Wildwood bearer": a kind is a kind now, "Wildwood bearer corpse".
- **5, the badger is not dangerous** by the game's own rule (08 § Registrations): it arrives as a note and is not in the Threats panel, being a small animal that only bites who comes within its ground. `balance.md` has it kill nobody where there is a medic with cloth, and T-1574 names no death by one. The site now asks the same rule as the log and the Threats panel, so the two cannot differ: of the animals listed in any biome the badger alone moved, to "Other animals".
