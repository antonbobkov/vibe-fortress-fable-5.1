# T-869 — Soldiers' equipped weapon and shield lie on the floor (`equip.item-on-floor`)

**Closed:** 2026-12-02, in 1708399a, 35640ee2, d411e528, dc7a053d, 1e63befc.

**Source:** [T-826's work file](T-826-siege-breakers-powder-crew.md), its sweep after the merge with master `404d6228` (run 46830013908, `three-years-p4-1` shift 0; traced in run 46899976098) · **Size:** M · **Needs:** — · **Status:** open

## Why

`three-years-p4-1` at shift 0 failed T-176's invariants at tick 366000 (day 306), during the fight at a sapper tunnel's mouth (the day-305 raid's tunnel broke through; its powder crew had begun packing at the gate and set nothing off):

- `equip.item-on-floor (shield/shield)`: creature 50332488 (a dwarf soldier, Modi Veinbrow) still had shield 385877097 (steel) equipped, but the shield had a Position, (26,10,32), and `carriedBy` 0. The dwarf fell unconscious at tick 366052 and bled out at 366162; a thief carried the shield off on day 309.
- `equip.item-on-floor (weapon/short_sword)`: creature 83887391 (a dwarf soldier) had short sword 83886442 equipped, which lay on the floor at the same tile, while another soldier (50332840) was striking with that same sword from tick 365287.

No blast, misfire or fire hit touched either item (the trace logs every event that names the four ids). The base sweep at `37a83c33` (run 46773045487) fails other invariants on other seed-shifts (`p4-5` 50, `p2-5` 0), so these are timeline-dependent faults of the fight, not of the powder crew.

## What to do

- Re-run `three-years-p4-1` at shift 0 on the T-826 branch with `THREE_YEARS_WATCH=385877097,83886442,50332488,83887391` (`measure.yml -f suite=perf -f file=test/perf/three_years_seeds.test.ts -f perf_filter=three-years-p4-1 -f perf_env="THREE_YEARS_SHIFT=0 THREE_YEARS_WATCH=…"`) and find the path that puts an equipped item on the ground without clearing its wearer's `Equipment` (a weapon picked up by another soldier, a drop on unconsciousness or a fall), and the one that lets a second soldier wield it.
- Fix it so an item leaves its wearer's `Equipment` whenever it is dropped or taken by another, with a unit test.

## Trace

Measure run 46958422943 on `t869-trace` (`65594c17`, the T-826 commit that failed, plus a temporary probe: every `dropAt`, `attachToCarrier`, `putIn`, `takeOut`, `destroy` and `setOwner` of a watched item with its caller, and every change of who has it equipped, tick by tick, from `THREE_YEARS_EQUIP_FROM=355000`). It plays the same timeline and fails the same two invariants at tick 366,000.

- Until t365,751 the sword 83886442 and the steel shield 385877097 are Marr Hollowsong's (50332840), carried and owned by him; he is a patient on duty. 83887391 holds sword 83886437, Modi Veinbrow (50332488) a buckler.
- t365,751: Marr is crushed (`DamageDealt` on every part, attacker 0, blunt): both arms are destroyed and he dies (`CreatureDied`, `wornItems` [83886442, 385877097, …]). An `ItemCreated` in the same dispatch has 16 look at every squad's kit (`reequipAllSquads`) before 13 makes the corpse. Marr is still a squad member and his arms hold nothing, so `dropWhatArmsCannotHold` drops sword and shield on his tile (74234) and empties his slots. In the same look 83887391 claims the sword (dropping 83886437 at the barracks, which 50332484 claims) and Modi claims the shield.
- t365,752: 13 handles `CreatureDied` and makes the corpse from the event's `wornItems`, taken at the death. A dwarf's corpse drops its kit on its tile (T-541), so `createCorpse` calls `dropAt` on the sword and the shield, now carried by 83887391 and Modi. `dropAt` detached them and left both wearers' slots naming them: `equip.item-on-floor` twice at the next day's check. Modi bled out at t366,162, and a thief took the shield on day 309.

So no second soldier fought with an equipped item: Marr struck with the sword until he died, and 83887391 took it up after. The fault was the corpse taking back kit that had left its creature, through a `dropAt` that does not tell the wearer.

## Decisions

Decided here, no owner question:

- **The item API empties a carrier's slots when an item leaves it** (13 § Placement and pickup, 16 § Equipment). `dropAt`, `putIn`, `install` and `attachToCarrier` to another carrier clear every slot of the former carrier's `Equipment` that names the item; `attachToCarrier` to the same carrier keeps it. Every path that moves worn gear (a hauler, a medic, a thief, a corpse, a blast, a sulk) is covered at once, armour, clothing and quiver as well as weapon and shield. 13 now writes 16's `Equipment` for this one cleanup; the ownership table (`schemas/components.md`) says so.
- **A corpse takes only the kit its creature still holds** (13 § Corpses). The death event's list is filtered when the corpse is made: an item another creature carries, or a container holds, stays where it is. In the traced case the soldiers who took up the fallen kit keep it.
- **A claim makes the claimer the only wearer** (16 § Equipment): `claimItemForSoldier` empties any other creature's slot still naming the item; and **a loaded game empties every slot naming an item that lies on the ground, sits in a container or is carried by another creature**. Both matter only for older saves that hold the fault, where a second soldier or a thief (whose pickup takes only loose items) could otherwise take an item a stale slot still names.
- Not changed: 16's look at the squads still counts a soldier who died in the same tick, before 13 makes the corpse, as a member, so his kit falls and is claimed in that tick. That is what T-541 wants (the kit is claimable at once), and the corpse now leaves it with its new wearers.

Unit tests: `test/unit/items/t869-equipped-item-leaves.test.ts`: an item dropped, taken by another and put in a bin; a stale slot gives up an item another soldier claims; a round trip clears three stale slots; the crushed soldier's kit stays with the recruit who took it up; re-attached to its wearer an item stays worn. Each fails without its part of the fix.

## Measured

All at `dc7a053d` (branch on master `12b9085b`); the last commit only changes a unit test's setup and this file.

- Paired sweep: run 46968936212 against base run 46960452111 at `12b9085b` (helper branch `t869-base`). **0 of 80 timelines moved; deaths 0, living 0; verdict `pass`.** Pooled 205.5 deaths, 1009.75 living, `pass`. The corpse taking back fallen kit does not happen on these timelines at this master. One seed job fails on both sides with the same pre-existing finding, `three-years-p4-2` shift 100 `dwarf.frozen-2d (idle/Fighting)`; already [T-871](../../work/T-871-frozen-fighter-p4-2.md).
- Annual instrument: run 46968941099. Pooled median 13, worst 9.75, living 154.88; `pass`.
- Defence check (`defence_seeds`): run 46968947549. Turned back 6.25 of 8, a soldier killed 6.13 of 8; `pass`.
- CI (`ci.yml`): run 46968952355, e2e 47 passed; one unit failure, `test/unit/t171-fortress-equipment.test.ts`: its fixture set a soldier's shield slot to a buckler lying on the ground, and the load cleanup emptied it, so the round-trip hash differed. The fixture now attaches the buckler to the soldier first (a valid state); the assertions are unchanged.
- Local: lint, typecheck, `content:check`, `strings:check`, `interface:check`, `docs:check`; unit tests of items, combat, health, threats, jobs, save-format, save-game, entities, `t171-fortress-equipment`, `t176-seed-hashes`, `world-hash-script` all pass.
