# T-1885 — Lanternwood does not grow back, and it is said when the last is down

**Closed:** 2026-12-30.

**Source:** [play-test 66](../../../reports/audits/2026-12-30-playtest-66.md), finding 6 · **Kind:** decide · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** done

Winter 12 of Year 3: a grove of twelve lanternwood trees lights the second cavern gold, the most beautiful place of the play. "It shines when it is a chair, too." I marked them all for chairs. Two days later: "The last lanternwood is felled, and the second cavern is dark. It will not grow back."

It is a fine line, and it hurt. It is also the first word of it that I met, after a choice I did not know I was making.

**To choose from:** leave it as it is; or say it where the wood is found ("There are twelve, and no young ones."), which warns those who read and leaves the last line its sting. I would do the second. No question box.

**Check:** `out/t-playtest-66-saves/s19-wi12-lanternwood-stalker` (the grove stands).

## What was done

The second way. Who finds the grove says how many there are: "Brand Oakeye has found what shines in the second cavern: ten trees, and no young ones. The wood is lanternwood. It shines when it is a chair, too." The number stands first because the log cuts a long line at its end, and the first wording lost just those words. No question box; the last line is as it was.

## Progress

- [x] The line, with its test in `test/unit/terrain/t1666-lanternwood-grove.test.ts`.
- [x] 03 § The lanternwood grove.
- [x] Played from `s18` until the grove was found.

**Gates.** CI run 52800012077 on 11270762a, green; e2e: 70 passed. No golden and no world hash changed.
