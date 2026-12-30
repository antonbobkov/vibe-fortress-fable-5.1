# T-1866 — The hall script stops the game when its smelter is gone

**Closed:** 2026-12-29.

**Source:** T-1858's fresh halls, run 52573869905 · **Kind:** test script · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** done

`three-years-p1-5`, peril 1, five years on bf92f023c: on day 519, a raid just come, the smelter is gone (`three_years_lost` says so), and `keepCoal` (`test/scenarios/three_years_economy.ts`) asks for the standing order `smelt_bituminous_coal` at it. The answer is `not_found`, `order` throws, and the hall is lost to the sweep. With the error caught it goes on, and the same error comes at three more looks, 1,200 ticks apart, so a new smelter was slow to come or never did.

- The orders of a workshop that is gone wait until the script has built it again.

**Check:** the hall above plays its five years.

## Progress

- 2026-12-29, branch t-new-base: `keepCoal` asks nothing of a smelter that is gone or not finished; the lavish order waits for the kitchen the same way. `rebuildLost` builds a lost workshop again once the alert is Calm and gives it its old orders, so the smelter of day 519, lost as the raid came, was due when the raid had gone. Test: `test/unit/t642-iron-for-steel.test.ts`, which fails without it. The hall itself played its five years to the end in run 52632014901, on 708284a69: 79 dwarves, 5 dead. See the [report](../../../reports/audits/2026-12-29-new-base.md).
