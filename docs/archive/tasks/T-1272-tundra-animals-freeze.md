# T-1272 — Tundra animals freeze on their own tundra: yaks and a snow leopard lie unconscious under a stack of "light frost"

**Closed:** 2026-12-16, in 7e1206e14.

**Source:** play-test 18 (`reports/audits/2026-12-16-playtest-18.md`, finding 6) · **Size:** M · **Needs:** — · **Status:** open

## Why

Stillfield is a frostmarrow tundra: −7 °C average, nights to −38 °C. All three wild yaks and the snow leopard that came on Spring 8 fell unconscious from frostbite within weeks. They stayed down for the rest of the year. On Autumn 7, Units › All still read "yak · Wild, unconscious" three times.

Look on a yak (`reports/audits/2026-12-16-playtest-18/yak-frost.webp`):

- Pain 225, "Unconscious".
- Both forelegs at 1/60 hp.
- Each foreleg lists "light frost" a dozen times and more, one line per hourly wound.

Animals › Wild says "sleep" for the same yaks.

Each step follows `17`:

- frost is "an hourly … `frost` wound … for any creature outdoors below `COLD_INJURY_C`";
- frostbite never severs a limb;
- pain stacks to `PAIN_UNCONSCIOUS`.

But no species is exempt. So a yak, a snow leopard, a mammoth or a reindeer, the animals the tundra spawns because it is cold, freeze where they live. It reads as a bug:

- The tundra's own wildlife is all lying down.
- A new player can't tell whether they sleep or are dying. The panel says "sleep"; Look says unconscious.
- Hunting them is a free kill (fun, but it is the bug).

## What to do

- Give cold-native species a cold tolerance: a `coldC` per creature row (or a `furred` tag) below which frost starts, instead of `COLD_INJURY_C` for all. Yak, snow leopard, mammoth, reindeer, wolf and elk would take frost only far below their biome's winter. The same pattern is open for heat (`HEAT_INJURY_C`) and desert species.
- In Look, merge repeated wounds of one kind and severity on a part into one line with a count: "light frost ×14".
- Animals › Wild should say "unconscious" for an unconscious animal, as Units does, not "sleep".

## Spec

- `docs/02-systems/17-health-and-medicine.md` § Heat and cold: a per-species threshold (creatures table), with the default `COLD_INJURY_C`.
- `docs/03-content/creatures.md`: the new column, with values for the cold-biome species.
- `docs/02-systems/24-ui-and-input.md` or the Look screen spec: merged wound lines.

## Tests

- A unit test: a yak outdoors at −30 °C takes no frost wound; a dwarf at −30 °C does.
- A UI test: Look shows "light frost ×3" for three frost wounds on one leg.

## Decision

- **A `coldC` per species**, in its own small table, `creatures.md` § Cold tolerance (exported as the row's `coldC`), not a new column in every creature table. Values, all *unmeasured*: yak, reindeer, mammoth −60; snow leopard −55; mountain goat, elk, wolf, fox, lynx −50; bear −45. The coldest tundra night (region at the cold end, winter, cold snap) is about −46 °C, so these animals never freeze in their own biomes; a species with no row keeps `COLD_INJURY_C`. Domestic yaks and reindeer get the same tolerance. Heat (`HEAT_INJURY_C` for desert species) is left as it is: nothing in play-test 18 asked for it.
- **Look folds wound lines that read the same** (severity, type, bleeding and treatment flags) on one part into one line with a count, where the first stood: "light frost ×14".
- **The Wild tab says `down`** for an unconscious animal, the Military panel's word for an unconscious soldier. Units' "unconscious" does not fit: the Doing column has seven cells at the 36-column sidebar (it would read "uncons»"). Other states keep their short raw words (`graze`, `sleep`), which fit.

## Progress

Done on branch `t-pt18-hunt`: content, code, spec (17 § Wound creation; 05's table; `creatures.md` § Cold tolerance; `content-rows.md`; `fortress-screen.md` § Inspection panel; `panels.md` § Animals), test `test/unit/health/t1272-cold-native.test.ts`.

Gates: CI 49900901346 green (unit 7218, e2e 64). Paired sweep 49897490763 against master base 49894442562 (default shifts, no env): pass (deaths +6.25, +1.35 noises; living -6, -1.37 noises; 7 of 80 timelines moved). Golden world hashes and render goldens unchanged.
