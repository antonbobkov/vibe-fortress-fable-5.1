# T-1643 — Small lines that puzzle a newcomer

**Closed:** 2026-12-25.

**Source:** [play-test 42](../../../reports/audits/2026-12-25-playtest-42.md), finding 8 · **Severity:** low · **Size:** M · **Needs:** nothing · **Status:** open

1. **The dormitory.** I laid one bedroom over five beds. The game gave it to the Thane as his own, unsaid, and he "sleeps in a hovel" among empty beds. Keep that, it is funny; say it when the room is given: "The Thane has taken Bedroom #1, all five beds of it. Beds with no bedroom are for anyone." (`autoAssign` in `src/systems/buildings/rooms.ts`.)
2. **"There is nowhere to sit"**, eight of ten dwarves, with empty chairs at the tables. The thought means that the need for comfort is high; only a sit in a decent room or by the hearth lessens it. "I have not sat down in comfort for days."
3. **The infection.** "Snorri Saltward has developed an infection." I thought that nothing could be done. In truth the medic was already on her way with brightleaf. "…: the medic will clean it with brightleaf (5 in store)", or that there is none.
4. **Coffins come too late.** The ghosts rose on Autumn 11, and "no coffin is free: build coffins" came on Autumn 13. It should come on the first morning after a death (`UNBURIED_DAYS` is 3).
5. **A caravan and no Broker.** The Hillfolk waited three days. Only the trade panel said why; the line at the depot should.
6. **The pallet hint** says to use cloth or straw, when the last cloth is kept for wounds and there is no straw. It should count only what may be used.
7. **The magma forge hint** came at the second cavern, with no magma, ore or forge. It should wait until magma has been seen.
8. **A shield from "Wooden arms"** needs a metal bar. The study should name the wooden buckler first.
9. **Search in Orders** finds nothing for "beer", "food" or "plant". Let these words find drink, meals and crops.
10. **Little stone.** 48 tiles of sandstone gave hardly any, and only "no stone" at the mason's told me. About three dug tiles in ten give a stone (`MINING_STONE_DROP_PERMILLE`). A hint, once, at the first "no stone": "Not every tile of rock gives a stone: dig on."

Saves: `wi9-coffins` (1, 2), `wi3-badger` (3), `au13-ghosts` (4), in `out/t-playtest-42-saves/`.

**Done when** each reads true in the case named. Any that turns out not to be so is dropped, with a line why.

## Decision

2026-12-25 (orchestrator): All ten; the Thane keeps his dormitory, and it is said.
