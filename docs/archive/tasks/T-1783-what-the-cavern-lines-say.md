# T-1783 — Four lines about the caverns that are not so

**Closed:** 2026-12-26.

**Source:** [play-test 55](../../../reports/audits/2026-12-26-playtest-55.md), findings 2 and 3 · **Kind:** fault, words · **Severity:** medium · **Size:** S to M · **Needs:** best after [nobody can cross the lake](T-1782-nobody-can-cross-the-lake.md) · **Status:** open

## What was seen, and why

| # | Said | What was so | Cause |
|---|---|---|---|
| 1 | "Cavern 1 is open at (82,37,z17). What lives there can walk in." | In the same hour Threats says "none can reach the halls", and it is right | `announce.cavern_breached` has one text for both |
| 2 | "A cave crawler has appeared in cavern 1.", a grey note | I had just laid the last plank of a bridge, and with it let it in. 30 hours later Sigurd was dead. In Darkfell 13 hours and two dead | `MonsterSpawned` is a note in every case (18 § Cavern monsters), also when it means "this one can now walk to you" |
| 3 | "A troll is in the halls!" | It stood ten tiles out on the cavern floor by the magma, and our soldiers had gone to it. So with every fight down there, in three caverns | `inHalls` (`src/ui/announcements.ts`) asks for the band, and a cavern's ground lies one level under it. This is the same step as in T-1663, T-1761 and T-1762 |
| 4 | "Aud Pineward and 3 dogs are fighting it." | Aud had bled to death. The line went on naming her for nine hours, and counted the dead dogs too | `engage` counts all who have fought (by the spec), and says it in the present |

## What to do (own pick)

1. When none can come: "Cavern 1 is open at (82,37,z17). Water and rock keep what lives there from you, for now." The hint about the door follows in both cases.
2. When a way that the hall made lets one in: an alert, with the place where the way now runs. "Something can now walk in from cavern 1: a cave crawler. The way is open at (70,24,z17)."
3. `inHalls` uses `cavernOver`, as the others do now. A fight in a cavern gets its own words, still in red when one of ours is in it: "A troll is fighting Bjarni Saltheart in cavern 2." The halls' words stay for the halls, and then they mean something.
4. The line counts the living and names the dead: "A cave crawler is in the halls! 3 dogs are fighting it. Aud Pineward has fallen."
5. A look through `CAVERN_BANDS` in `src/ui/` for more of number 3.

## Done when

A test for each of the four. `T17-bridge`, `T41-danger` and `U15-tunnel` in `out/t-playtest-55-saves/` show 2, 3 and 4.

## Decision

As picked, 1 to 5. The dwarves' own words are "from us" ("Water and rock keep what lives there from us, for now."), as the rest of the log says "us" and "ours". `MonsterSpawned` has `how`: only `breach` is a note; a way made (`way`), one that wakes (`woke`) and one that is new (`came`) are alerts, since each of them can walk in. The place is the tile dug or laid last without which it could not come. A fight in a cavern is red too while one of ours is in it. Also found by 5: the ambience of a cavern was not heard on its ground, only over it.
