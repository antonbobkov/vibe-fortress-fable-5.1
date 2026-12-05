# T-901 — The three-year script keeps its bandages on the surface stockpile by the gate

**Source:** [T-896's work file](../archive/tasks/T-896-ambush-at-the-look.md), the six-year probe's wound trace (`T896_WOUNDS`) at peril 4 · **Size:** S · **Needs:** — · **Status:** open

## Why

Where ambushes come, the three-year script keeps its food, drink and seed below (T-580, T-889), but the surface stockpile by the gate still takes `medical` and `textile` goods (`SURFACE_GOODS_BELOW` in `test/scenarios/three_years_economy.ts`). The hospital's chest keeps only its ten cloth (`HOSPITAL_DEFAULT_SUPPLIES`: `bandages` 0), so the bandages the squad buys from the caravans (`SQUAD_PURCHASES`) and the cloth beyond the hospital's ten lie on the surface by the gate:

- every ambush and raid that reaches the gate carries them off: on master `2292de52`'s `three-years-p4-3` (run 47419960789) an ambush took 3 bandages and 7 cloth on day 246 and another 15 bandages on day 283;
- under an alert they are behind the locked gate. Before T-896 a first aid asked for a bandage while one was to be had anywhere, and the wounded bled out waiting for one (9 deaths over three of T-896's base traces). T-896 fixed the rule (a dressing within reach of the wounded comes first, so the hospital's cloth serves), but the bandages themselves are still out of reach and still looted.

## What to do

- Keep the dressings below as a player would: the hospital asks for the bandages too (its `bandages` setting), with its `cloth` lowered so the dressings kept from the workshops (12 § Cloth kept for dressings) stay about what they are, or the surface stockpile stops taking `medical` goods once the fortress eats below and a stockpile below takes them.
- Measure with a paired sweep: the ambushes' loot of bandages and cloth (`T873_TRACE`'s party ends), and the bled-out deaths.
