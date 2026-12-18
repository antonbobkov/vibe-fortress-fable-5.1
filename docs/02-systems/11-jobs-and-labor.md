# 11 Jobs & Labor

**Owner:** `systems/jobs` · **Depends on:** [`../01-architecture/module-interfaces.md`](../01-architecture/module-interfaces.md), [10-dwarves.md](10-dwarves.md), [13-items-and-storage.md](13-items-and-storage.md), [14-buildings-and-rooms.md](14-buildings-and-rooms.md), [22-pathfinding-and-spatial.md](22-pathfinding-and-spatial.md)

## Purpose

Turn everything the fortress wants done into jobs, match jobs to workers, run each job's steps, and keep the player informed about why work is or is not happening. This is the system the player interacts with most, even when they do not know it.

## Concepts

- **Job**: a unit of work with a type, a target, a priority, a required labor, an optional minimum skill, inputs to fetch, a tool requirement, and a state.
- **Producer**: a system that creates jobs through the registration API and executes their work steps.
- **Labor**: a category of work a dwarf may do; toggled per dwarf. The labor list is content (`labors` table); the design fixes it below.
- **Priority**: 1 (most urgent) to 9 on each job; 5 by default. A **labor priority** per labor (also 1–9) shifts every job of that labor. Wherever the UI shows or sets a priority it says which end is urgent: a designation's priority reads with its band, 1–3 `urgent`, 4–6 `normal`, 7–9 `whenever` ("priority 2 (urgent)"), and the Jobs panel's keys make a job sooner (toward 1) or later (toward 9).
- **Claim**: a worker taking a job. **Reservation**: an item held for a job.
- **Blocked**: a job that cannot proceed, with a reason.
- **Standing order**: a fortress-wide toggle that lets a producer create jobs automatically.

## Rules

### Labors

`mining`, `woodcutting`, `construction`, `carpentry`, `masonry`, `crafts` (stone, bone, shell and wood crafts, engraving), `gem_cutting`, `mechanics`, `farming`, `herbalism`, `animal_care`, `animal_training`, `hunting`, `fishing`, `butchery`, `leather` (tanning and leatherworking), `textiles` (weaving and clothesmaking), `cooking`, `brewing`, `smelting`, `smithing` (weapons, armor, metalcrafts), `medicine`, `trading`, `hauling`, `cleaning`.

Each skill belongs to one labor (content). A job requires a labor; when it requires a skill, the skill's labor is the labor. Default labors for new dwarves: all on. Children: `hauling` only, fixed.

### The job record

```
Job {
  id, key,                       // key is unique per producer target, e.g. "dig:12345"
  type: Id<jobTypes>,            // from jobs.md: labor, skill, xp, needsTool, targetKind, baseTicks
  producer: string,
  priority: 1..9,
  target: { kind: tile | entity | building | zone, ref },
  workTile: TileIndex | 'adjacent' | 'at',   // where the worker must stand
  inputs: { filter: ItemFilter, count, reserved: EntityId[] }[],
  tool: 'pick' | 'axe' | 'ranged' | null,
  state: open | claimed | fetching | travelling | working | completing | blocked | cancelled | done,
  blockedReason: RejectReason | null, retryTick,
  workerId: EntityId | 0,
  progress: Fixed,               // 0..1000 of the work step; kept on interruption
  createdTick, claimedTick
}
```

A job targeting an entity, building or zone is cancelled as soon as that target is destroyed, in the same tick, regardless of its producer: JobCancelled with reason target_gone. Release its reservations and worker once and remove it from the board. Tile and pair targets do not imply this entity rule. A completing job that destroys its own target, such as deconstruction, completes normally. Before a hunted creature is removed, an active hunt transitions to a tile target at its death location, retaining the original quarry id in data.animal while it waits for that creature's CorpseCreated; it no longer targets the creature. An unclaimed hunt is cancelled normally.

For stand tiles and assignment distances, use `data.anchorTile` if supplied, else a numeric work tile, else the target. A job whose `workTile` is `at` or `adjacent` also takes the stand tiles its producer adds (`extraStandTiles`: 03's stairs above or below a stairwell tile, 14's stair under a stair built on an open tile, a patient's own tile); a numeric work tile takes none. A stand tile is a tile a fortress walker may enter, whatever the `workTile` kind: a numeric work tile or an `at` target that is forbidden traffic (03), which the connectivity labels do not see, is no stand tile, so the job is not offered while it stays forbidden and is blocked `unreachable` (an `adjacent` job already takes only such neighbours). Nor is a stand tile that a worker reaches only through forbidden tiles: a pocket is a walk region of a fortress walker, the forbidden set honoured, that borders a forbidden tile and closes within `STAND_POCKET_TILES` tiles (a workshop site whose forbidden corners and the walls beside it shut its footprint in, a room behind a forbidden doorway), and a stand tile in a pocket is joined only to a worker in the same pocket, one outside every pocket only to a worker outside every pocket, besides sharing the worker's connectivity label. The pockets are found from the forbidden tiles once per relabel. A region that forbidden tiles close beyond that size is left to the walk, whose failure the job remembers as below. The board accesses items through an `ItemSource` seam; without 13, its test/core fallback finds no input and treats the tool as already held. Real games use 13's installed item source.

Job types are content rows; the producer that owns the type executes its steps. Every type has a `baseTicks` and an `xp`.

### The board

- `open`, `blocked` and `claimed` lists; `byKey` map; `byWorker` map; `byTarget` map (for cancellation when a tile or entity changes).
- Producers are polled every tick in registration order: each may add jobs (checking `sink.exists(key)`) and cancel its own. Producers are cheap because they only look at their own dirty state (a new designation, a changed order, a ready product).

### Assignment

Each tick, for up to `ASSIGN_WORKERS_PER_TICK` workers that asked for a job (10 calls `jobs.assign(id)` during behavior selection; the requests are queued and answered in the same tick in id order):

1. Candidate jobs: `open` jobs whose labor is enabled for the worker, whose `minSkill` is met, and whose `workTile` region label equals the worker's region label for the worker's movement class (22 `reachable` is a constant-time label compare). A civilian with a remembered still-near living hostile skips a job whose anchor, or every one of whose stand tiles, lies on the hostile's last seen level within `THREAT_RADIUS` of that tile horizontally (the stand tiles count: a stair is cut from the level above it); A dwarf that fled a fire within `FIRE_AVOID_TICKS` (10 § Behavior selection, step 1) skips jobs anchored within `FIRE_AVOID_RADIUS` tiles of a burning tile on the same level; a worker that is not a soldier on duty skips a job every one of whose stand tiles is in a hostile shooter's line of fire (19 § Hearth alert retreat, the line of fire), or whose delivery tile is, and the job waits, as one on a forbidden tile waits, until the fire moves off it; a `carry_patient` job, whose stand tile is the bed, is a rescue when its patient lies under fire, and such a worker takes it then unless the patient lies under heavy fire (19), when it waits until the fire thins; a job that names a worker it is not for (17's health jobs name their own target) is not offered to that worker; the same eligibility applies to `hasUrgent` and `hasWork`. Under a `hearth` alert a civilian that is not on duty is offered only jobs for a patient (health jobs whose target is a patient with a `Patient` component) `pull_lever` jobs whose lever stands inside its shelter (10 § Behavior selection: the hearth hall, or the indoor area around its retreat tile), and jobs done wholly inside that shelter: every tile the job can be worked from lies inside it (a hauling job's destination included), every input the job still needs, found as for a claim, and every item reserved for it lies inside it, and a job that needs a tool is offered only to a worker holding that tool. A civilian claiming such a job searches for its inputs from its own tile with the shelter as the only place allowed, the search the offer made; a civilian found to have no shelter is looked at again after `BLOCKED_RETRY_TICKS`. A hunt, and any job a worker could do only by leaving the shelter, is not offered. Such a job is not interrupted by the alert's change to `hearth`. A civilian that the alert finds no shelter for (10's `dwarves.unsheltered()`: 19 `retreatTile` gave it none at its last ask) is offered every job it would be offered under a `watchful` alert, and its job is not interrupted by the alert's change either: holding it from work would leave it in the open, no safer than at work, while the threat-avoidance rules above and 10's `flee` keep it from the beast. When a shelter appears for it (10 rechecks the watched ids, 19 § Hearth alert retreat), the filter above applies to it again, and an interruptible job it holds that is not one of those it works under the alert is interrupted at once as on the alert's change, on the first board tick that sees it in `retreat`.
2. Sort candidates by `(priority + laborPriorityShift)`, then by estimated distance (Chebyshev on x, y plus `Z_DISTANCE_WEIGHT` per z-level), then by the worker's skill descending. Take the first `CANDIDATE_LIMIT`.
3. Score each: `score = effectivePriority × 1000 + distance × 10 − skillLevel × 15 − (worker is the workshop's assigned worker ? 500 : 0)`. Choose the minimum; ties by job id.
4. Claim: `state = claimed`, `workerId`; reserve inputs, searching from the job and not from the worker: from the tile the inputs are delivered to, or else a stand tile of the job, that the worker reaches (from the worker's own tile when it reaches none, and from its own tile inside its shelter under a `hearth` alert, step 1). The search passes by an item in a pocket of the forbidden set other than the one its origin lies in (§ The job record), and one in any pocket when the origin lies outside every pocket: a worker reaches it only through forbidden tiles, which the labels do not see (an item in a built chest lies in the pocket of the tiles beside it). A job whose input lies only in a room behind a forbidden doorway is therefore not claimed; it waits `missing_input` until the player lifts the traffic. Reserve required input units from as few stacks as possible, splitting only a partial stack and fetching each selected stack in one trip; a build splits as a workshop job does, so jobs needing part of a stack share it (T-568). The number of stacks is the fewest that hold the units (as many as the largest stacks need), and of the stacks that make the units up in that many trips the nearest are taken: in search order a stack is taken while the stacks after it can still make up the rest in the trips left, so one bar of fuel is the nearest stack holding one, not the largest stack of the fortress. The nearest stacks in search order are taken instead, more trips, when they make the units up in less walking in all (the sum of each stack's estimated distance from the search's origin, step 2): two bars of fuel come from the two single bars beside the smelter, not from a stack of two across the hall, and two near stacks of two before a far stack of four (T-659). Delivery follows that search order. A workshop job asks for the fuel bar it burns together with the fuel its product takes, as one input (12 § Fuel: steel's two bars, one stack in one trip). Other entity-counted inputs take the first matching unreserved items by nearest distance (13 `findItems`). If an input cannot be found, unclaim and mark `blocked: missing_input`.
5. Tool: if the job needs a tool and the worker does not carry it, the first step is to fetch one from a stockpile (`fetching`); if none exists, `blocked: no_tool`. A `ranged` tool is a launcher together with ammunition of the kind that launcher shoots (the weapon row's `launcher.ammo`). The worker holds both, or reserves at the claim whichever it lacks: a free launcher that has ammunition (ammunition of its kind already held by the worker, or a free stack), and a free stack of that ammunition, of which it takes at most `AMMO_FETCH` (09). It fetches the launcher, then the ammunition, and keeps both after the job. A worker that cannot have both does not take the job and takes neither item; the claim fails with `no_tool`. Ammunition is never handed out as the tool, and a worker holding ammunition and no launcher goes on with other work. A worker whose weapon slot holds a weapon that is not a launcher (an off-duty soldier's axe or spear, a channel) is not offered a `ranged` job at all: 16 shoots only the weapon in that slot, so it would fetch the launcher, never loose it, and keep it from the fortress's hunters. For the same reason a worker whose weapon slot comes to hold such a weapon while it holds a launcher as its tool (a hunter who joins a squad and claims an axe) drops that launcher, and the unowned ammunition of its kind that it carries, on its own tile in the next jobs tick, as a stranded pick is dropped (below); the launcher emits `ToolDropped` and hunting's `no_tool` claims retry.

`laborPriorityShift = laborPriority − PRIORITY_DEFAULT`, so raising mining's labor priority to 3 makes every mining job behave two steps more urgent.

Priority is strict and a job does not age: a worker takes a less urgent job only when no more urgent one is open to it, so while a fortress keeps a backlog of more urgent work open to every worker with a labor, a less urgent job of that labor stays `open`, unclaimed and not blocked (nothing is wrong with it), however long it waits. The player gives it, or its labor, a lower number. A producer that holds one job at a time must not let such a job keep back its more urgent work (12 § Operation, step 1).

An open job for a patient at priority `PATIENT_SUMMON_PRIORITY` (17: `stop_bleeding`, `carry_patient`) does not wait for a worker to finish what it is doing, nor does a job its producer marks to call a worker (`summon` in its data: 20's `trade` job, which exists only while its caravan is at the depot). Each tick, before the queue is answered, for each such job that no free worker in the queue could take: among the workers to whom the job is open by step 1, who are in `work` behavior at an interruptible job that is not itself for a patient (and, for a call that is not for a patient, is less urgent than the calling job by priority), and who are neither soldiers on duty nor patients, the nearest to the patient's own tile, or for a call to the job's anchor (the estimate of step 2, the first in id order on a tie), is interrupted with its progress kept (§ Job steps, interruptions) and claims the calling job at once; if that claim fails (steps 4 and 5), it is queued like any free worker. A worker eating, drinking or asleep is not called.

A worker without a required tool skips the job while no free tool of that kind is reachable and another worker with the labor carries one, leaving the job available to that worker. If nobody could do it, the ordinary `no_tool` block still applies. While every worker without the tool leaves a job so and no holder is free to take it, the Jobs panel names the holder and what it is doing ("the only axe is with Dis, chopping"; `ui-screens/panels.md` § Jobs).

A job may name the material its tool must be of (`toolMaterial` in its data, a material index): 03's pick work on wardstone names `deepsilver`, which only a deepsilver pick cuts (03 § Sealed vaults). For such a job a worker holds the tool only when the pick or axe it holds is of that material; one holding another fetches a free one of that material, putting the other down as for a tool of another kind, and with none free the job blocks `no_tool`. Its retry looks for one as every blocked job's does, from a stand tile a worker reaches (§ Blocked jobs; a wardstone face's first stand tile may lie in its sealed vault), and the Jobs panel's line says "The pick rings off the wardstone. Only a deepsilver pick cuts it, and none is free." The skipping rule above reads holders of a tool of that material.

A tool held from the fortress comes back to it (T-661). A worker cannot use the pick, axe or launcher it holds as its tool (`Worker.toolId`) while it is down (§ Job steps) or a patient (17: in a hospital bed, or waiting for one). A soldier keeps its tool: duty does not count, since a squad goes on and off duty and a tool put down at each shift went back and forth between the barracks and the trees in T-661's first sweep, which had 19 more deaths pooled than master's code, and a squad member whose weapon slot is empty fights with the tool (16) and keeps it while it is down or a patient too. Once that has lasted `JOB_HOLD_TICKS`, counted from the first jobs tick that sees the worker unable and ended by any tick that sees it able (saved: `toolAway`), the worker puts the tool down on its own tile as a worker changing tools does (unowned and unreserved, a launcher with the unowned ammunition of its kind, `ToolDropped`), so a `no_tool` job retries and another worker with the labor fetches it; until then a worker without the tool leaves the job to the holder, as above. A worker with no tile (a cage) puts nothing down until it has one. Back at work, the holder takes one up again as any worker without a tool does: the one it put down if it is still free, or none while another worker carries it. A tool in the weapon slot is kit (16 § Equipment) and stays with the soldier; while a soldier holds the only one, the job waits and the Jobs panel names it. A dead worker's tool drops at its death tile (below), and a dwarf's kit drops beside its corpse (13), so a dead holder's tool is found by the next search. In the three-year sweep's seed p4-2 at shift 150 the founder who brought the only axe lay in the hospital from day 61 and later died, and six to eight chops stood open untaken to the end of the run while the other woodcutters waited for him. While a job waits on such a tool, the Jobs panel says who holds it and where ("the only axe is with Urist, in the hospital"; `ui-screens/panels.md` § Jobs).

Workers keep their tool after the job. A worker holds one tool: a worker that equips a tool of another kind first drops the pick, axe or launcher it holds on its own tile through the item API, unowned and unreserved, clears the matching weapon reference and emits `ToolDropped` (a launcher goes with the unowned ammunition of its kind that the worker carries, as when a melee weapon fills its weapon slot, step 5), so a hunter who takes a mining or woodcutting job leaves its crossbow and bolts for the fortress's other hunters; the dropped tool is ordinary stock again, which hauling takes to a stockpile and another worker can fetch. A pick or axe in the worker's `Equipment.weapon` counts as a held tool of its kind, so a worker that arrives with one does not fetch another. A worker carries no pick or axe that is neither its `Worker.toolId`, nor in its `Equipment`, nor the item it is hauling (`Worker.carrying`); each jobs tick drops such a tool on the worker's tile in the same way. On death, a held tool or carried item that is not in `Equipment` drops at the death tile through the item API, unowned, unreserved and unforbidden. Clear `Worker.toolId` and `Worker.carrying`; a dropped tool emits `ToolDropped` so `no_tool` jobs retry. Worn equipment stays with the corpse. A living worker whose `mining` and `woodcutting` labors are both off drops a carried pick or axe on the next stockpile tile they pass, clears `Worker.toolId` and the matching weapon reference, and emits `ToolDropped` to unblock tool jobs. Other tools and a still-enabled labor retain their equipment.

If the claim of the chosen job fails (it blocks `missing_input` or `no_tool`), the worker tries the next candidate in the same order; only when every candidate fails does the worker go idle.

### Job steps

`jobs.stepWorker(id, ctx)` is called by 10 every tick for a dwarf in `work` behavior:

```
switch job.state:
  claimed:     job.state = inputs.length ? fetching : travelling
  fetching:    for each input not yet delivered: path to the item (to the nearest reachable walkable tile beside it when it lies in a built chest, whose tile nobody stands on), pick it up (13 attach to worker), path to the work tile, drop it there (or into the workshop); when all delivered → travelling
  travelling:  path to workTile (or an adjacent walkable tile for 'adjacent'); on arrival → working; on 'unreachable' → blocked: unreachable
  working:     add effort; progress = floor(effort × 1000 / needed), capped at 1000; on reaching needed, complete in this step, unless the producer holds completion back (a creature on a wall's tile, an animal not yet beside the workshop, a channel's digger with nowhere to step off over a deep drop): the job waits at full effort, and a wait the producer bounds (08's `ANIMAL_WAIT_TICKS`; 03's channel, none) gives the job back when it runs out, its effort kept, blocked with the producer's reason (`animal_away`, `no_footing`)
  completing:  producer.onComplete(job) (spawns outputs, applies tile changes, etc.); grant xp; job.state = done; emit JobCompleted; worker becomes free
```

Each work tick adds `(100 + SKILL_TIME_BONUS_PERCENT × skill) × productivity(worker)` effort, slowed by the crowd on the worker's tile (22 § Crowding). A job whose tool is a pick or an axe adds it at the pace of the tool the worker holds (its `toolId`, else its weapon slot): `floor(effort × toolMult / 1000)`, the `toolMult` of the tool's metal ([minerals-and-metals.md](../03-content/minerals-and-metals.md) § Metals). An iron pick works at 1.00, the documented times; copper 0.85, bronze 0.95, steel 1.15, deepsilver 1.30, and the soft metals slower than copper (gold 0.60). A tool of a material with no metal row works at 1.00. Required effort is `baseTicks × 100 × 100`, without per-tick rounding; `progress` is its fixed-thousandths display. Completion runs in the same step that reaches required effort.

Interruptions (critical need, threat, alert, the worker's squad going on duty, a call to a patient, the worker going down): the job returns to `open` with `progress` kept if `state` was `working`; undelivered items stay reserved for `RESERVE_KEEP_TICKS` so the same worker (or another) can resume. Inputs delivered to a building site stay reserved to its build job until the building is finished or cancelled. Inputs delivered to a workshop stay reserved to the craft job while its order stands, until completion or cancellation. These delivered reservations survive the interruption timeout and a block/unclaim; haulers cannot take them. Other jobs retain the ordinary reservation timeout: when it lapses, or the job is unclaimed, an input they had delivered (a planting job's seed at its plot) is released and leaves the job's delivered list too, an ordinary item again that a hauler may carry off and merge into a stack (a merge ends the item with no `ItemDestroyed`), and the job fetches its input anew when it is taken again (T-687). Hauling jobs interrupted mid-carry drop the item where the worker stands. A threat (`ThreatNearby`, 16) interrupts any job, interruptible or not. The job remembers the hostile, its tile and how many threats interrupted it within a day (counted from the first, saved in its data); when that hostile is one that can come at every stand tile of the job (its anchor when it has none), each on its level within `THREAT_RADIUS` (16 § Threat detection), the job is blocked `threatened` (§ Blocked jobs) instead of returning to `open`, its undelivered inputs released as an unclaim releases them, so it does not pass from one fleeing dwarf to the next. A critical need is the exception for a job at a building (a workshop's craft, a construction): a worker that carries one of the job's inputs when its need turns critical delivers it first, and the job is interrupted on the worker's first step with nothing in hand; a threat, an alert, a call to a patient or a worker going down interrupts at once as above. Otherwise the input was dropped wherever the need found the worker, often on the way from a far stack, and fetched again: half of the smith's interruptions at a second smelter's steel, by rest at its critical mark, came while he carried an input (T-660). Cancellation releases every remaining reservation. A job held while its worker's brain is away from `work` (a need, flight, shelter, a patient's bed; in practice one that is not interruptible, since an interruptible job is given back at once) stays claimed and resumes on its return; once that absence has lasted `JOB_HOLD_TICKS`, counted from the first tick the board sees the worker away (saved on the job), the job is interrupted in the same way, and a worker that is back at `work` for fewer than `JOB_HOLD_BACK_TICKS` has not ended the absence (the count goes on if it leaves again), so no job is held from the fortress for a long shelter or a need that does not end. A job for a patient at `PATIENT_SUMMON_PRIORITY` (17's `stop_bleeding`, `carry_patient`) is not held at all: it is interrupted in the same way on the first board tick its worker is seen away, since a patient bleeding out does not wait `JOB_HOLD_TICKS` (T-576: medics went to bed at a critical rest with the cloth for a bandage in hand, and the patient bled to death while the job waited for them). A worker that is down keeps no job, whatever the job's kind: a worker is down while it is unconscious (17: pain, blood loss, a faint, 25's stun or blackout) or has no tile (a dwarf a cage trap caught, 19). Its job is interrupted in the same way, progress kept, and returns to `open` for a worker who is up; it is not blocked, and no walk failed. The release comes in the tick the worker goes down: on `CreatureUnconscious`, and on 25's `CreatureStunned` (17 knocks the creature out in that same dispatch, and its `CreatureUnconscious` follows a tick later); otherwise (a cage, a game saved with a downed worker holding a job) on the board's next tick or the worker's next step, whichever comes first. A worker that is down is offered no job (§ Assignment, and a call to a patient passes it over) until it is up again; it asks for work again through 10 when it wakes.

On `ItemDestroyed`, remove that id from every job input’s reserved and delivered lists on the dispatch tick; surviving inputs and reservations remain unchanged. Remember the invalidation until the next delivered-input validation so a working job still refetches or blocks before completion, keeping its progress. On `ItemMerged` (13: stack `id` joined stack `into`), an id the job's lists hold becomes `into` while `into` is reserved to the job (stacks merge only under one reservation; `into` listed already, the id just leaves); otherwise it leaves the lists and invalidates as on `ItemDestroyed`. An input that a creature not of the fortress carries off (18: a thief or raider takes it as loot, such as the bars a forge's job delivered while its smith shelters) leaves every job at once, as on `ItemDestroyed`, and its reservation is released (`jobs.itemTaken(itemId)`, which 18 calls as the item is picked up): the job fetches another, never works an input in a thief's hands, and holds no id of it when the thief leaves the map with it.

On resume and before completion, a delivered input counts only while it exists, is unconsumed and is still reserved to this job. If an external release, destruction or another holder invalidates it, remove the stale delivered id and fetch a replacement with progress kept, or block for missing input. Never consume another job's item or release its reservation.

### Hauling

Hauling is a family of job types produced by 13 (`haul_to_stockpile`), 12 (`haul_to_workshop` as job inputs, not separate jobs), 14 (`haul_to_site` as build job inputs), 20 (`haul_to_depot`), and 13 again for `dump` and `refuse`.

- `haul_to_stockpile { itemId, stockpileId }`: 13 produces one per item that is not in a stockpile that accepts it and for which a stockpile with free capacity accepts it (13 keeps the "wants hauling" set incrementally). Priority is `HAUL_PRIORITY` by default, `HAUL_PRIORITY_FOOD` for food, and inherits the stockpile's priority setting if the player changes it. It holds its destination slot from its making; one that no worker takes for a day gives the slot to the next good waiting for room there, the goods taking turns (13 § Stockpiles), so a haul that waits behind more urgent work does not keep a stockpile's room from every other good. An item on a stockpile that does not take it, with no stockpile to go to, is hauled to a tile out of the way by the same job type (13 § Stockpiles, T-677).
- `haul_to_dump` and `strip_corpse` are hauling jobs with priority `HAUL_PRIORITY`.
- A worker carries one item or one stack. Containers (bins, barrels, bags) in stockpiles are filled by the same job when the item's category needs one (13 decides the destination tile as "into container X at tile T").
- A `wheelbarrow` is not in version 1; heavy items (stone, logs, corpses) simply slow the carrier (10).
- `hauling` labor on every dwarf is the default. The player is warned by a hint when more than `IDLE_HAULER_WARNING` items want hauling and fewer than `HAULER_WARNING_MIN_WORKERS` dwarves have hauling enabled. Check on `DayPassed` and show it once per fortress through the saved hint state, respecting the hints setting.

For idle wake-up, `hasWork` summarizes open jobs once per tick by reachable connectivity label and enabled labor. Restricted jobs keep exact worker-specific eligibility and tool checks. A civilian holding a remembered threat uses exact target eligibility rather than the shared availability summary. Invalidate this availability index on job state changes and load; assignment and its scoring remain unchanged.

A fetched tool's reservation ends when its worker equips it. Every released reservation whose item still exists emits exactly one `ItemReleased { itemId, jobId }`, including an equipped tool. A held tool remains unavailable to searches through `Worker.toolId` and the item's `carriedBy`, even after its reservation ends. Workers keep their equipped tool after the job. A worker holds one tool at a time (§ Assignment).

### Blocking and retry

| Reason | Meaning | Retry trigger |
|---|---|---|
| `no_worker` | no dwarf has the labor enabled (or all are children) | `SetLabor`, `ImmigrantsArrived` |
| `unreachable` | no walkable route for any worker with the labor | `SetLabor`, `TilesChanged` in the target chunk, `BuildingStateChanged`, `FluidsChanged` |
| `missing_input` | an input item filter matches nothing available | `ItemCreated`, `ItemReleased`, `StocksChanged` |
| `no_tool` | no free pick or axe, or no ranged launcher with ammunition of its kind | `ItemCreated`, `ToolDropped` |
| `target_invalid` | the target no longer matches (cancelled by the producer) | none; the job is removed |
| `no_magma` | magma workshop lost its magma | `FluidsChanged` |

A job blocked with a producer's reason (08's `animal_away`, 03's `no_footing`) opens on a retry only when its producer says the reason is gone (the animal can walk to the workshop; the channel's tile has a tile to step off to, or only a one-level drop). Blocked jobs are re-evaluated on their trigger or every `BLOCKED_RETRY_TICKS`, whichever comes first, in creation order, at most `BLOCKED_RETRIES_PER_TICK` per tick. When an actual walk to the job's work tile or a delivery tile fails despite connected labels because the pathfinder found no route, the job remembers that failure through save/load and stays `unreachable` until a listed reachability trigger fires or `FAILED_WALK_RETRY_TICKS` pass, whichever comes first. A periodic label check alone cannot reopen it before then, and it consumes no retry budget while waiting; once the wait is over it forgets the failure and is re-evaluated as any other `unreachable` job, so a job whose stand tiles a worker reaches is never left blocked because the trigger that would have reopened it fired while it was still claimed. A walk whose failure the labels explain (a door locked between a worker and its job leaves no stand tile of the job in the worker's label), or a pocket of the forbidden set (a forbid set while the job was claimed), is no failure between connected labels: the job is blocked `unreachable` without that memory, and its periodic retry reopens it. Nor is a job turned back with no walk tried because no stand tile is one a fortress walker may enter and joined to the worker (a work tile on fire, which blocks every walker while the labels, which know the terrain only, still join it): it is blocked `unreachable` without that memory, and its periodic retry reopens it. A walk to an item the job fetches (an input, a tool or ammunition) that fails, whether or not the labels explain it (a door locked on the worker's way to the item, or a way to it that only forbidden tiles open, which the labels do not see), is no failure of the job's stand tiles, which the retry checks: the job is blocked `unreachable` without that memory, and its periodic retry reopens it. The job remembers the item, through save/load, until its next claim, whose input search passes that item by and finds inputs from the worker's side; if no other item matches, the claim blocks the job `missing_input` and a later claim may take the item again.

A re-evaluated job opens only when its reason is gone: a worker with the labor exists (`no_worker`), a stand tile shares a connectivity label with such a worker (`unreachable`), every input still needed can be found (`missing_input`), the tool is carried by a worker or can be found (`no_tool`), and the hostile it remembers is dead or no longer threatens every stand tile as above (`threatened`). Otherwise it stays blocked until its next trigger or `BLOCKED_RETRY_TICKS`. The retry searches for inputs and a tool by labels only, with no path search and nothing reserved, and passes by an input in another pocket of the forbidden set from its origin as the claim does (§ Assignment step 4), from the job's retry origin: its first stand tile in index order that shares a connectivity label (and pocket of the forbidden set) with a worker who has the job's labor (any worker, for a job whose labor its producer decides), else its first stand tile, else its anchor. An `adjacent` job's first stand tile may lie where no worker goes (the sealed chamber of a vault beside its wardstone face, the floor of a cavern not yet breached beside the wall being dug), and a search from there would find nothing that lies in the workers' reach. A job whose inputs cannot be found must never be offered to workers, or it starves every job ranked below it. An input counted available (13 `countAvailable`) that lies out of reach of every worker who could take the job keeps it blocked `missing_input` until a way opens; a producer that holds one job at a time searches for its inputs before it makes the job and lets such a blocked job go, so it does not hold back the producer's other work (12 § Operation).

### Cancellation

- The player cancels a job (`CancelJob`) or removes the designation, order or zone that produced it: the producer cancels through the sink; reservations release; delivered inputs stay where they are (they are hauled back by normal hauling).
- Cancelling a terrain job with `CancelJob` clears its designation; removing or changing that designation cancels the job with `target_invalid`.
- A target that changes (a tile designated for digging that is now a floor): the producer notices on `TilesChanged` and cancels with `target_invalid`.
- A worker who dies: the job returns to `open` with progress kept; only reservations on dropped held items release; all other inputs remain with their job. Before the creature is removed, `jobs.workerDied(id, deathTile)` releases its held, unworn items and clears its worker fields. Repeating this on the later death notification changes nothing.

### Standing orders

`SetStandingOrder` accepts only an own name of the standing-order table and a boolean `on`. An unknown or inherited name rejects with `not_found`; a non-boolean value rejects with `bad_setting`, with no state change.

Fortress-wide toggles owned here and read by producers: `autoHarvest` (07), `autoCollectProducts` (08), `autoButcher` (09: butcher any butcherable corpse), `autoHaulRefuse` (13), `autoRearmTraps` (19), `autoMeltMarked` (12). All default on.

### Priorities in the UI

- Designation priority is set while designating (keys 1–9) or afterward (`SetDesignationPriority`).
- Work orders have a priority field.
- Buildings have a priority field (build job).
- Labor priorities are a row of 1–9 in the labor manager (`SetLaborPriority`); the jobs panel shows them.
- Hauling priority is per stockpile.

Priority 1 jobs are done before a want-level need; priority ≥ 3 jobs yield to wants (10).

## State

- The board lists and maps; `laborPriorities: Uint8Array(laborCount)`; `Labors` components; `Worker` components; `standingOrders`; `assignQueue`.
- `toolAway`: per worker that holds a pick, axe or launcher it cannot use (down or a patient), the first tick it was seen so (§ Assignment, a tool held from the fortress); omitted when empty.
- Producers' registrations (not saved; re-registered on init).
- Rng stream (only for tie-breaking that must be random, currently none; reserved).

## Interfaces

### Reader

- `jobs.list(state?)`, `jobs.get(id)`, `jobs.byKey(key)`, `jobs.forWorker(dwarfId)`
- `jobs.stateByKey(key)` — the state of the job with that key, or null, without a copy of the job (read each frame by the map)
- `jobs.peek(id)` — the job with that id, or undefined, without a copy: read only, within the call that asked (13 reads the job of each of its reservations every items tick)
- `jobs.blockedReason(id)`, `jobs.counts()` (open, claimed, blocked by reason)
- `jobs.unfoundInput(id)` — the index of the first input a job still needs whose units its blocked retry does not find from the job's retry origin (§ Blocked jobs: labels only, no path search, nothing reserved), or -1 when every one is found or there is no such job (the Jobs panel's "out of reach")
- `jobs.laborEnabled(dwarfId, labor)`, `jobs.laborPriority(labor)`, `jobs.workersWithLabor(labor)`
- `jobs.standingOrder(name)`
- `jobs.wantsHaulingCount()`
- `jobs.typeOf(id)` — the job type id of a job, or null
- `jobs.isQueued(dwarfId)` — the worker is waiting in the assignment queue
- `jobs.holdsPatientCare(dwarfId)` — the dwarf holds a health job whose target is a patient
- `jobs.holdsShelterWork(dwarfId)` — the dwarf holds a job that a sheltering civilian works under a `hearth` alert: patient care, the pull of a lever inside its shelter, or a job done wholly inside its shelter (the dwarf brain's test for work under the alert)
- `jobs.isHuntQuarry(creatureId)` — a claimed hunt job has this creature as its quarry after the quarry has died (combat's test for a kill that `HuntKill` announces)
- `jobs.hasWork(dwarfId)` — an open job exists that this worker could take
- `jobs.hasUrgent(dwarfId, priority)` — an open job of that priority or more urgent exists that this worker could take (the dwarf brain's interrupt check)
- `jobs.keptByThreat(jobId, dwarfId)` — the dwarf's remembered threat keeps it from the job (§ Assignment; the Jobs panel names the hostile)
- `jobs.leavesForTool(jobId, dwarfId)` — the dwarf, without the job's tool, leaves the job to another worker with the labor who carries one, no free one being within its reach (§ Assignment; the Jobs panel's "the only axe is with Dis")

### Commands

`SetLabor { dwarfId, labor, on }`, `SetLaborPriority { labor, priority }`, `CancelJob { jobId }`, `SetJobPriority { jobId, priority }`, `SetStandingOrder { name, on }`.

`SetJobPriority` changes the job's priority and tells the job's producer (`onPriorityChanged(job, priority)`); a producer whose jobs follow a priority of its own takes the new one there too (03: the tile's designation priority), and every other producer ignores it.

A producer's sink also lists the keys of its live jobs, `keysWithPrefix(prefix)`, sorted, for a sweep of its own jobs (25 cancels an `attune` job whose dwarf is gone). The jobs API (`ctx.jobs`) also has `setLabor(dwarfId, labor, on)`, which applies `SetLabor`'s rule for another system's command and returns whether it took (25's apprentice command turns `attunement` on with it), and `itemTaken(itemId)`, which takes an item a hostile picked up out of every job's inputs and releases its reservation (§ Job steps).

### Events consumed

`TilesChanged`, `BuildingStateChanged`, `FluidsChanged`, `ItemCreated`, `ItemDestroyed`, `ItemMerged`, `ItemReleased`, `StocksChanged`, `CreatureDied`, `CreatureUnconscious` and `CreatureStunned` (a worker that goes down gives its job back, § Job steps), `CorpseCreated` (a hunt job takes the corpse of the creature it hunted), `ImmigrantsArrived`, `NeedCritical` (interrupt), `AlertChanged` (interrupt civilians), `ThreatNearby` (interrupt).

### Events emitted

`JobCreated`, `JobClaimed`, `JobStarted` (entering `working`; each job event carries the content id as `jobType`), `JobCompleted { jobId, jobType, workerId, target }`, `JobCancelled { jobId, reason }`, `JobBlocked { jobId, reason }`, `JobUnblocked`, `ItemReserved { itemId, jobId }`, `ItemReleased { itemId, jobId }`, `ToolEquipped { dwarfId, itemId }`, `ToolDropped { itemId }`. While it executes 09's hunt jobs it emits `HuntStarted { hunterId, targetId }`, `HuntKill { hunterId, targetId, targetSpecies }` (once, when the quarry died: a `CreatureDied` for it marks the job; the job then takes the corpse that `CorpseCreated` names for that creature and no other) and `HuntAbandoned { hunterId, targetId, reason }` (`no_ammo`, `no_weapon`, `lost_target`, `unreachable`, or `escaped` with the quarry's `species` when the quarry is gone with no death, off the map: 09 § Hunting).

### Registrations

Panel `jobs` (open jobs with worker and reason; labor priorities; standing orders); panel `labors` (grid); inspector section `creature › current job`.

## Player-facing behavior

- Jobs panel: a list sorted by priority with columns: job, target (clickable to center), priority (editable), worker or reason. The reason names the input that is short and its count ("waiting: 1 door"; an input with alternatives names each of them, "waiting: 3 fiber, straw or reed"): the first input with fewer units available (13 `countAvailable`) than it still needs, or, when every input is to be had, the first that the job's retry does not find from its retry origin (`jobs.unfoundInput`, the retry's own search, so the line and the job agree: "waiting: 1 barrel, out of reach", and the selected job's line adds "none in stock can be reached: open a door, unforbid a way, or move one within reach"), else the first not yet delivered ("waiting: 1 barrel to be brought"). The selected job's reason also says where the item is made when one to three workshops make it, leaving out one that takes the item itself and that the stock cannot build ("— order at a carpenter's workshop"), and, for stone or blocks no workshop at hand can make, where the rock is ("— dig down to rock: the soil here is 4 levels deep"; [`panels.md`](../04-implementation/ui-screens/panels.md) § Jobs). A summary line: "42 open, 18 claimed, 6 blocked (4 unreachable, 2 missing materials)". Filters combine target-name or worker text with labor and state. The UI provides Shift-L and Shift-S cycles, and clickable filter controls. Job names identify building or item targets; only bare tiles show coordinates. Like jobs open or blocked together (a dig box no dwarf reaches, a plot's plantings) show as one row with their count, which `Enter` opens. A job open more than a day shows its age, and the line under the list says why nobody has taken it: no dwarf has the labor, all who have it are on duty, hurt or sheltering, more urgent jobs come first for them, jobs of its priority lie nearer them (taken nearest first, § Assignment step 2), all are at other jobs, or none free can reach it ([`panels.md`](../04-implementation/ui-screens/panels.md) § Jobs). The empty list shows designation, building and order shortcuts. Labor priority summaries use full names and omit default priorities.
- Labor grid: rows are dwarves, columns are labors; click to toggle; shift-click toggles a column for everyone; a number row above sets labor priorities. The labors panel is the quick view of the grid; the labor manager is the grid as a full-window screen with every labor named, the priority row, multi-select of dwarves and profession templates (Miner, Hauler only, Farmer, Crafter, Soldier, Everything off).
- Labor templates enable exactly the named labors and disable the rest: Miner (`mining`, `hauling`); Hauler only (`hauling`); Farmer (`farming`, `herbalism`, `brewing`, `cooking`, `hauling`); Crafter (`carpentry`, `masonry`, `crafts`, `mechanics`, `gem_cutting`, `leather`, `textiles`, `smelting`, `smithing`, `hauling`); Soldier and Everything off (none). Send only changed cells. Children are skipped with a message. The manager displays pending values immediately and removes them when the reader agrees or a tick passes.
- The look cursor on a designation shows its job state ("Dig, priority 3, claimed by Orm Ashbrow").
- Hints: `hint_no_miners` (a dig designation exists and no living dwarf has mining enabled) and `hint_no_path` (a job remains blocked unreachable for a whole day from first hourly observation). Both are checked hourly and shown once; the blocked-job clock is presentation state, saved in the UI section.

## Tuning constants

| Name | Value | Meaning |
|---|---|---|
| `ASSIGN_WORKERS_PER_TICK` | 8 | *unmeasured* |
| `CANDIDATE_LIMIT` | 32 | *unmeasured* |
| `Z_DISTANCE_WEIGHT` | 6 | Tiles of horizontal distance one z-level counts as (*unmeasured*) |
| `SKILL_TIME_BONUS_PERCENT` | 8 | Shared with 03; defined there; referenced here (measured, see 03) |
| `RESERVE_KEEP_TICKS` | 600 | Interrupted undelivered reservations; delivered build/workshop inputs remain with their job (*unmeasured*) |
| `JOB_HOLD_TICKS` | 600 | A job held by a worker away from work this long goes back to the board; a tool held by a worker unable to use it this long is put down for the fortress (*unmeasured*) |
| `JOB_HOLD_BACK_TICKS` | 100 | A worker back at work this long has ended its absence; a shorter return keeps the count of `JOB_HOLD_TICKS` (*unmeasured*) |
| `BLOCKED_RETRY_TICKS` | 100 | *unmeasured* |
| `BLOCKED_RETRIES_PER_TICK` | 20 | *unmeasured* |
| `FAILED_WALK_RETRY_TICKS` | 600 | A walk that failed despite connected labels waits this long for a reachability trigger, then retries (*unmeasured*) |
| `STAND_POCKET_TILES` | 256 | A walk region that forbidden tiles close within this many tiles is a pocket, which the labels do not see (*unmeasured*) |
| `PATIENT_SUMMON_PRIORITY` | 1 | A job for a patient at this priority calls a worker off interruptible work (*unmeasured*) |
| `HAUL_PRIORITY` | 6 | Hauling is below default work (*unmeasured*) |
| `HAUL_PRIORITY_FOOD` | 5 | *unmeasured* |
| `IDLE_HAULER_WARNING` | 200 | *unmeasured* |
| `HAULER_WARNING_MIN_WORKERS` | 3 | Enabled hauling labors needed to suppress the daily backlog hint (*unmeasured*) |

## Extension points

- Hauling batches and wheelbarrows: a `carryCapacity` on the worker and a multi-item fetch step.
- Job preferences per dwarf (likes and dislikes): a personality term in the score.
- Squads doing civilian work while off duty: already the case; nothing to add.
- A "burrow"-like work area restriction: a per-dwarf allowed-region filter in candidate selection.
