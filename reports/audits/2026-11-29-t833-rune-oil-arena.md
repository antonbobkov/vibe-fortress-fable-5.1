# Measurement: the burst rune and blasting oil arena

**Task:** T-833 · **Date:** 2026-11-29 · **Commit examined:** the `t833-burst-rune-oil` branch on master `58dee237` (T-839's merge) · **Kind:** measurement of the burst rune (its line, its stop, its spoiling and its Deep pressure) and of blasting oil (its jolt, its chains and the caravans that bring it) · **Source:** [the T-833 work file](../../docs/work/T-833-burst-rune-blasting-oil.md), the [Deep Powder design](../designs/2026-11-28-deep-powder-and-vaults.html) § 2a, § 5, § 9, § 10 (P5)

## The answer

- **The rune's line.** A miner of mining skill 0 set a burst rune facing east in granite in **440 ticks** (a quarter of a day, skill-scaled, and the walk), it **never misfired (0 of 24)**, and an hour after its fuse it cut **5** tiles of floor, 1×1, every trial; the miner and a bystander were never touched. With deepsilver three tiles in, the line stopped before it: **3** tiles, every trial. Each rune raised the Deep's pressure by **10**, one worked deepsilver bar. Wardstone is not on master yet; the unit test adds a `wardstone` row and sees the line clear it and stop.
- **Spoiling.** One rune inscribed at a runeforge: at runesmithing 0, **9 of 24** spoiled; at 2, **14 of 24**; together **23 of 48**, the design's half. At 3, **0 of 24**. A spoiled job spends the stone and the glowstone.
- **The jolt.** A dwarf holding a cask who fell a level: **24 of 24** set it off (2 kegs, a 5×5×3) and were down. A dwarf holding a cask three tiles from a one-keg blast, in its knock-down ring: **24 of 24** were knocked down and their cask went off as a second blast, **102** tiles cleared in all against the keg's 27. A hauler holding a cask when a bear stepped up: the bear hit it **23 of 24** times and every hit set the cask off; the hauler was down 20 times and dead 3, the bear down 23. A hauler with no foe carried its cask to a Powder stockpile **24 of 24** times and nothing went off.
- **Chains.** A cask and a keg side by side, the cask set off by heat: **3** kegs, **75** tiles (5×5×3). Two casks and a keg: **4** kegs, the cap, **245** tiles. Nothing left lying.
- **Caravans.** 24 fortresses' caravans of Years 1 to 8, three a year, through the arrival's own roll on `20.oil`: of **432** from Year 3, **76** rolled a cask (**17.6%**, the design's one in six), of which **16** arrived a wagon short (21%); none before Year 3.

## What was run

`test/perf/t833_rune_oil_arena.test.ts` (`T833_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t833_rune_oil_arena.test.ts`), 24 trials a variant on the seeds `t833-<variant>-<i>`, the flat test map through the real tick loop, a room dug at z 25.

| Variant | Set-up | Result (24 trials) |
|---|---|---|
| `line` / `line_deep` | a miner of skill 0 sets a rune facing east in the east wall; deepsilver 3 tiles in for `line_deep`; a bystander in the room | blasted 24 / 24; misfired 0 / 0; set in 440 / 438 ticks; cleared 5 / 3; pressure +10 / +10; nobody hurt |
| `spoil0` / `spoil2` / `spoil3` | a runeforge, one stone block and one glowstone, a runesmith of that skill, one order | made 15 / 10 / 24; spoiled 9 / 14 / 0 |
| `oil_haul` | a cask across the room, a hauler, a 2-tile Powder stockpile | stored 24; blasted 0 |
| `oil_ambush` | a hauler holding a cask, a bear beside it | hauler hit 23; jolt blasts 23 (2 kegs); hauler down 20, dead 3; bear down 23 |
| `oil_knock` | a dwarf holding a cask 3 tiles from a keg set off by heat | 2 blasts every trial, the second a jolt of 2 kegs; 102 tiles; holder down 24 |
| `oil_fall` | a dwarf holding a cask; the floor under it opens and it falls a level | fell 24; jolt blasts 24 (2 kegs); holder down 24 |
| `chain_oil` / `chain_oil2` | one (two) casks and a keg in a row, the first cask held at 120 °C | one blast of 3 / 4 kegs, 75 / 245 tiles |
| `caravans` | 24 fortresses, 3 caravans a year for Years 1 to 8 | 76 casks rolled of 432 from Year 3 (17.6%); 16 of them a wagon short |

## The sweep

SWEEP
