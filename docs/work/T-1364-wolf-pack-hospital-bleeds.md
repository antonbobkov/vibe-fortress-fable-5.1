# T-1364 — A wolf pack hangs about the gate for seven weeks and the bitten bleed out in the hospital

**Source:** T-1354 (trace of `three-years-p4-6` at shift 50 on t-late-fixes, sweep run 50209493571) · **Size:** S · **Needs:** trace · **Status:** open

## Why

From day 202 to about day 250 a wolf pack came to the gate nearly every day: the script raised and lowered the hearth alert some 45 times (`three_years_alert`, targets `wolf`). Ten dwarves died of it, all but one bled out, seven of them on the same tile, a hospital bed (36,23,26), days to a week after the bite. The fortress fell from 18 to 7.

It may be fair peril-4 drama, or the hospital may not be stopping the bleeding (no medic, no cloth after the thieves, or the patients not treated in time).

## What to do

- Trace the bitten dwarves from the bite to death: their wounds, whether a medic came, whether a bandage was at hand (17 § Treatment).
- Trace why the pack stayed seven weeks, and whether the squad ever met it.

## Spec

- `docs/02-systems/17-health-and-medicine.md` § Treatment; `docs/02-systems/08-animals-and-domestication.md` (wild animals) and 18 for the pack's stay.
