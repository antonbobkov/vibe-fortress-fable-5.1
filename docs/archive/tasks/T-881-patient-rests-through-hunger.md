# T-881 — A conscious patient rests where it stands through critical hunger and thirst, under "Resting in hospital" with no hospital

**Closed:** 2026-12-04, in 227c3560, 7b5853e6.

**Source:** the 2026-12-03 email screenshots (orchestrator), staging T-871's give-up scene on master `38e14113` · **Size:** S · **Needs:** — · **Status:** open

## Why

10 § Behavior selection puts `patient` (step 3) before needs (step 4): a conscious patient goes to its bed, or rests where it stands with no bed, and "care jobs feed them" (17's `feed_patient` and `water_patient`). The brain (`src/systems/dwarves/brain.ts`, the `isPatient` branch before the needs loop) does so even at a critical need. In the screenshot helper's scene, a wounded civilian with no hospital, whose hunger and thirst the helper had set to 99 with food and ale 6 tiles away, stayed "Resting in hospital" at hunger and thirst 100 for 250 ticks. Its own setup raised the needs, so this is a lead: it is not known whether 17 offers feed and water jobs to a patient with no hospital, or whether anyone takes them in time.

Its activity also reads "Resting in hospital" where there is no hospital, or no bed.

## What to do

- Find whether a conscious patient that nobody feeds can starve or die of thirst (no hospital, no medic, a party of one). If it can, decide: a conscious patient serves a critical hunger or thirst itself and returns to rest, or 17 makes sure it is fed. Record the decision in 10 step 3 and 17.
- The activity text names where it rests: "Resting in hospital" only in a hospital bed; otherwise e.g. "Resting where it lies" (strings, § Player-facing behavior).
- Unit test of a lone patient with critical hunger and food in reach. Paired sweep, defence and instrument if the brain changes.

## Finding

The lead is real. 17 offers `feed_patient` and `water_patient` to every `Patient` once hunger or thirst pass 60, with a hospital or a bed or without (`src/systems/health/producer.ts`: the jobs are made for any patient the producer walks, and nothing reads the hospital or the bed). They are hauling jobs that exclude the patient itself, so a patient is fed only while another dwarf with the hauling labor takes them. Nobody does for a dwarf alone, nor in a fortress whose haulers are all patients or have the labor off: T-664 saw three patients starve in their beds on `three-years-p4-1` (shift 50) while two miners without hauling stood by, and its scenario has worked around it since (`keepAHauler`). The brain could not help: `select` returned `patient` before the needs loop whatever the hunger, and `tickDwarf` cancelled any need errand of a resting patient. A patient stays one for as long as its wound keeps it (an infection with no one to clean it, an unsplinted fracture: 4 times the healing time), so a lone patient at thirst 1.6 an hour reaches 100 in under three days and `Starvation` damage three days later. A unit test reproduces it: a lone patient with a broken bone, no bed and a meal 6 tiles away rests at hunger 99 and never eats (`t881-patient-hunger.test.ts`, which fails on the base).

The scene's activity line was untrue too: the brain wrote "Resting in hospital" for every conscious patient, in a hospital bed, in a bedroom or standing in a corridor.

## Decisions

- **A conscious patient serves a critical hunger or thirst itself, and comes back to rest** (10 § Behavior selection step 3; 17 § Patients and hospitals). Not "17 makes sure it is fed": 17 can only offer the job, and a lone dwarf or a fortress of patients has nobody to take it. The care jobs start at 60 and the critical mark is 85, so in a fortress with a hauler the jobs still feed the patient in its bed (25 hours of hunger, about 16 of thirst, in between) and the patient gets up only when they did not. The errand is step 4's (most critical first, the same food and drink, no threat-avoidance limit); rest, social and the rest stay waiting. With nothing in reach it rests and looks again each hour (an hourly interrupt for a `patient` at a critical hunger or thirst), so food that arrives later is found.
- **Not while 17 holds it where it lies for a bandage** (`awaitsBandage`: a fresh bleeding wound, a medic, a dressing to be had; at most `RESERVE_KEEP_TICKS`). Walking off would delay the bandage that decides whether a serious cut bleeds out, and a critical hunger is days from harm.
- **A critical errand under way is kept when the patient's fight ends** (step 3's soldier rule): patient rest no longer cancels an errand for a critical hunger or thirst; the soldier eats and then goes to bed. Cancelling it would have sent the patient to bed to get up again at the next hour.
- **Activity words say where it rests**: "Resting in hospital" on its bed in a hospital zone, "Resting in bed" on another bed, "Going to the hospital" / "Going to a bed" on the walk, "Resting where it lies" with no bed or while held for a bandage (10 § Player-facing behavior, `PATIENT_ACTIVITY` in the brain). They are brain activity texts, as "Fleeing" and "Retreating" are; the panels show them as given.
- The scenario invariant `dwarf.frozen-2d` exempted the activity "Resting in hospital"; it now exempts the `patient` behavior, the same set of dwarves.

## Measurements

Change `227c3560` against base `2fa9396b` (branch `t881-base`).

- **Paired sweep:** base run 47204954544, change run 47205230202. **Pass**: 19 of 80 timelines moved; deaths 170.5 → 175.5 (+5, 0.6 noises), living 1052.75 → 1051.5 (−1.25, 0.15 noises), deaths rose in 9 seed-shifts and fell in 7 (0.5 noises); nothing at 1.5 noises. Largest movers p4-1 shift 100 (+24 deaths) and p4-3 shift 100 (−16). `sweep (p4-5, 50)` failed master's own invariants on both sides (T-879); `sweep (p4-4, 100)` failed on the base (T-880) and passed on the change, whose timeline moved (28 → 22 deaths), so T-880 is not fixed by this.
- **Defence seeds:** run 47205236500, `defence-verdict` pass: raids turned back 6.50 of 8 (rule ≥ 5), a soldier killed 6.63 of 8 (rule ≥ 4).
- **Instrument:** run 47205242618, `instrument-verdict` pass: pooled median 13, worst 8.5, second-worst 9.63, sum 151.25, wildlife-free 9.13, extinct 0, need deaths 0 (reference 12.94 / 9.63 / 10.5 / 151.88 / 9.38 / 0 / 0).
- **CI:** run 47205249528 green; e2e 47 passed.
- Locally: typecheck, lint, strings:check, content:check, interface:check, docs:check; test/unit/dwarves, test/unit/health, test/unit/ui, t664-food-first, t763-lonely-once, world-hash-script, t176-seed-hashes and the world-hash golden pass.
