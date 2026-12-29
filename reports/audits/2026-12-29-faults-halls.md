# Faults in the week's code: work, life and the screens

**Date:** 2026-12-29 · **Branch:** t-hunt-halls · **Base:** t-batch-next 597c7e29c · **Read:** what changed since 5b59b533f in `src/ui`, `src/app`, `src/content` and the systems for work and life. Fights, raids, monsters and wounds are another report's.

## The order of reading

Four reviews of 12-26 read the code up to 812429159 (2026-12-26 20:00). What came after has been read by nobody but its author, so it goes first: 203 files, 12,300 lines.

1. **New since 12-26, with state that is saved or jobs that can loop:** `jobs/board.ts` (930 lines), `items/hauling.ts` and `stockpiles.ts` (one empty barrel), `dwarves/harvest.ts` and `midwinter.ts`, `jobs/trades.ts`, `embark/trades.ts`, `immigration/*` (trades, the way in, old visitors), `workshops/operate.ts` (a bench keeps its hand) and `hospital-orders.ts`, `foraging` (who hunts what), `dwarves/brain.ts`, `activities.ts` and `foe-ground.ts`, `threats/web-chore.ts`, `threats/keep-out.ts`, `terrain/ore-signs.ts` and `far-shore.ts`.
2. **New since 12-26, on the screen, with a memory of its own:** `ui/quiet-days.ts`, `persons.ts`, `voices.ts`, `announcements.ts`, `messages.ts`, `way-home.ts`, `dig-ways.ts`, `harvest-lines.ts`, `great-moments.ts`, `other-beds.ts`, `goods-asked.ts`, `fine-stone.ts`, `screens/fortress.ts` (the strip), `panels/zones.ts`, `threats.ts`, `units.ts`, `animals.ts`, `orders.ts`, `designate.ts`.
3. **The removal of the visitors:** strings, thoughts, sounds, events, states, old saves.
4. **Up to 12-26, where one feature meets another:** `dwarves/inspiration.ts` and `items/artifacts.ts`, `lingering.ts`, `mourning.ts`, `trade`, `animals/forage.ts`, `works.ts`, `fliers.ts`, `herd.ts`, `buildings/burial.ts`, `pyre.ts`, `room-plans.ts`, the raid screens, the new-game screens, `platform/audio.ts`.
