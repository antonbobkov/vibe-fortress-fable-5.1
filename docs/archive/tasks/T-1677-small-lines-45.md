# T-1677 — Small lines that misled a peaceful hall

**Closed:** 2026-12-25.

**Source:** [play-test 45](../../../reports/audits/2026-12-25-playtest-45.md), finding 8 · **Severity:** low · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen, and what to do

1. **"Farm less", then "Food is running low".** Four times in ten days "The hall grows more than it eats … farm less", and on the third day after it "78 left, and the hall eats 98 a season". Four newcomers had come and the rest had rotted. Before it says "farm less" it should count what will still be there once the rotting food is gone. (`announce.rot_surplus`)
2. **"16 rotten honey", "5 rotten salt".** Honey and salt do not rot; these were feasts cooked with them. I threw the plan of a feast away because of it. Rotten food should keep the name of the dish: "a rotten honey feast". The thief's line has it worse: "escaped with 5 salt rotten food".
3. **The hives.** They stood 42 days without a comb. A hint had told the rule once ("Bees need flowers"); that mine broke it stood only on the hive's own panel: "Too few flowers: 2 of 3 within 6 tiles". The study Dairy and honey waited for a comb and did not say it either. Say it once in the log, ten days after a hive stands empty.
4. **Glass at the mason's.** A lantern without glass reads "no glass block: made at a forge, a mason's workshop or a kiln". The mason never makes glass; the list is that of all blocks. (`whereMade`, used by `src/ui/input-step.ts`)
5. **Candles.** Candle stands took all 20 candles and the lantern that I had ordered waited for one. A stand should leave what an order still needs, as cloth is kept for wounds.
6. **A study that eats the last of a thing.** The study of the forge used my five bought bars, the only metal in the hall, and stopped at 54 of 100. The Build list tells how many trials a study takes; the row where one starts it does not. "Takes about 10 bars; 5 in stock."
7. **Hunting without a weapon.** "Hunt deer x8, no tool" headed the stuck jobs for the whole two years. A hall without bow or crossbow should make no hunts of itself, or put them last.
8. **"catSoot".** The name field for a cat begins with the word "cat". Begin it empty, or with the word marked so that typing replaces it. (`startName` in `src/ui/panels/animals.ts`) Keep whoever is called catSoot by now.
9. **"Will be bare in 0 days: 1 grazer, 0 grass."** "is bare".

## How to reproduce

In `out/t-playtest-45-saves/`: 1 `au12`; 2 `wi4`; 3 and 4 `au5`; 5 `sp9`; 6 `sp22`; 7 any; 8 `sp13`; 9 `wi1b`.

## Done when

Each reads true in the case named, or is dropped with a line why.

## As built

1. The days are those the stores feed the hall when the first to rot is eaten first. A note that the hall has too much for now stays, without "farm less".
2. A rotted meal keeps its type (`Item.dish`); a hall saved before says "rotten honey" of those it has, and "5 rotten salt" of what a thief took.
3. Once a hive, after ten days outside winter with no comb.
4. A block asked for in glass is sent to the workshops that make glass.
5. A stand leaves what the orders still need. It takes whole stacks, so a single stack that an order needs one of waits until the order is done.
6. In the Workshop panel, and on the status row as a study is ordered with too little in stock.
7. No hunts are made while the hall has no bow and no crossbow; the Wild tab says so.
8. The field begins empty.
9. "Pasture #1 is bare: 1 grazer, 0 grass."
