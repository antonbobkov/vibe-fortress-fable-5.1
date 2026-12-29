# T-1866 — The hall script stops the game when its smelter is gone

**Source:** T-1858's fresh halls, run 52573869905 · **Kind:** test script · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

`three-years-p1-5`, peril 1, five years on bf92f023c: on day 519, a raid just come, the smelter is gone (`three_years_lost` says so), and `keepCoal` (`test/scenarios/three_years_economy.ts`) asks for the standing order `smelt_bituminous_coal` at it. The answer is `not_found`, `order` throws, and the hall is lost to the sweep. With the error caught it goes on, and the same error comes at three more looks, 1,200 ticks apart, so a new smelter was slow to come or never did.

- The orders of a workshop that is gone wait until the script has built it again.

**Check:** the hall above plays its five years.
