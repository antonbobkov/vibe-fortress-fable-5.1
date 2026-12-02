# T-842: the army against the raid it draws

**Task:** T-842 · **Date:** 2026-11-29 · **Code:** master `58dee237` (base); branch `t842-army-vs-raid` · **Source:** [the T-842 work file](../../docs/archive/tasks/T-842-army-against-the-raid-it-draws.md), the owner's question of 2026-11-29; the ram arenas of T-822 and T-839

## The question

A fortress that grows rich draws larger raids and sieges (18 § Renown, § Schedule peril). Can a fortress that puts 15 to 20% of its dwarves into trained, steel-armed squads, with marksdwarves at the gate, drive off the raid and the siege of its tier with few losses? And is a fortress of the same wealth with no army hurt?

## The arena

`test/perf/t842_army_arena.test.ts` (`T842_ARENA=1`; 24 trials a variant; every trial is in [the data](../data/2026-11-29-t842-army-arena.jsonl)).

- **The fortress:** 80 dwarves and 88,000 marks, so renown is 60. That is the renown at which a peril-2 fortress first reads peril 3's rows; T-802's fortress reached it on day 557. It is a yard closed by a ring of rock on the flat test map, with the hearth and ten civilians who stand for the rest of the fortress. The gatehouse is a corridor three wide and four deep let into the north wall, with an iron gate at its inner end, locked. Ten iron bars lie outside the mouth: the stock a raid can loot.
- **The gatehouse comes in two forms.** In `slits`, the corridor's own side walls are fortifications, so a raider in the corridor stands beside them. In `gallery`, the slits stand back across a ditch one tile wide, so no raider can stand beside them.
- **The threats** are built by the threats system's own composition and gear (`calculatePartyComposition`, `calculateGearTier`). All members arrive at once at the north edge.

| Threat | Rows read | Members | Gear (skill) |
|---|---|---|---|
| `p2-raid` | peril 3 (stepped), Year 5 | 20 + captain + hexer = 22 | bronze (6); captain iron (10) |
| `p2-siege` | peril 3 (stepped), Year 5 | 32 + 2 captains + 6 trollkin (2 with the ram) + 2 hexers = 42 | iron (8); captains steel (12) |
| `p4-raid` | peril 4, Year 3 | 24 + captain + hexer = 26 | iron (8); captain steel (12) |
| `p4-siege` | peril 4, Year 3 | 40 + 3 captains + 8 trollkin (2 with the ram) + 2 hexers = 53 | steel (10); captains steel (12) |

- **The armies.**
  - `none`: the locked gate alone.
  - `spears3`: the sweep's squad, three Novices (2) with iron spears and iron mail shirts.
  - `iron12` and `steel12`: twelve soldiers (15%) in two squads of six. They are Proficient (10) in axe, shield, dodge and armour, and carry an axe, a shield, a helm, a mail shirt and greaves of the metal.
  - `+marks`: four Proficient marksdwarves (20% with the twelve), one to a squad, each at a slit. They wear helm, mail and greaves and carry a crossbow and 40 bolts, all of the army's metal.
  - `steel10+6marks`: sixteen in all, ten of them melee.
  - `@14`: the same army at Adept.
- **Training time:** [T-606](2026-11-18-t606-training-pace.md) measured it in the three-year fortress. Drill makes a soldier Proficient in about 84 days at the pooled pace (median 53). Past Proficient a session gives half, about 22 xp a day, so Talented (12) takes about 66 more days and Adept (14) about 144 more. A renown-60 army raised in Year 2 or 3 is Proficient to Adept by Year 5.
- **Posts.**
  - `mouth`: the melee squads stand at the gatehouse mouth, outside the locked gate, and go out to meet the party, as soldiers on `pursue` do.
  - `gate`: they stand in the yard behind the gate.
  - The marksdwarves always stand at their slits.
- **Counted:**
  - The party **broke** if it left before its loiter time ran out, on its morale or its losses (18 § Morale). This is counted with or without loot.
  - **Loot**: the units its members carried off.
  - The dwarves dead a day after the party is gone, with no medic, and how many of them died after the party broke.
  - Raiders killed.
  - Whether the gate broke and whether the ram was dropped.
- Needs are held at zero: the arena measures the fight, not the larder. The first run did not record `broken`, so its "broke" column counts the raids that ended `repelled` or `wiped`.

## Before: no cover, the slits gatehouse

| Threat | Army, post | Broke | Fortress dead a fight (soldiers + marks + civilians) | Raiders killed | Loot | Gate broken |
|---|---|---|---|---|---|---|
| p2-raid | none | 0 | 0 | 0 of 22 | 10 | 0 |
| | spears3, mouth | 0 | 3.00 (all three) | 2.2 | 19.8 | 0 |
| | iron12, mouth | 24 | 1.46 | 4.0 | 0 | 0 |
| | steel12, mouth | 24 | **0.71** | 3.4 | 0 | 0 |
| p4-raid | none | 0 | 0 | 0 of 26 | 10 | 0 |
| | spears3, mouth | 0 | 3.00 | 0.9 | 21.1 | 0 |
| | iron12, mouth | 13 | 9.17 | 10.3 | 7.3 | 0 |
| | steel12, mouth | 24 | **4.00** | 7.5 | 0 | 0 |
| p2-siege | none | 0 | 10.00 (every civilian) | 1.1 of 42 | 40.6 | 24 |
| | spears3, mouth | 0 | 13.00 | 1.3 | 40.7 | 24 |
| | iron12, mouth | 0 | 14.50 | 5.9 | 36.1 | 6 |
| | steel12, mouth | 0 | 12.00 (every soldier) | 9.5 | 32.4 | 0 |
| | steel12, gate | 0 | 22.00 (everyone) | 13.7 | 28.3 | 24 |
| | steel12@14, gate | 2 | 15.96 | 19.6 | 8.7 | 24 |
| | steel12+marks, gate | 0 | 7.63 (marks 89 of 96 dead) | 17.0 | 23.6 | 9 |
| p4-siege | none | 0 | 10.00 | 0.1 of 53 | 40.7 | 24 |
| | spears3, mouth | 0 | 13.00 | 0.1 | 52.9 | 24 |
| | iron12, mouth | 0 | 14.08 | 3.1 | 49.9 | 5 |
| | steel12, mouth | 0 | 12.00 | 5.4 | 47.6 | 0 |
| | steel12, gate | 0 | 22.00 | 3.9 | 49.1 | 24 |
| | steel12@14, gate | 0 | 22.00 | 4.8 | 48.2 | 24 |
| | steel12+marks, gate | 0 | 20.75 (marks 96 of 96) | 11.9 | 41.1 | 18 |

- An unarmed fortress is hurt as the owner expects. A raid finds the gate locked, takes everything outside it, and goes. A siege rams the gate (iron, two days) and kills every civilian.
- An invested army holds against a **raid**. Twelve Proficient soldiers in steel break the peril-2 raid in every trial and lose 0.7 a fight; in iron they lose 1.5. Against the peril-4 raid of iron-armed Skilled raiders the steel squad also breaks it every time, but it loses 4.0 a fight, 1.6 of them after the fight, of their wounds.
- Against a **siege**, the invested army lost every time in the first run, in the field and at the gate alike.

## Why the army lost the siege (traces, `T842_TRACE=1`)

1. **Numbers.**
   - A soldier is worth about one raider of the same skill and metal. Hit chances are equal at equal skill, parry and block are the same, and steel armour stops a steel blade as well as it stops a dwarf's.
   - The sieges outnumber the army three or four to one. In the open the soldiers are surrounded, and the siege breaks only at half its members lost (18 § Morale).
   - The siege's morale also climbs: each dwarf it fells adds 5, more than a raider's death costs a party of 42 (2.4). In the traced peril-4 siege it stood at 100 from the first blow to the last, and in a traced peril-2 siege it climbed back from 71 to 98 as the marksdwarves fell.
2. **The doorway.**
   - Behind the gate, the soldiers wait until the gate breaks. Then each soldier that holds a target outside walks into the doorway (16's `pursue`).
   - There the trollkin and warriors waiting on the three tiles before the door kill it, one soldier at a time. In the traced peril-4 siege at Adept, all twelve fell this way within about 1,100 ticks of the breach. They killed the ram's two trollkin and two captains.
3. **The slits.**
   - The marksdwarves are the army's real weapon against a siege. They shoot the ram's crew first (T-839): in the gallery with cover they drop the ram in 24 of 24 sieges at peril 2 and 21 of 24 at peril 4. They also kill the captains and the hexers.
   - But nothing in 16 protected a creature behind a fortification from a missile. The siege's archers shot them down at the same odds they shot back. At the `slits` gatehouse those archers stood in the corridor right beside the slits, and the marksdwarves fell in nearly every siege: 89 of 96 at peril 2 and 96 of 96 at peril 4.
4. **The dropped ram (T-841).** At peril 4 the gate still broke in a quarter of the sieges after the ram was dropped: the other trollkin at the door go on breaking it.

## The tuning: cover behind a fortification

The soldier side's missing rule is cover. **A missile shot in through a fortification at a creature standing beside it, from a shooter that does not stand beside it, hits at a quarter of its chance** (`FORTIFICATION_COVER_PERCENT` 25; 16 § Ranged resolution, Cover).

- A creature on each side of the same fortification shoots at the other as in the open. So a 1-wide corridor lined with slits gives its marksdwarves no cover from archers in the corridor; a gallery across a ditch does.
- Nothing about the raids changes. Raiders in the open are hit as before.

### Cover in the `gallery` gatehouse (melee squads behind the gate)

| Threat | Army | No cover: broke | dead a fight | marks lost | Cover: broke | dead a fight | marks lost | civilians lost | raiders killed | gate broken |
|---|---|---|---|---|---|---|---|---|---|---|
| p2-raid | steel12+marks | 14 | 0.42 | 9 of 96 | **18** | **0** | 0 | 0 | 7.3 | 0 |
| p4-raid | steel12+marks | 7 | 4.67 | 82 of 96 | **11** | **1.75** | 34 | 8 of 240 | 10.0 | 0 |
| p2-siege | steel12+marks | 12 | 4.38 | 71 of 96 | **23** | **1.58** | 26 | 10 of 240 | 19.5 | 1 |
| p2-siege | steel10+6marks | 12 | 4.38 | 88 of 144 | **24** | 1.88 | 39 | 4 | 21.3 | 1 |
| p2-siege | iron12+marks | | | | 21 | 2.21 | 32 | 21 | 17.9 | 0 |
| p4-siege | steel12+marks | 12 | 9.46 | 61 of 96 | **19** | **6.50** | 33 | 54 of 240 | 19.7 | 6 |
| p4-siege | steel10+6marks | 10 | 10.29 | 84 of 144 | **18** | 5.71 | 48 | 42 | 19.1 | 5 |
| p4-siege | iron12+marks | | | | 16 | 7.29 | 38 | 65 | 16.0 | 6 |

- With no marksdwarves, the squad behind the gate does nothing to a raid: the raid loots and goes, and nobody dies. Against a siege it is lost at the breach, as before: 22 dead a siege at both perils, with 1 of 24 sieges broken at peril 2 and none at peril 4.
- The **ram arena** (T-822's ring, iron gate, two Skilled marksdwarves at slits two tiles either side of it; `T822_KINDS=iron+marks`) moved like this, T-839's figures against cover:

  | | T-839 | With cover |
  |---|---|---|
  | Marksdwarves lost | 38 of 48 | **28** |
  | Rams dropped | 14 | **16** |
  | Crew killed | 14 | **18** |
  | Gates broken | 23 | **14** |

### Skill in the field (no slit in play)

Twelve soldiers in steel at the mouth:

| Threat | Proficient (10) | Talented (12) | Adept (14) | Sixteen Proficient |
|---|---|---|---|---|
| p2-raid, dead a fight | 0.71 | 0.42 | 0.21 | 0.38 |
| p4-raid, dead a fight | 4.00 (1.6 after the fight) | 3.21 | 2.75 | 4.50 |

Skill helps in the open but does not change the siege: at Adept the squad behind the gate still loses every soldier at a peril-4 breach.

## What was not tuned, and why

- **Training speed.**
  - The age the arena assumes already gives Proficient to Adept (T-606).
  - Adept halves the field losses against a peril-2 raid and cuts them by a third against a peril-4 raid.
  - The siege is decided at the slits, not by skill.
- **Weapon and armour values by metal.** At peril 4 both sides are in steel, so a change by metal reaches the gloam's steel captains and siege as much as the dwarves.
- **Morale.**
  - The siege that will not break is the raiders' rule: each foe felled gives it 5.
  - Lowering that weakens the raids, which the owner ruled out.
  - A siege breaks once half of it is down, and the marksdwarves get it there.
- **The doorway.**
  - Soldiers walking one at a time into a breached gate is how `pursue` works, and the owner declined having a soldier hold a door tile (fun-features § Declined).
  - What a squad should do at a breach is a question of its own: [T-845-breach-one-at-a-time](../../docs/archive/tasks/T-845-breach-one-at-a-time.md).

## What army is enough (for T-835)

A fortress at renown 60 needs all three of the following.

1. **A gatehouse whose slits no raider can stand beside**: a gallery across a ditch, or the far wall of a corridor wider than one.
2. **Four marksdwarves at those slits** (Proficient, crossbows, 40 bolts each).
   - In steel they break the peril-2 siege in 23 of 24 and lose 1.6 dwarves a siege, nearly all of them the marksdwarves themselves.
   - In iron, 21 of 24 and 2.2.
   - Six marksdwarves change little.
3. **Twelve soldiers** (15%) in steel, Proficient or better, with a helm, a mail shirt and greaves.
   - Raids are met in the field: twelve in steel break every peril-2 raid and lose 0.7 a fight (0.2 at Adept).
   - Sieges are met behind the locked gate, with the soldiers as the reserve. They take no part unless the gate breaks.

At **peril 4** the same army breaks 19 of 24 sieges of 53 and loses 6.5 a siege. The marksdwarves behind the gate turn back half the raids of 26 for 1.75 dead; the squad in the field breaks every one for 4. That holds, at a price; T-841 (the dropped ram's door) is most of the rest. With **no army**, the same fortress loses every civilian to every siege. The sweep's three spears lose all three soldiers to every raid and siege, and save no one.

## The sweep and the checks

Cover only acts where a creature stands beside a fortification. The three-year script builds none; the defence fortress's kill corridor has slits on one side.

| Check | Base `58dee237` | T-842 `b2f7fd61` | Paired |
|---|---|---|---|
| Sweep | run 46286219414 | run 46310212843 | **pass**: 0 of 80 timelines moved; deaths 140.5 and living 1099.5 on both sides |
| Defence check | run 46309744819: pass, 5.75 of 8 turned back, a soldier's kill in 5.63 | run 46310215461: **pass**, 5.75 and 5.50 | 1 of 64 seed-cadences moved |
| Instrument | run 46309751713: pass | run 46310218253: **pass** | identical in every figure |

- **Sweep.** Neither run passes its own verdict job: both exceed the old deaths bound of 132.5, which is master's own drift. Master `7e3d5738` has since moved the reference to `58dee237`'s run, and T-842's figures equal that run's to the timeline.
- **Defence check.** The one seed-cadence that moved is `defence-year-6` at cadence 40, where the kill corridor's fortifications give cover and the timelines part.
  - The raid there was still repelled, with its captain caged. But its cell reads "3 dead" where it read none, it killed one dwarf where it had killed none, and the soldiers' kills fell from 1 to 0.
  - The seed later lost its fortress to a spirit collapse (41 living to 6).
  - The pooled means moved by 0.13 kills and 0.55 living a seed.
- **T-470's walled arena** (`test/unit/runecraft/t470-no-channel-equivalence.test.ts`) shoots a crossbow at a goblin through the fortification beside it. That goblin is now behind cover, so its pinned digest moved: 25 shots and no hit, where before 14 shots hit 3 times.
