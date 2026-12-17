# T-1326 — A kill order sends an unarmed squad at a boar without a word

**Closed:** 2026-12-17, in 69a4a9408.

**Source:** play-test 23 (`reports/audits/2026-12-17-playtest-23.md`, finding 4) · **Size:** S · **Needs:** — · **Status:** open

## Why

Boars had killed two dwarves by Autumn 9. The empty Military panel says "A squad of three with iron spears and a kill order holds off boars." I made The Hearthguard from Orm, Gunnar and Baldr, set it Active and gave [S-k] kill on a sleeping boar. The panel did say "Armed 1 of 3 · unarmed: Gunnar O., Baldr R." and "No weapon in stock" (`reports/audits/2026-12-17-playtest-23/squad-unarmed.webp`). But the kill order was taken with no word about it.

Baldr ("Axe 3", unarmed: the only iron axe had been stolen by a thief two days before) went at the boar. The combat log: "A boar hits Baldr: 11 pierce. x6", "Baldr hits a boar: 5 blunt x2". He bled to death the same day, the third death in three days.

The panel's lines are correct, but they sit five rows below where the eye is when giving the order. The order is the moment to say it.

## What to do

- When a kill order is given and a squad member who would go has no weapon, the status line says: "2 of 3 in The Hearthguard are unarmed: a boar hits for 11. [Enter] send them anyway, [Esc] cancel". This uses the same confirm the game uses for other risky orders (`src/content/confirmations.json`).
- Or, with no confirm: unarmed members stay back from a kill order, and the order line says "Orders kill: a boar (Orm goes; 2 unarmed stay)".

The owner should pick one. The second is gentler and fits "Calm: everyone works".

## Spec

- `docs/02-systems/16-combat.md` § Squads (kill orders): who goes.
- `docs/04-implementation/ui-screens/panels.md` § Military: the order line or the confirm.

## Tests

- A unit test: a squad of three with one weapon, kill order on a boar. Either the confirm is raised, or only the armed member gets the attack job.

## Decision

The gentler rule, narrowed by the paired sweep: a kill order that calls an `off` squad from work (under the Calm alert) is for the armed. Its unarmed members (no weapon and no tool that serves as one, so a miner with a pick goes) stay at work while the armed go; with none armed, no one goes and the order stands. A squad already on duty (Train or Active, or any squad under a raised alert) takes its kill orders whole, unarmed members included, and the panel warns. Setting the target says who stays back ("2 unarmed members stay back from the kill (Gunnar O., Baldr R.).") or, for a squad on duty, "The Hearthguard is on duty, so its 2 unarmed members go for the kill too (...)"; the Military order line reads "kill: a boar (Orm O. goes; 2 unarmed stay)" or "kill: a boar (2 unarmed go too)". No refusal: the order is still the player's.

The first version held unarmed members back from every kill order. The three-year script hunts raiders and ambushers indoors with every squad, so unarmed soldiers stopped meeting them and civilians bled out in clusters: the paired sweep was +26 deaths (1.95 noises), its largest mover 5 to 32 deaths in one ambush. A raid is fought by everyone the squad has; only a call from work to a far target holds the unarmed back.

## Progress

Done on branch t-newplayer-fixes: src/systems/combat/squads.ts and index.ts, military panel, spec 16, panels.md, test/unit/combat/t1326-unarmed-kill.test.ts; t1297's kill test arms its soldier (an off squad at calm).
