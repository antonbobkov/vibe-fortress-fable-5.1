# T-1448 — Combat loses two clocks at a load: the sparring sessions and the three-day re-equip

**Closed:** 2026-12-22, in 31c362996.

**Source:** [Save and load audit](../../../reports/audits/2026-12-22-save-load.md), finding 2 · **Severity:** major (breaks the save round-trip contract in every fortress with a squad at drill; the most common divergence the audit found) · **Size:** S · **Needs:** — · **Status:** done (branch t-save-fixes)

## Why

`CombatSystem` (`src/systems/combat/index.ts`) keeps two clocks in private fields that `serialize` does not write, so a load restarts both.

**Sparring sessions.** 16 § Training gives a sparring pair, a solo drill and an archer at the range one session each `SPAR_TICKS` (300). When each member's next session is due is kept in `sessionEnds: Map<EntityId, Tick>` (`stepTraining` in `combat/training.ts`). A load starts the map empty, so every soldier at drill starts a new session on the first tick after the load: training XP, attribute gains, the session's talk (social need, `talkCount`, friendships, T-615) and its 16 rng draws come early, and every later session is shifted. In the three-year probe this broke 29 of the 161 saves at the first tick after the load: every save of `p2-3` from day 124 on and most of `p4-4` from day 182 on, once their squads drilled at a barracks (and, in `p4-4`, an archer at the range, whose practice shots split and drop bolts).

**The three-day re-equip.** 16 § Equipment refreshes every squad's kit "every `REEQUIP_CHECK_DAYS`". The days are counted in `daysCount` (its `DayPassed` branch: `daysCount += 1`, refresh when `daysCount % REEQUIP_CHECK_DAYS === 0`). A load starts it at 0: the next refreshes come up to two days later than in the unbroken game, and from then on fall on other days. Gear that only the day refresh picks up (an item unforbidden, released by a building or a merchant, or dropped where no `ItemCreated` comes with it) reaches the soldier on another day.

`lastItemReequipTick`, the field beside them, only keeps a tick's `ItemCreated` refresh to one; a load never falls inside a tick, so it needs no saving.

## Reproduction

Both tests assert the contract and fail today (`test/perf/save_audit_situations.test.ts`, run with `SAVE_AUDIT_REPRO=1 npx vitest run -c vitest.perf.config.ts test/perf/save_audit_situations.test.ts -t "<name>"`):

- `-t "sparring"`: a flat-test fortress, two dwarves in a squad at a two-tile barracks in `train` mode (as `t615`). The first session is at tick 0; saved at tick 10 and loaded. Over the next 400 ticks the unbroken pair spars at tick 300; the loaded pair at 11 and 311.
- `-t "re-equip"`: one soldier in a squad, an iron spear lying forbidden when the squad is made, unforbidden on day 2 (tick 1210). Saved then and loaded, the load run beside the unbroken game (`startShadow`). At tick 3610 (the third `DayPassed`) the unbroken soldier owns and carries the spear (`Equipment.weapon` 16777220); the loaded one does not, and will not before its own third `DayPassed` at tick 4810.

## What to do

- Save `sessionEnds` (`CombatState.sessionEnds?: [EntityId, Tick][]`, sorted by id, only entries still in the future, omitted when empty; absent in an older save means none, which is today's behaviour). Drop a dead or departed member's entry when its creature goes, if it is not dropped already.
- Save the day count (`CombatState.reequipDays?: number`, omitted at 0; absent means 0). Or drop the counter and refresh on the days whose index is a multiple of `REEQUIP_CHECK_DAYS`; that needs no state but moves the refresh days of every game whose first `DayPassed` is not day 1, so it changes the timeline and needs the paired sweep. Prefer the saved count.

## Spec

- `docs/02-systems/16-combat.md` § State: both fields.
- `docs/04-implementation/schemas/system-state.md` `CombatState`, and `save-format.md` § Versions (optional fields, absent meaning none).

## Tests

- The two reproductions above as unit tests: the same session ticks for 400 ticks after a load mid-session; no divergence over three days after a load on day 2, the soldier armed on the same tick in both.

## Decision

- **Sessions:** saved as `CombatState.sessionEnds` (by id, omitted when empty) as the work file says, and only the ends still to come: `serialize` drops an end at or before the calendar's tick, which the next tick reads as none (§ Training starts a session when the tick has reached the end). The unbroken game and its load therefore serialize alike although the unbroken map keeps old entries. A dead member's entry is dropped on `CreatureDied`; a departed one's ages out the same way.
- **Re-equip days: a phase, not the count.** The counter is replaced by `reequipPhase`, set at init from the day the game begins on (`(REEQUIP_CHECK_DAYS - dayIndex mod REEQUIP_CHECK_DAYS) mod REEQUIP_CHECK_DAYS`), and the refresh runs on each `DayPassed` whose day index plus the phase is a multiple of `REEQUIP_CHECK_DAYS`. That is the same day as the old counter's in every game (the count of `DayPassed` since the start is the day index less the start's), so nothing moves in an unbroken game, and the phase is 0 for every game begun on day 0, where it is omitted. Saving the raw count (`reequipDays`) would have put a non-zero field into every world hash after day 1 and moved the goldens; the phase leaves every world hash and golden as it was.
- **Older saves:** no `sessionEnds` means none waiting (each drilling member may start a session at the next tick, as every load did before); no `reequipPhase` means 0 (the refresh days follow the calendar). Their days were lost at their load anyway; no migration is needed.

## Progress

Done on `t-save-fixes`: `src/systems/combat/index.ts`, `state.ts`; tests `test/unit/combat/t1448-save-combat-clocks.test.ts` (sparring pair across a load, saved entries, re-equip beside the unbroken game for three days, phase from a game begun on day 1, an older save), and the CI scenario `core_save_plays_on` (T-1455). Spec: 16 § State, `save-format.md` § Optional fields, `schemas/system-state.md` `CombatState`.
