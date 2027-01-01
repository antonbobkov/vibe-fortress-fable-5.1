# Algorithm: Job Assignment, Job Steps, Hauling, Stockpile Slots

**Owner:** `systems/jobs`, `systems/items` · **Depends on:** [`../../02-systems/11-jobs-and-labor.md`](../../02-systems/11-jobs-and-labor.md), [`../../02-systems/13-items-and-storage.md`](../../02-systems/13-items-and-storage.md)

## Jobs tick

```
tick(ctx):
  for producer in producers: producer.produce(ctx, sink)            // sink.create(key, jobSpec) is idempotent; sink.cancel(key)
  for job in open jobs with id mod TICKS_PER_HOUR == tick mod TICKS_PER_HOUR, an hour old or more, no hunt, not open to some only:   // 11 § Blocking and retry, Cut off
    if nobody has the labor: block(job, no_worker); else if no worker with it shares a label and pocket with a stand tile: block(job, unreachable)
  retryBlocked(min(BLOCKED_RETRIES_PER_TICK, blocked.length))
  for job in open jobs for a patient with priority == PATIENT_SUMMON_PRIORITY (creation order):   // stop_bleeding, carry_patient
    if some free w in assignQueue is eligible(job, w): continue
    w = nearest to the patient's tile of: eligible(job, w), Brain[w].behavior == 'work', job of w interruptible and not for a patient, not on duty, not a patient
    if w: interrupt(w, keepProgress = true); if not claim(w, job): assignQueue.add(w)
  served = 0
  while assignQueue non-empty and served < ASSIGN_WORKERS_PER_TICK: w = assignQueue.shift(); assign(w); served++
retryBlocked(n): for job in blocked (creation order, cursor-resumed): if job.retryTick <= tick or job.retryTrigger fired:
                   job.failedWalk = unset
                   if reasonGone(job): job.state = open; job.blockedReason = null; emit JobUnblocked
                   else: job.retryTick = tick + BLOCKED_RETRY_TICKS (LIFELINE_RETRY_TICKS for a patient's job at PATIENT_SUMMON_PRIORITY)
                   n--; if n==0: break
reasonGone(job): no_worker → a worker has the labor; unreachable → a worker with the labor shares a label with a stand tile;
                 missing_input → every input's still-needed units are found (same search as claim, pockets of the forbidden set too, from the job's retry origin: its first stand tile joined to a worker with its labor, else its first stand tile, else its anchor);
                 no_tool → a worker carries the tool, or findTool succeeds from that tile (for 'ranged': a free launcher with free ammunition of its kind), or some worker can complete a ranged kit; turned_back → as no_worker and unreachable; any other reason → true. A tile under water is no stand tile, and an item there is not found (11 § The job record, 13 § Searching)
```

An unreachable unclaim after a failed walk sets `failedWalk`. It is left unset when, at the failure, the labels keep the worker from the tile the walk was bound for (`unclaim` takes that tile; a delivery and a stand walk pass theirs, and a worker that finds no stand tile in its label passes the job's first stand tile, or its anchor when it has none): the reachability trigger that explains the failure fired while the job was claimed and cannot fire again, so the periodic retry reopens the job. It is never set after a failed fetch walk (bound for an input, a tool or ammunition): `unclaim` also takes the fetched item, which it stores as `data.unreachableItem`, and the periodic retry reopens the job. The next `reserveInputs` (at claim, or at a refetch) adds that item to every input's `excludeIds` and deletes the field. An unclaim that sets it puts the job's `retryTick` at `tick + FAILED_WALK_RETRY_TICKS` instead of `tick + BLOCKED_RETRY_TICKS`. A matching reachability trigger clears it and brings the retry forward; until then, periodic retries omit that job even when its stand tiles share a connectivity label. The retry at `retryTick` clears it too, and judges the job as any other block.

Before removal of a hunted creature, an active hunt transitions from the quarry entity to a tile target at the death location and retains the quarry id in data.animal. It waits for CorpseCreated for that id and carries that corpse as 09 defines. Unclaimed hunts retain their entity target and cancel normally. After destruction, cancel all indexed non-completing jobs whose entity, building or zone target is that id, in job-id order, with target_gone. Ordinary cancellation releases reservations and frees workers immediately. A completing deconstruction is excluded because it destroys its own target on success. Rebuild the target index on load; it is derived and not serialized.

## Assignment

```
assign(w):
  L = Labors[w]; wLabel = pathing.label(position(w), 'walker')
  cands = []
  for job in open:                                             // open is sorted by (effectivePriority, createdTick)
    if not L.has(job.type.labor): continue
    if job.type.skill and job.minSkill > skill(w, job.type.skill): continue
    t = workTileOf(job); if t == null: continue
    if pathing.label(t, 'walker') != wLabel: continue           // 'adjacent' jobs: any walkable 8-neighbor with the label (cached per job)
    cands.push(job)
  cands.sort(effectivePriority, own bench first, waited descending, distance, skill descending, job id); cands = first CANDIDATE_LIMIT
  if cands empty: return 'none'
  best = argmin over cands of score(w, job) with ties by job.id
  score(w, job) = effPriority(job) * 1000 + estDistance(position(w), workTileOf(job)) * 10 - skill(w, job.type.skill) * 15 - (ownBench(w, job) ? 500 : 0)
  waited(job) = job.type.labor == hauling and job.priority >= HAUL_PRIORITY ? floor((tick - job.createdTick) / (HAUL_WAIT_DAYS * TICKS_PER_DAY)) : 0
                 // among candidates of one effPriority only those with the most waited are scored (11 § Assignment, A haul that has waited)
  ownBench(w, job) = job.workshopWorker == w or handOf(job) == w     // a job kept for another hand is no candidate (11 § Assignment, A bench keeps its hand)
  effPriority(job) = job.priority + laborPriority[job.type.labor] - PRIORITY_DEFAULT
  estDistance = max(|dx|,|dy|) + |dz| * Z_DISTANCE_WEIGHT
  while cands non-empty: best = argmin over cands of score(w, job) with ties by job.id
                         if claim(w, best) succeeds: return 'assigned'
                         cands.remove(best)
  return 'none'
claim(w, job):
  job.state = claimed; job.workerId = w; job.claimedTick = tick; Worker[w].jobId = job.id
  for input in job.inputs:
     needed = input.count - delivered amount (units for unit-counted inputs, entities otherwise)
     found = unit input ? find required units in as few stacks as possible (split a partial stack) : items.findItems(input.filter, needed, inputOrigin(job, w), 'walker', {reservable:true})
             // either search excludes job.data.unreachableItem, which the claim then deletes, and an item in another pocket of the forbidden set from inputOrigin (allowedTile)
     if found amount < needed: unclaim(job, 'missing_input'); return
     for it in found: items.setFlag(it, Reserved, true); Item[it].reservedBy = job.id; input.reserved.push(it); emit ItemReserved
  if job.tool == 'ranged' and not hasTool(w, 'ranged'):          // hasTool: a launcher and ammunition of its kind, held
     kit = w holds a launcher L ? { ammo: free stack of ammoOf(L) }
           : nearest free launcher L with (w holds ammoOf(L) or a free stack of ammoOf(L)) → { launcher: L, ammo: that stack unless held }
     if not kit: unclaim(job, 'no_tool'); return                  // nothing is reserved or taken
     reserve kit.launcher → job.data.toolToFetch; reserve at most AMMO_FETCH of kit.ammo (split the stack) → job.data.ammoToFetch
  else if job.tool and not hasTool(w, job.tool): tool = items.findItem({tag: job.tool, category: 'tool/*'}, position(w), 'walker', {reservable:true})
     if not tool: unclaim(job, 'no_tool'); return
     reserve tool; job.data.toolToFetch = tool
  emit JobClaimed
unclaim(job, reason): release undelivered reservations (retain delivered build/workshop inputs); job.state = blocked; job.blockedReason = reason; job.retryTick = tick + BLOCKED_RETRY_TICKS; job.workerId = 0; emit JobBlocked
```

Blocked jobs also record a `retryTrigger` from the reason (see 11's table) and are retried early when the corresponding event arrives (a per-reason dirty flag set by the event handler).

## Job steps (driven by 10 through `jobs.stepWorker`)

```
stepWorker(w, ctx):
  job = jobs[Worker[w].jobId]
  switch job.state:
    claimed:    job.state = job.data.toolToFetch or job.data.ammoToFetch or pendingInputs(job) ? 'fetching' : 'travelling'; job.phase = 0
    fetching:
      target = job.data.toolToFetch ?? job.data.ammoToFetch ?? nextUndeliveredInput(job)   // fetched ammunition is carried beside the launcher, its reservation released
      if Worker[w].carrying == 0:                                                     // go pick it up
        from = fetchTile(tileOf(target), w)   // the item's tile; for an item in a built chest (label 0) the nearest walkable neighbor with the worker's label
        if at(w, from): items.attachToCarrier(target, w); Worker[w].carrying = target
           if job.type == haul_to_depot: take along the open hauls to the same depot tile near `from` that fit (11 § Hauling, An armful for the depot); they complete with this job
           if target is tool: equip(w, target); Worker[w].carrying = 0; release its reservation; emit ItemReleased{itemId: target, jobId: job.id} if live; job.data.toolToFetch = null
        else: r = walkTo(w, from, 'job'); if r == 'unreachable': unclaim(job, 'unreachable', from, target)   // no failedWalk; data.unreachableItem = target
      else:                                                                            // deliver
        dest = deliveryTile(job)                                                       // workshop: input tile; build: origin; haul: slot tile
        if at(w, dest): items.dropAt(carrying, dest) or items.putIn(carrying, workshopContainer); mark delivered; Worker[w].carrying = 0
        else: walkTo(w, dest, 'job')
      if no undelivered inputs and no tool to fetch: job.state = 'travelling'
    travelling:
      t = workTileOf(job); if job.workTile == 'adjacent': t = nearest walkable 8-neighbor of target with the worker's label (of producer.finishingStands(job, those), when it gives any)
      if at(w, t): job.state = 'working'; emit JobStarted
      else: r = walkTo(w, t, 'job'); if r == 'unreachable': release(w, job, 'unreachable')
    working:
      e = (100 + SKILL_TIME_BONUS_PERCENT * skill(w, job.type.skill)) * productivity(w)
      if job.tool in (pick, axe): e = floor(e * toolMult(material(heldTool(w, job.tool))) / 1000)   // its metal's; 1000 without a metal row
      job.effort += crowded(e, w)                                            // 22 § Crowding
      needed = baseTicks(job) * 100 * 100
      job.progress = min(1000, floor(job.effort * 1000 / needed))
      if job.effort >= needed: run completing now
    completing:
      producer(job).onComplete(job, ctx)                                               // spawns outputs, applies tile changes, consumes inputs
      grantXp(w, job.type.skill, job.type.xp); release reservations of consumed inputs
      job.state = 'done'; Worker[w].jobId = 0; emit JobCompleted; remove job
walkTo(w, t, urgency): if Motion[w].pathId targets t: r = movement.moveAlongPath(w); if r == 'blocked': re-request; return r
                       else: req = pathing.requestPath(w, position(w), t, 'walker', urgency); when ready: Motion[w].pathId = path; when failed: return 'unreachable'
                       // t beside the last target: go on along the old path until the new one is ready, progress kept (22 § Movement helper, A target that moves)
interrupt(w, keepProgress): job = current; if job.state == 'working' and keepProgress: job.state = 'open' (progress kept, undelivered reservations kept for RESERVE_KEEP_TICKS, or released at once when data.releaseOnInterrupt; delivered build/workshop inputs stay reserved until completion or cancellation) else job.state='open'
                            if Worker[w].carrying: items.dropAt(carrying, position(w)); Worker[w].jobId = 0; emit JobCancelled? (no: JobReleased is a JobBlocked with reason 'interrupted' not emitted; the job simply returns to open)
```
turnBack(w, danger): job = current; interrupt(w, keepProgress = true); release what lies under water; countTurn(job, danger)   // 11 § Job steps, Turned back; threatInterrupt calls countTurn('foe') when it does not hold the job threatened
countTurn(job, danger): n = tick - turnTick >= TURN_BACK_FORGET_TICKS ? 1 : turns + 1; if n >= TURN_BACK_TIMES: release undelivered reservations; block(turned_back) until tick + min(TURN_BACK_WAIT_MAX_TICKS, TURN_BACK_WAIT_TICKS << (n - TURN_BACK_TIMES)); at n == TURN_BACK_TIMES, once a day for each danger: emit JobTurnedBack

On `NeedCritical` for a worker fetching for a job at a building with one of the job's undelivered inputs in hand (`carriesInput`), set `job.data.interruptOnDelivery` instead of calling `interrupt`; `stepWorker` calls `interrupt(w, true)` on the first step that finds the worker with nothing in hand, and freeing the worker clears the flag (T-660).

On ItemDestroyed, prune the destroyed id from every job input’s reserved and delivered lists on the dispatch tick; leave other inputs untouched. Set job.data.inputsInvalidated when a listed input was lost; the next revalidateDelivered consumes that flag and reports invalidation even though the id was already pruned.

At each day's start a `build` or workshop job nobody holds, `open` or blocked `no_worker`, `unreachable` or `no_tool`, claimed last a day ago or more, with delivered inputs, counts `data.keptDays`; at `GOODS_KEPT_DAYS` it releases them and empties `delivered` (11 § Job steps, *Goods kept for work*).

When interrupted reservations expire, retain delivered build and workshop inputs and release only undelivered inputs and unequipped tools. Revalidate delivered ids before retention, resume and consumption: a missing, consumed, externally released or foreign-held input no longer counts as delivered. A free surviving item is reserved again and fetched; a missing or foreign-held item needs a replacement. A foreign reservation is never released or consumed by the old job. Cancelling or finishing releases all reservations still held by the job.

On a worker's death, call the board before destroying the creature. Return its job to open with progress kept, retain reservations on inputs the worker is not holding for `RESERVE_KEEP_TICKS` as after an interruption (`reserveUntil`), and remove the worker from the assignment queue. Drop each distinct held tool/carried item not in `Equipment` at the recorded death tile through 13, clearing owner, reservation and forbidden flags; emit `ToolDropped` for a dropped tool and one `ItemReleased` for each released reservation. Remove dropped ids from the job's reserved and delivered input lists. Clear the worker's job, phase, tool and carrying fields. The subsequent `CreatureDied` notification is idempotent.

Each selected input stack is carried in one trip. A unit search counts the trips it needs, `k`, as the fewest of the largest stacks that hold the units, and then walks the matches in ordinary search order, taking a stack while the `k − taken − 1` largest stacks after it still hold what remains after it. It then compares that set with the nearest make-up, the matches in search order up to the units: when the nearest make-up has more stacks and its stacks' summed `estDistance` from the search's origin is smaller, it is taken instead (T-659: two single fuel bars beside the smelter, not a stack of two across the hall). Delivery uses that search order. The claim searches from `inputOrigin(job, w)`: `data.deliveryTile` when the worker's label and pocket join it, else the first stand tile the worker reaches, else the worker's tile; a sheltering civilian searches from its own tile inside its shelter. The job anchor is `data.anchorTile`, else a numeric work tile, else the target.

`carry_patient` runs the same machine with two walks: `travelling` to the patient's tile (`workTile: 'at'`, plus its neighbours when no walker may stand there); there, unless `stop_bleeding:<patient>` is `working`, `lift`: `data.lifted = true`, the patient teleported to the carrier's tile, the patient's other `working` jobs back to `travelling`; then `travelling` to `data.bedTile` (the producer writes the patient's current bed there each tick), the patient teleported to the carrier's tile after every step, no step while `stop_bleeding:<patient>` is `working`; at the bed `working` and `completing` as any job. Freeing the worker (interrupt, unclaim, cancel) puts the patient on the carrier's tile once more and clears `lifted`; the worker's death only clears it. A conscious or discharged patient cancels the job (`need_cleared`). The first step to the bed is asked for on the lift's own tick. A job loaded with a numeric work tile (an older save) is cancelled `remade` and made again.

Hauling jobs (`haul_to_stockpile`) are a special case of the same machine with one input (the item), delivery to the slot, and `working` of 5 ticks.

## Wants-hauling and haul job creation (13, every items tick)

```
for job in hauls holding a stockpile slot (ascending job id):                  // the goods waiting for room take turns (13)
  if job.state in (open, blocked) and job.priority >= sp.priority and not a wanted empty container
     and (now - max(createdTick, claimedTick)) >= HAUL_TURN_TICKS and that age falls in this items tick's window of HAUL_TURN_TICKS:
    next = first it in noHome, ascending id after job.item and round again, with accept(sp, it); if none: keep the slot
    cancel(job, 'waited')                                                       // its slot is released; job.item stays in wantsHauling
    for it from next on (same order): if accept(sp, it) and findSlot(sp, it): noHome.remove(it); wantsHauling.add(it); create its haul as below; break
created = 0
for it in wantsHauling (ascending id) while created < HAUL_JOBS_PER_TICK:
  if hasJob(it): continue
  if in dump zone: remove from wantsHauling; continue
  if Dump flag: nearest dump zone by centroid, first tile; without one move to noHome; continue
  sp = bestStockpileFor(it); if sp == waiting for wanted container: continue   // not looked at again until a stockpile, zone, building or stockpile container changes, a container has room for it or a hospital would take it into a chest
  if sp == none: wantsHauling.remove(it); noHome.add(it); continue
  slot = findSlot(sp, it); if slot == none: continue                         // full; StockpileFull emitted once
  reserveSlot(slot, jobId); sink.create('haul:'+it, { type: haul_to_stockpile, target: it, workTile: slot.tile, priority: sp.priority, inputs: [item it], data: {slot} })
     // a container on an unwalkable tile (a hospital's built chest): workTile 'adjacent', data.anchorTile = slot.tile
  created++
bestStockpileFor(it): among stockpiles that accept(it) and have a free slot: min by (chebyshev(tileOf(it), centroid(sp)) then sp.priority then id)
  // an artifact: first among the strongrooms (artifacts 'only') with a slot it reaches; one it does not reach comes after all others (13 § Stockpiles)
accept(sp, it): categoryUnder(type.category, sp.filter.categories) and (sp.filter.materialClasses == 'any' or class(it) in it or some tag of material(it) in sp.filter.materialTags) and minQ <= quality <= maxQ and not (rotting and not allowRot) and (sp.linkedSources empty or stockpileOf(it) in linkedSources)
findSlot(sp, it):
  cls = type.container
  if cls != 'none': for c in containers in sp of class cls (tile order): if not Reserved(c) and room(c) >= count(it) (or can merge a stack): return {tile: tileOf(c), container: c}
                    if sp.containersWanted[cls] > containersPresent(cls) and (one is on its way or canFetch(sp, cls, count(it))): return none, waiting   // requestContainers asked for it, or asks next tick
                    if it may not lie loose: return none
  for t in sp.tiles (sorted): if no item on t and no reservation: return {tile: t, container: 0}
  for t in sp.tiles: if item on t is an identical stack with room: return {tile: t, merge: true}
  return none
```

Each items tick re-examines `noHome` when a previously full stockpile gains space (and `BuildingCompleted` of a container on a stockpile or hospital tile, or a completed haul of a requested container, re-examines it at once): a re-examination returns `NO_HOME_RETURNS_PER_TICK` items of `noHome` to the set each items tick, in id order round the set from where the last stopped (13 § The "wants hauling" set), drops slot reservations whose job is gone, cancels (`target_invalid`, claimed or not) a haul into a container that no longer lies unreserved on its work tile in its stockpile (13 § Stockpiles; not one filled from beside its container, nor one being delivered), and requests containers (13 § Stockpiles, One empty container):

```
requestContainers():                                                             // before the loop over wantsHauling
  asks = each (sp, cls) with containersWanted[cls] > containersPresent(sp, cls)   // present: lying there or on its way
  rooms(sp, cls) = the room left in each unreserved container there and in each on its way; empty while nothing is in it, promised to it or laid in it below
  for it in wantsHauling of a class of asks, loose, walkable, without a job (ascending id):
    for sp in the stockpiles that accept(it), nearest first:
      if some rooms(sp, cls) >= count(it): lay it there; next it
      if no sp is noted: if canFetch(sp, cls, count(it)): note sp; else if it may lie loose on an empty tile of sp: break
    if sp noted: short(sp, cls) = min(short(sp, cls), count(it))
  for (sp, cls) in asks: if short(sp, cls): fetch the nearest free container with that much room
                         else (or none has the room) if no empty one in rooms(sp, cls): fetch the nearest free container
canFetch(sp, cls, n): containersWanted[cls] > containersPresent(sp, cls), sp has an empty tile, and a free container of cls holds n or more
```

At the first items tick of a day the empty containers beyond the first on each stockpile go to a stockpile that accepts them as goods. Empty wanted containers already on their stockpile are stored. Non-dwarf corpses with worn items get `strip_corpse`; destroyed item targets cancel their haul jobs with `target_gone`; removed destination stockpiles cancel their haul jobs with `target_invalid`.

On delivery: `dropAt(it, slot.tile)`; fill `slot.container` only if it remains unreserved and in the destination stockpile. Otherwise leave the item on the delivery tile for ordinary hauling to reconsider. Merge identical stacks; release the slot reservation; re-examine the item for `wantsHauling`.

## Item search

```
findItem(filter, from, cls, opts):
  fromLabel = pathing.label(from, cls)
  for r in [4, 8, 16, 32, FIND_RADIUS_MAX]:
    best = none
    for it in spatial.inRadius(from, r, kind=item) (ascending id): if not match(it, filter): continue
       if opts.reservable and (flags & (Forbidden|Reserved|Owned|AtDepot)): continue
       t = tileOf(it) (container's tile if inside one; the furniture's tile for what lies in a built chest)
       if pathing.label(t, cls) != fromLabel and not (it is in a container and label(t) == 0 and some 8-neighbor of t has fromLabel): continue
       if pathing.label(t, cls) != 0 and not pathing.passable(t, cls, {faction: 'fortress'}): continue   // the labels do not know the forbidden set
       d = chebyshev(from, t) + |dz|*Z_DISTANCE_WEIGHT; if d < bestD: best = it
    if best: return best
  // fallback through the stock index
  for it in all matching items (stockpile items first, each group ascending id): same checks; return first
  return 0
match(it, filter): type/category/tag/materialClass/materialId/minQuality/edible/drinkable/emptyContainer/unoccupied/occupied as in 13
```

`findItems(filter, n, from, cls)` returns what `findItem` returns when repeated with `excludeIds` accumulating, stopping at `n`, and finds it in one pass: the matches of the first radius that holds any, nearest first (ties in the radius list's order), then those of each larger radius, then the stock index in its order. A unit input asks for every match (`n` unbounded) and chooses its stacks from them. With `onePerTile` it keeps the first match of each tile only: what `findItem` returns when repeated with the tiles so far refused.

An optional `allowedTile(tile)` search option rejects a matching candidate at its resolved tile before it can win either the radius search or the stock fallback. It changes no search radius, distance, tie or stockpile preference, and avoids a separate scan of all stock instances for threat exclusions.

## Rot queue (13)

Buckets keyed by tick rounded to `TICKS_PER_HOUR`; an item's expiry tick for its next stage is computed when it is created or moved (`speed` from its location and temperature at that moment); moving an item re-queues it. Each items tick pops buckets with `bucketTick ≤ tick` and advances stages; the head bucket's items are re-sampled for temperature every `SeasonChanged` (cheap approximation stated in 13).
