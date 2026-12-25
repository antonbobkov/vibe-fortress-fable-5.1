# T-1641 — Small lines that crowd out the great ones in the first year

**Closed:** 2026-12-25.

**Source:** [play-test 42](../../../reports/audits/2026-12-25-playtest-42.md), finding 6 · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen, and why

Only three lines stand on the screen, and these pushed the others off it.

1. **"Kitchen #1 is idle: no plant"** 21 times, with 100 to 240 food in store. It was my standing order for cloth from spores, which the line does not say. A shop is quiet until it finishes a job, then speaks again (`workshopIdleNotes` in `src/ui/announcements.ts`), so a shop that works now and then never stops. Better: name the order, and once a season for each order and thing missing.
2. **Miasma, room by room.** One heap of barley gave "Miasma has come to" the store, the hospital, the halls, the dining hall and another store. Where the rot is not found, `announceMiasma` keeps one line a day *for each place*. Better: one line a day.
3. **Advice I had already taken.** "A refuse stockpile outdoors … takes the rot away", with a refuse stockpile outdoors that was full. That had been one grey line, some days before. Better: "Refuse stockpile #4 is full: make it larger."
4. **"Stockpile is full"** in the hour it was laid out, half empty, and with one log in it. Tiles that a hauler is on his way to count as taken (`freeSlots`). Better: say it when things lie on the tiles.
5. **"A rabbit has arrived. x6"** and "got away from". Better: the first of each kind (it is also new in the Bestiary), then only animals that are a danger or come as a herd.

## How to reproduce

The log of `wi1` and `sp1-year2` in `out/t-playtest-42-saves/`.

## Done when

The same year gives about half as many of these lines, and no alert is lost.

## Decision

2026-12-25 (orchestrator): All five.
