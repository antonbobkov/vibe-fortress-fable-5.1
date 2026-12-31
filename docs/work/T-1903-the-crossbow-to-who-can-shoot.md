# T-1903 — One crossbow in the squad goes to whoever comes first, not to who can shoot

**Source:** [play-test 70](../../reports/audits/2026-12-31-playtest-70.md), cost 1 · **Kind:** rule · **Severity:** medium · **Size:** S · **Needs:** a paired sweep · **Status:** open

The Warband preset brings Torunn (Crossbow 5), Snorri (Axe 5), Palnir (Axe), two axes and one crossbow. Put in one squad with "ranged" on, Snorri took the crossbow and all 25 bolts, and Torunn an axe. The Military page then warned that Snorri is a green archer.

Each member looks for gear in turn (`combat/equipment.ts`), and the first takes the only launcher.

**Proposal.** In a ranged squad with fewer launchers than members, those with the highest skill in the launcher's class look first; ties by id as now. The rest take what the squad asks for otherwise.

The other half of that day is mended on the branch of play-test 70: Snorri's squad was set to blades, he gave the crossbow back, and kept the bolts for two weeks. They now go back with the crossbow.

**Check:** a squad of three from the Warband preset, ranged on: the crossbow and the bolts are with the dwarf who has the crossbow skill, whatever the order of the members.
