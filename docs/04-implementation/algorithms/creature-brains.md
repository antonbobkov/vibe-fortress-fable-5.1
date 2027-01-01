# Algorithm: Creature Brains (Dwarves, Animals, Hostiles, Caravans)

**Owner:** `systems/dwarves`, `systems/animals`, `systems/threats`, `systems/trade` · **Depends on:** [`../../02-systems/10-dwarves.md`](../../02-systems/10-dwarves.md), [`../../02-systems/08-animals-and-domestication.md`](../../02-systems/08-animals-and-domestication.md), [`../../02-systems/18-threats-monsters-and-raids.md`](../../02-systems/18-threats-monsters-and-raids.md)

## Dwarf brain (every tick per dwarf)

```
on PatientAdmitted / PatientDischarged: interruptFlag[id] = true
tickDwarf(id):
  if not health.isConscious(id): cancelActivity(id); return
  b = Brain[id]
  if b.behavior == 'idle' and jobs.hasWork(id): select(id) immediately, from the current position
  if b.behavior in {'need','social'} and health.isPatient(id) and not patientEats(id) and (not combat.onDuty(id) or not hostileInSight(id) or not currentActivityServesCriticalNeed(id)):
     cancelActivity(id); stopWalking(id); select(id); return   // patient priority resumes as soon as the fight ends
                                                                // patientEats(id): the activity serves a critical hunger or thirst and not awaitsBandage(id)
  if b.behavior == 'need' or 'social' or 'idle': runActivity(id) ; if activity finished: b.behavior = 'none'
  else if b.behavior == 'work': if Worker.jobId: jobs.stepWorker(id)
                                  else if not jobs.isQueued(id): sheltersNow(id) ? select(id) : leisureOrIdle(id, jobs.hasWork(id))   // sheltersNow: alert 'hearth', a civilian, no patient on its way to bed, none of dwarves.unsheltered()
  else if b.behavior == 'duty': if health.isPatient(id) and health.isConscious(id) and not hostileInSight(id): select(id)   // otherwise 16 drives movement
  else if b.behavior == 'patient' and interruptFlag[id] and criticalHungerOrThirst(id) and not awaitsBandage(id): select(id)   // also each hour while it lasts
  else if b.behavior in {'flee','retreat','patient'}: runMovementBehavior(id) // patient goal follows only its current held bed; without one, stay here until 17 allocates one
  if b.behavior == 'none' or interruptFlag[id]: select(id)
select(id):
  N = Needs[id]; civ = not combat.onDuty(id); if b.targetTile < 0: b.targetTile = currentTile(id)
  memory = threatened[id]; if hostile dead or outside THREAT_RADIUS of memory.tile: clearThreat(id)
  avoid = civ and memory remains ? memory.tile : none
  if hostile currently within THREAT_RADIUS on this level and civ, unless already fleeing with a critical need:
    if memory.caught and combat.targetOf(memory.hostile) != id: memory.caught = false   // the attacker broke off or fled
    goal = memory.caught ? sealedTile(id) : fleeTile(id)  // bounded legal-edge BFS; reachable safer hall preferred even beyond visit limit, then nearest safer tile
                                                          // sealedTile: first tile reached through a tile the attacker cannot enter
    if goal >= 0: memory.caught = false; if activity == 'Fighting': clearCombatTarget(id)
                  stopWalking(id); b.behavior = 'flee'; return
    if no critical need and civilianFightDeadline not elapsed: startOrKeepCorneredFight(id); return
    clearCombatTarget(id); stopWalking(id); if deadline elapsed: clearThreat(id)
  if alert == 'hearth' and civ and not (health.isPatient(id) and health.isConscious(id)): target = defense.retreatTile(id); watchShelter(id, target < 0)
     if target >= 0:                                            // a critical need overrides the retreat; a want-level hunger, thirst or rest is served only from a target inside the shelter, a hunger or thirst past its hold mark as a critical one
       if shelterSince absent: shelterSince = tick                // a stretch in shelter (T-1178)
       stretchOut = tick - shelterSince >= WATCH_HOURS hours
       if crit = highest need over its critical threshold and startNeed(id, crit): shelterLeft = true; return
       if want = highest of hunger, thirst, rest over its want threshold and startNeed(id, want, targets in shelterArea(target), rest only where a bed is free there, or on its floor past rest's hold mark or when stretchOut): shelterLeft = true; return
       if want = highest of hunger, thirst past its hold mark and (startNeed(id, want, targets not outdoor and safe) or startNeed(id, want, safe targets)): shelterLeft = true; return   // safe: outside the remembered danger
       if stretchOut and not shelterLeft and shelterTurn(id): shelterLeft = true; return
                                                                // shelterTurn: drink or meal (nearer its want first, thirst on a tie) from safe targets in shelterArea(target), else startHallErrand(seats in shelterArea(target), safe)
       if jobs.holdsShelterWork(id) or (able to work and not day off and jobs.hasUrgent(id, PRIORITY_MAX)):   // under the alert 11 offers a sheltering civilian patient-care jobs, pulls of levers inside its shelter, the levers and wounds it is sent to and jobs done wholly inside it
         jobs.assign(id) unless it holds the job; b.behavior = 'work'; shelterLeft = true; return   // back to 'retreat' when the job ends; a retreating dwarf looks for such a job every tick
       if shelterLeft or stretchOut: shelterSince = tick; shelterLeft = absent   // back from a need or a job, or nothing to take: a new stretch
       b.behavior = 'retreat'; goal = target; return          // otherwise continue; flee has precedence
                                                                // shelterArea(target): the hearth hall when target is one of its tiles, else the non-outdoor tiles around target reached along walker edges without passing a door, hatch, floodgate or drawbridge
  shelterSince = shelterLeft = absent                          // not in shelter: no stretch
  if health.isPatient(id) and (civ or not hostileInSight(id)):
     if criticalHungerOrThirst(id) and not awaitsBandage(id) and startActivity(that need): return   // the patient nobody feeds eats for itself
     b.behavior = 'patient'; goal = bedTile(id), or for a soldier outdoors with no bed roofTile(id) (T-1606), or stay; return   // a soldier on duty fights on while a hostile is in sight; stay while awaitsBandage(id) (combat-and-health.md: a bleeding patient is bandaged where it lies)
  crit = highest need over its critical threshold
  if crit:                                                      startNeed(id, crit); if watchSince: watchLeft = true; return   // interrupts jobs
  if combat.onDuty(id):
    if Worker[id].jobId: jobs.interrupt(id, keepProgress = true)       // a soldier on duty steps no job; it returns to the board
    want = highest need with an errand (not purpose) over its want threshold, or scheduled sleep
    asks = combat.raidCall() for a squad on 'active' or under Watch, else 'none'   // 16 § Squads, Up for a raid
    if asks == 'up' or (asks == 'turns' and not squadSpares(id)): want = the highest of hunger, thirst and, at 'turns', a rest past its hold mark; no scheduled sleep
    inside = combat.insideCall(id)                                  // 16 § Squads, A foe inside the doors: every soldier on duty; 'turns' as asks == 'turns'
    if inside in ('up', 'near'): want = the highest of hunger, thirst and rest past its hold mark; no scheduled sleep; relieved = false
    active = squad.mode == 'active' or alert != 'calm'                 // an alert treats every squad as active
    pressing = a want of hunger, thirst or rest past its hold mark (HOLD_MARK_SHARE of the way from want to critical)
    ordered = alert != 'calm' and hasExplicitOrder(squad)           // a watch (T-1176); off it: watchSince = watchLeft = absent
    if ordered and watchSince absent: watchSince = tick
    relieved = ordered and tick - watchSince >= WATCH_HOURS hours and asks != 'up' and squadSpares(id) and not raid
                                                                // squadSpares: the other fit members of the squad with behavior 'duty' >= floor(fit members / 2), T-1555
                                                                // raid (lazy): a hostile of a party, up, not stealthed or caged, that walks to id, within WATCH_FOE_TILES steps of way
    if ordered and watchLeft and not relieved: watchSince = tick; watchLeft = absent   // back from a need: a new watch
    seen = active ? hostilesInSight(id) : []                        // scanned lazily, only when nothing else decides; a held combat target is not sight
    engaged = some h in seen: comesAt(id, h)                         // 16 soldierReaches: its walker label at h's tile or beside it, or h in its launcher's range and line of fire
    dutyHolds = (health.isPatient(id) and hostileInSight(id)) or (want and ((((ordered and not relieved) or (not ordered and seen)) and not pressing) or engaged))
    if dutyHolds:                                               b.behavior = 'duty'; return
    safe = targets outside remembered danger, and while seen: none within PERCEPTION_RADIUS (two levels) of an h in seen that hostileReaches(h, tile)
    if want:                                                    // ordered and raid: only the wants past their hold marks
                                                                startNeed(id, want, safe targets); if ordered: watchLeft = true; return
    if relieved and not engaged and not (combat.targetOf(id) and comesAt(id, combat.targetOf(id))):
      if not watchLeft and startNeed(id, thirst or hunger, whichever nearer its want; else a hall sit; safe targets): watchLeft = true; return
      watchSince = tick; watchLeft = absent                           // nothing to take, or back from its turn: a new watch
    b.behavior = 'duty'; return                                     // hourly: a soldier on duty under an order with no watch begun, or one run out, selects again
  want = highest of hunger, thirst, rest over its want threshold
  if want and not (jobs.hasUrgent(id, NEED_DEFER_PRIORITY) or combat.bringsIn(id)):    startNeed(id, want, targets outside remembered danger); return
  if not want and not jobs.hasUrgent(id, NEED_DEFER_PRIORITY) and max(N.social, N.comfort, N.joy) >= LEISURE_MARK and tick >= hallRetryUntil[id]:
    seat = nearest free chair on a reachable hearth-hall tile, else nearest reachable hall tile; if seat: plan = sit there SIT_TICKS, hall = true; return
  if coldHours >= COLD_WORK_HOURS and idle place roofed and reachable and (no job ? no patient calls : job is 'working', interruptible, not patient care):
    jobs.interrupt(id, keepProgress = true); b.behavior = 'idle'; goal = that place; return   // "Warming up"; takes no work until coldHours ends (hourly: +1 outdoors below COLD_INJURY_C, else absent)
  if able to work: jobs.assign(id); b.behavior = 'work'; return   // queue; 11 skips targets inside remembered danger and answers later this tick
  leisureOrIdle(id, workOpen = false)                             // a day off, a wound, a child with no hauling
leisureOrIdle(id, workOpen):                                      // also from tickDwarf when 11 answered nothing, with workOpen = jobs.hasWork(id)
  if not workOpen:
    if talks[id] and tick < talks[id].until: plan = stay here until talks[id].until; b.behavior = 'need'; return
    if alert == 'calm': for entry in buildings.remembered(), oldest first: if mourns(id, entry.dwarfId) and not visited: plan = stand beside entry's coffin or slab GRAVE_VISIT_TICKS, then emit SatWithTheDead; b.behavior = 'need'; return   // 10 § Mourning
    leisure = highest of social, comfort, joy over its want threshold
    if leisure:                                                 startNeed(id, leisure, targets outside remembered danger); return
  b.behavior = 'idle'; goal = hallStand(id), else wagonStand(id) when idleGoal(id) is the saved wagonTile, else idleGoal(id) (hearthHallTile(id) or the wagon's stand-in out of the cold or saved wagonTile) or currentTile(id); activityEnd = tick + IDLE_TICKS; emit DwarfIdle once per stretch without a job (clear after real work)
startNeed(id, need):
  switch need:
    hunger:  it = items.findItem({edible: true}, pos, 'walker', {reservable: true}) preferring category food/meal; if none: emit Starving? (only at 100); b.behavior='idle'; return
             reserve it; plan: walk to it, pick up, walk to nearest dining seat within DINING_SEARCH_RADIUS (else eat in place), EAT_TICKS, consume 1, N.hunger -= (meal ? 100 : 70), emit MealEaten
             at a table: relief = seat room tier ≥ decent ? 40 : seat in hearth hall ? 20 : 0; if relief: N.comfort -= relief; emit Sat
             hearthTime(id, EAT_TICKS)
    thirst:  barrel = find reservable drink directly in a stockpiled barrel, else nearest working well, else reachable water (level ≥ 1, not magma or frozen); if none: reachable loose alcohol
             water: horizontal radius 32, z−8..z+8; rank horizontal Chebyshev + |dz|*Z_DISTANCE_WEIGHT, ties by stand tile
             plan: walk adjacent, DRINK_TICKS, consume 1 unit (barrel) ; N.thirst -= 100/80; emit DrankAlcohol{group, aged}/DrankWater{outdoors}; hearthTime(id, DRINK_TICKS)
             spirits (group spirits): tipsyUntil[id] = tick + TIPSY_TICKS (10 § Tipsy)
    rest:    bed = ownBed if not held by another dwarf, else live freeUnassignedBed, else hearthHallFloor or here; save its id in plan.itemId to hold it immediately; walk, sleep until N.rest <= 0 or SLEEP_HOURS elapsed (−15/hour from the start of the activity, the walk included; a sleep may end on arrival); release hold and emit Slept
             if the bed disappears or another saved holder wins its hold: abandon the activity and reselect; waking, abandonment and death release the hold
    social:  plan: walk to the nearest hearth hall / meeting area tile within 2 of a dwarf with canTalk, else the nearest; wait up to 200 ticks for another dwarf within 2; nobody: no social errand until tick + LEISURE_RETRY_TICKS; choose living awake partners on the same level within Chebyshev 2 (friends then id); if found: TALK_TICKS without interrupting the partner, N.social -= 40 (60 friends; twice that for a tipsy dwarf), relationships.talk++; emit Talked
    comfort: chair = best-tier free chair reachable; plan: walk, sit SIT_TICKS, N.comfort -= 40 (hearth hall floor: 20); emit Sat; hearthTime(id, SIT_TICKS)
             hall errand only: every TALK_CHECK_TICKS while seated, if no partner yet, N.social >= want and no talk in passing: partner = friend first, then lowest id, among dwarves within 2 on this level not asleep
                               at the end: if partner alive and no talk in passing: relieve both, relationships.talk++, emit Talked
                               then if no talk in passing and max(N.social, N.comfort, N.joy) >= LEISURE_MARK: hallRetryUntil[id] = tick + LEISURE_RETRY_TICKS
    purpose: (no activity: relieved by work) → treat as idle
    joy:     plan: walk to hearth hall, stay HEARTH_VISIT_TICKS; N.joy -= 30; emit HearthVisited
  b.behavior = 'need'
  when a hunger, thirst, comfort or joy plan finishes and talks[id] is still running: plan = stay here until talks[id].until
hearthTime(id, ticks):                                            // only on a hearth-hall tile
  hearthTicks[id] += ticks; if hearthTicks[id] >= HEARTH_VISIT_TICKS: delete hearthTicks[id]; N.joy -= 30; emit HearthVisited
passingTalks():                                                   // 10's tick, before the brains, when tick % TALK_CHECK_TICKS == 0
  canTalk(d) = alive and conscious and not asleep and no walk under way
  for each talk (a < b), ascending a:
    together = canTalk(a) and canTalk(b) and same level and Chebyshev distance <= 2
    if together and tick < until: continue
    delete the talk; if together: relieve both (40, friends 60), relationships.talk++, emit Talked
  for each dwarf d, ascending id, with N.social >= want, canTalk(d), not in a talk, not on a social errand:
    p = first friend, else first dwarf, among spatial.inRadius(tile(d), 2) ascending id on d's level with canTalk(p), not in a talk, not on a social errand
    if p: talks[d] = talks[p] = { partner, until: tick + TALK_TICKS }
```

Talks in passing, the hearth-hall tick counts, `hallRetryUntil` and `tipsyUntil` are saved with 10's state and omitted when empty. A dead dwarf's talk, count and retry tick are dropped.

Hourly (on `HourPassed`): apply the rates in 10's Needs table, clamping 0..100. `endFactor = (150 − Endurance)/100` scales only hunger and awake rest; weather alone scales thirst, and sleeping rest uses the unscaled relief rate. Crossing a threshold sets a saved `interruptFlag`; critical crossing emits `NeedCritical`. Sleep schedule: at `sleepStartHour` with `N.rest > SLEEP_NEED_MIN` (40) set `interruptFlag` and prefer `rest`. A dwarf on `duty` with a hunger, thirst or rest past its hold mark, or in `retreat` with its rest past it or a hunger or thirst past it that something it reaches would serve, sets `interruptFlag` each hour (10 § Behavior selection steps 2 and 5), and so does a dwarf in `retreat` whose stretch in shelter has run out (`tick - shelterSince >= WATCH_HOURS` hours, T-1178).

Movement side effects on entering a tile: mist → `DwarfFeltMist` (cooldown), warm spring adjacency → `DwarfNearSpring`, outdoors in bad weather → `DwarfOutdoorsIn` (hourly), miasma → 15 standing check, undiscovered neighbors → 03 discovery, a fine-or-better statue or a masterwork item in view (same room) → `admired_statue` / `SawMasterwork` (per-object memory sets).

The movement handler writes `Brain` thought timers and `Needs` for masterwork joy relief, never tile grids. Mist uses zero as never and otherwise its cooldown; bad-weather thoughts use the saved hour index. Spring adjacency is an entry from outside its same-level 8-neighbourhood.

A food or drink plan validates that its item still exists, is reserved by its dwarf, and remains edible or drinkable before travelling or consuming. Cancellation on death, unconsciousness, flight, weeping, failed travel or rot drops any held meal and releases only that dwarf's reservation, emitting one `ItemReleased`. Cancel before a weeping controller replaces the brain and stop the obsolete walk. Repeated cancellation has no effect. On death, 13 releases any remaining reservation under the removed creature's id, including an older saved orphan with no current plan, without duplicating a release already performed by 10.

Need targets must be reachable; a failed walk blocks that need until `tick + NEED_RETRY_TICKS`, saved in `needRetryUntil`. Recheck only watched shut-out civilian ids when alerts, building state or the derived connectivity revision change. Save their ids. Patient rest without a bed, cornered fighting and duty target the current tile. Idle without an anchor follows the current position. While a soldier's brain behavior is `need` (or `flee`, `retreat`, `patient`), squad positioning and training do not command movement, set a target (a kill order's included) or pair partners; the squad's step skips such a member before its kill-order and perception steps.

On `AttackResolved` with outcome `hit` against a civilian whose behavior is `flee`, from an adjacent attacker on its level that is a wild animal hunting (`Wild.state == 'hunt'`, or `'attack'` with `Wild.defendFrom` unset) or a cavern monster (`Hostile.role == 'cavern_monster'`) with `Motion.speed` at least the civilian's (any other attacker leaves the civilian fleeing), or against a squad member off duty, whatever its behavior, from any adjacent attacker on its level: `threatened[id] = { hostile: attacker, tick, tile: attacker's tile, caught: true }` and set the interrupt flag. A `ThreatNearby` from another hostile leaves a caught record alone; one from the same hostile refreshes its tick and tile. A fighting civilian (cornered or caught) never paths toward its target (16).

A civilian fight uses `Brain.behaviorUntil` as its saved deadline. Refresh it on melee reach or a recorded attack opportunity, never merely on `ThreatNearby`. A fight with `combat.toothlessFor(id) >= HARMLESS_FIGHT_TICKS` (no blow by the dwarf has done damage) ends at once; the dwarf then sets `gaveUp[id] = { hostile, until: tick + GIVE_UP_TICKS }` and emits `FightGivenUp`. Until `until`, a `ThreatNearby` from that hostile is not recorded and does not interrupt, and its hits do not catch the dwarf. Reaching an escape goal ends the flee behavior without clearing a still-near living hostile's saved last seen tile. Critical need activities can enter that remembered danger and continue across threat scans even when an escape exists; a newly more critical need still cancels them for selection. Noncritical activity searches exclude unsafe resources, beds, water stands, meeting tiles and dining seats, trying safe alternatives. The escape search and combat timeout use 10's tuning constants and safety rules.

Children: `select` skips `duty` and `work` except `haul_to_stockpile` jobs (labors fixed to hauling).

## Animal brain

```
tickAnimal(id): W = Wild[id] or T = Tame[id]
  if W and unconscious(id): return   // it neither thinks nor walks (08, `leave`)
  deadlineDue = W and (eating deadline or saved attack-grace deadline reached)
  if not deadlineDue and tick < lastThink + thinkInterval(id): moveAlongPath(id); return
  lastThink = tick
  threats = perceivedThreats(id)   // per temperament rules in 08
  if T: if T.slaughter or T.assignedTo: (jobs / follow logic) ...
        if trained war and hostile within WAR_ANIMAL_RADIUS of station/owner: combat.setTarget(id, hostile); return
        if T.petOf and owner not in or beside the hearth hall (T-510): if dist(owner) > 5: walkTo(near owner); return   // with its dwarf by the hall, it stands as below (08 § Pets)
        resting = grazer outside its pasture (by its walk's target while it walks, else its tile: T-1380), a grazing ground (after the hall), and the pasture resting (its grass under its rest mark, not outdoors in winter): it is treated below as having no pasture, its assignment kept, and passes over the pasture's grass, eating none it walks across (08 § Pastures and feeding, Resting)
        brokeOut = not resting, grazer with a pasture, (T.condition > 40 or outside it, as for resting), a grazing ground (after the hall), and no grass or grazable shrub in the pasture that it may eat: it is treated below as having no pasture, its assignment kept; PastureBrokenOut once per pasture per season (08 § Pastures and feeding, Breaking out)
        comeIn = grazer with no pasture, a hearth hall and a wagon tile, and (night or alert above calm or a threat outdoors within TAME_GRAZE_WARY_RADIUS of the wagon), and its hall tile in its own region (T-683)
        if grazer and not comeIn: if T.condition > 40 and grass tile within pasture (or within 6 if no pasture) with the animal's region label (the tile it is already walking to while that tile still qualifies; a tile whose walk came back unreachable is skipped for `GRAZE_SKIP_TICKS`): walkTo(grass); on arrival: if the tile is unclaimed, claim it and eatGrass (GrassGrazed, condition -= 25); return. A claimed tile is skipped, when choosing grass and on arrival
        if no pasture and no hearth hall (T-675): amble about the wagon (08 § Tame behavior, *Before the hall*: hashed roll TAME_AMBLE_PERMILLE, hashed tile within TAME_AMBLE_RADIUS, a cat CAT_ROAM_RADIUS, a grazer prefers grass, clear of seen hostiles); return
        if grazer with no pasture, a hearth hall and a wagon tile, and not comeIn (T-683): amble about the wagon as before the hall; return   // by day, or shut out
        if cat, day and calm alert (T-683): amble about the cats' corner within CAT_ROAM_RADIUS, its level only, never outdoors; return
        wander within pasture or near hearth; return
  if W.pendingMeal: moveAlongPath(id); return  // await the corpse notification
  if W.mealId and W.state in {idle, wander, hunt}: W.state = eat; W.stateUntil = 0
  switch W.state:
    idle:   if threats (timid; neutral-attacked; none for territorial or aggressive): W.state = 'flee'
            else if aggressive carnivore and W.hungry and quarry(id): W.state='hunt'; combat.setTarget(id, quarry(id))
            else if (territorial and dwarf within TERRITORY_RADIUS) or (aggressive and dwarf within APPROACH_RADIUS): W.state='attack'; W.defendFrom = tile; combat.setTarget
            else if restTime(species): W.state='sleep'; W.stateUntil = tick + 600
            else if grazer and grass within 6: W.state='graze' else W.state='wander'
    graze:  walk to grass; on arrival GrassGrazed; wait GRAZE_TICKS; state='idle'
    wander: walk to random tile within WANDER_RADIUS of homeChunk; on arrival or WANDER_TIMEOUT_TICKS: 'idle'
    flee:   goal = argmax over tiles within perception of Σ dist to threats (sampled 8 directions × 6 steps); if edge within perception: 'leave'; after FLEE_TICKS with no threat: 'idle'
    hunt:   if not W.hungry: 'idle'
            target = combat.targetOf(id) if alive else quarry(id); none or on another level: 'idle'
            if animal target no longer meets the pack size limit: clear target; 'idle'
            combat.setTarget(id, target); adjacent: 'attack' else walk to it
    attack: (16 drives); if blood < fleeBlood and not aggressive: 'flee'
            if target dead/gone or animal-quarry size no longer eligible: 'idle' (no new target here)
            if W.defendFrom and (dist(target, W.defendFrom) > provoke radius or other level or target unconscious): clear target; W.state = 'wander' (WANDER_TIMEOUT_TICKS)
            if target unseen (species range, same level, line of sight): save first unseen tick; at ATTACK_PERCEPTION_GRACE_TICKS unseen: 'idle'
            else clear unseen tick; 16 does not apply its generic perception cutoff to this wild attack
    eat:    walk to saved ground corpse; on arrival stateUntil = tick + EAT_CORPSE_TICKS; at deadline consume corpse through 13, clear meal and idle
            missing, carried-away or unreachable corpse: clear meal and idle, with no consumption
    on AttackResolved against an aggressive W in idle/graze/wander/eat (T-538): if blood < species fleeBlood: 'flee' from the striker
            else W.state='attack'; W.defendFrom = striker's tile; combat.setTarget(id, striker)   // it fears no attacker
    on CreatureDied with killerId = a hungry predator: W.hungry = false for it and every member of its pack; for each newly fed member in hunt or attack without defendFrom, clear combat target and stopWalking
  quarry(id):   // pack = wild animals of the species with the same arrivedTick
    q = target of a hungry pack member in 'hunt' (or in an 'attack' without defendFrom), ascending member id
    if q: return q if within perception and visible and still eligible, else none
    members(q) = living members of this pack perceiving q (same level, range and line of sight), including id, capped at PREY_PACK_MAX_MEMBERS
    prey = animals (Wild or Tame) within perception and visible, not carnivore, size < own size × 0.8 × members(prey)
    return nearest prey (Chebyshev, then id), else nearest visible dwarf within perception, else none
    sleep:  stay; if threat: 'flee'/'attack'; at stateUntil: 'idle'
            on AttackResolved with outcome hit against it (at once, not at a think): blood < fleeBlood and not aggressive: 'flee' from the attacker; else territorial and attacker alive: 'attack' with W.defendFrom = tile, combat.setTarget(id, attacker); else aggressive and attacker alive: 'attack' with W.defendFrom = attacker's tile (T-538); else 'idle' with stateUntil = tick (no idle wait)
            on AttackResolved with outcome miss/parried/blocked against it (T-540): the same, on a roll of noiseChance(NOISE_MISS_PERMILLE, 0)
            every think with (tick + id) % NOISE_LISTEN_TICKS == 0: each conscious dwarf within NOISE_RADIUS on its level, ascending id, rolls noiseChance(metal armour or shield ? NOISE_DWARF_METAL_PERMILLE : NOISE_DWARF_PERMILLE, dist); the first that wakes it: wakeToNoise(dwarf)
            on AttackResolved against another creature within NOISE_RADIUS of it, same level (T-540): roll noiseChance(NOISE_FIGHT_PERMILLE, dist to the struck creature); woken: wakeToNoise(attacker)
            wakeToNoise(src): blood < fleeBlood (aggressive: its own percent): 'flee' from src; else 'idle' with the ordinary idle wait
            noiseChance(loud, d) = d > NOISE_RADIUS ? 0 : floor(loud * (NOISE_RADIUS + 1 - max(1, d)) / NOISE_RADIUS), divided by HEAVY_SLEEPER_NOISE_DIVISOR for W.heavySleeper; a roll is drawn only when it is above 0
    leave:  walk to nearest edge tile; on arrival: despawn (AnimalLeft); no edge tile it can come to: despawn unless a dwarf on its level sees it within NEAR_DWARF_RADIUS, else run as in flee from the threats, or from him
  moveAlongPath(id)
```

Tame animals use `WILD_THINK_TICKS` between ordinary thinks. Only grazers accumulate hourly condition or seek grass; the other diets forage abstractly.

At first breach, initialize nonzero fauna from content once per cavern tier, under species and global caps; save the completed tier. Zero initial populations consume no randomness.

Daily: spawning per 08 (edge tiles at `SPAWN_MIN_DISTANCE` from dwarves), breeding rolls, product timers, condition and starvation, lifetime and cap checks (`leave`).

A hungry wild killer saves the victim id while waiting for `CorpseCreated`; its pack is fed and hunting targets and paths are cleared at the kill as usual. The notification associates the killer with the corpse item. A genuine defending attack, flee or leave keeps precedence; a waiting meal resumes from idle/wander. Save the grace start, pending victim, meal item and eating deadline in `Wild`. The waiting-for-corpse boundary and the middle of eating survive save/load; an eating or attack-grace deadline is checked even when an ordinary think is not due.

## Hostile party AI (party every 50 ticks; members every tick)

```
partyThink(P):
  if P.state == 'retreat': shutInThink(P): shutIn.who = members awake with no way to any edge but through the hall's works; whoever was in it and has a way now: lay down by the hall's word, P.stateSince = tick; those in it are left out of the next line   // 18 § Party AI, Shut in
  if P.state == 'retreat' and tick - P.stateSince >= RETREAT_GIVE_UP_DAYS * TICKS_PER_DAY and not beset(P) (a dwarf is at one of it that has no way to any edge; RETREAT_FOUGHT_DAYS more at the most): despawn every member awake through the departure path and leave the unconscious behind (18 § Party AI); return
  alive = P.members.filter(alive and conscious); if alive.length == 0: living unconscious survivors retreat; only no living survivors ends the party; return
  if P.state != 'retreat': count a caged or down member no event counted (18 § Morale); leaderless = P.captainIds non-empty and no captain in alive; once leaderless: P.morale -= MORALE_CAPTAIN_LOST
  if P.state != 'retreat' and ((P.members.length - alive.length) * 100 / P.members.length >= RETREAT_LOSS_PERCENT or P.morale <= MORALE_BREAK or (leaderless and P.state != 'engage' and P.morale < MORALE_BREAK_LEADERLESS)): P.state='retreat'; outcome = P.loot.length ? 'looted' : 'repelled'
  if P.wary and P.leaderId is a captain: P.leaderId = the first standing member of role warriors, else (once ARRIVAL_TICKS have passed) the first that is no captain and no catapult   // 18 § Party AI, Heard of the gateway
  when a door, a wall or a lock gives, a tunnel breaks through or a charge goes off, and as P leaves engage: P asks for its way again (walkUnreachable = false)
  switch P.state:
    approach: for a thief, chooseGoal each threats tick; if no quarry, wait hidden at arrival, then retreat with withdrew at THIEF_WAIT_DAYS after arrival; reaching an empty goal never counts as theft; return
              goal = chooseGoal(P); if goal unreachable: P.goalTile = pathing.nearestReachable(leaderPos, hearthTile, cls, 3000); P.state = 'loiter'? (only after reaching the nearest tile)
              if not P.stalled and any revealed ambush member (or any member of another non-thief party) perceives a reachable fortress creature: clear goalIdleSince; P.state = 'engage'; P.stateSince = tick
              else if leader on or adjacent to goal (except thieves and a mindless party): begin goalIdleSince if absent; after ENGAGE_IDLE_TICKS enter loiter
              else: clear goalIdleSince
    engage:   P.foughtSince ??= tick   // moved on to the tick of each casualty of the fight, either side (18 § Morale's count); never cleared
              if the party is not mindless and tick - P.foughtSince >= ENGAGE_STALEMATE_TICKS: P.state = 'loiter'; P.stalled = true; return   // a stalemate
              if no member has a target for ENGAGE_IDLE_TICKS: P.state = 'approach'
              else (if the party is not mindless): P.blowSince = max(P.blowSince ?? tick, each member's 16 lastEngagementTick, tick if a member breaks a door)
                if tick - P.blowSince >= ENGAGE_STALL_TICKS: P.state = 'loiter'; P.stalled = true   // it sees what it cannot strike
              (out of engage, P.blowSince is cleared)
    loiter:   if the goal is unreachable, nobody opens things and no way home but through the hall's works for SHUT_IN_LOOK_TICKS: P.state = 'retreat'   // caught between two gates
              if not P.stalled and a member perceives a reachable fortress creature: P.state = 'engage'
              if P is a raid or siege and its goal is unreachable: after WRECK_LOOK_TICKS with no breaker at work and no member in the hall, survey what stands outside once, emit RaidShutOut, and keep up to WRECK_BANDS bands out at it;
                its share wrecked, or WRECK_NOTHING_TICKS after finding nothing: P.state = 'retreat', as below   // 18 § Siege breakers, Wrecking
                P.frost.ticks >= FROST_PATIENCE_TICKS and nothing outside, or all that is left in its bands' hands: P.state = 'retreat'; the last bands finish and follow   // 18 § Party AI, Freezing
              if P is an ambush or bandits, P.frost.ticks >= FROST_PATIENCE_TICKS and no member is at a door: P.state = 'retreat'
              if P.frost.now and it is not told (an ambush only once sprung): emit PartyFreezing
              if tick - P.stateSince > LOITER_DAYS(P.purpose) * TICKS_PER_DAY: P.state = 'retreat'; outcome = P.loot.length ? 'looted' : 'withdrew'
    retreat:  if all members despawned or dead: P.state='gone'; emit RaidEnded{outcome}
chooseGoal(P): thief → most valuable reachable unattended item / small tame animal (outdoors preferred); bandits → nearest stockpile tile; ambush → nearest outdoor dwarf; raid/siege → hearth tile (or wagon, or nearest fortress building); a mindless party (every living member's species `mindless`: mindlessParty) → nearest fortress creature, chosen again after ENGAGE_IDLE_TICKS at an empty goal or one it cannot come at, never loiter
memberThink(m): P = party(m); H = Hostile[m]
  if m is a rockgnaw: loose, turn on the nearest creature within ROCKGNAW_LOOSE_RADIUS, and at ROCKGNAW_LOOSE_TICKS emit RockgnawGone and leave; chained with no standing driver (its party not retreating), slip its chain (RockgnawLoose); return either way (18 § Siege breakers, the rockgnaw)
  if H.stealthed and spotted(m): for an ambush, spring the whole party once; otherwise H.stealthed = false; H.spotted = true; emit ThiefSpotted for a thief
  if P.state == 'retreat' and m is in P.shutIn.who: fight whoever is in reach (none under the hall's word), else shutInStep: work at the way out or stand before it; return
  if P.state == 'retreat': at RETREAT_GIVE_UP_DAYS, unless beset(P), despawn one awake (with no way to any edge its loot falls on its tile first), leave an unconscious one behind; never a caged one
                           otherwise clear combat target on beginning retreat; save one selected exit and progress clock, retaining the exit through geometric tie changes
                           if distance improves: save bestDistance and progressSince
                           after RETREAT_STUCK_TICKS without improvement: choose nearest reachable passable tile on any edge by own movement class, distance, then tile index
                           if at any edge: despawn (loot goes with them: ThiefEscaped per item); otherwise walk to the selected exit; return
  if P has morale and is not mindless and m's species is not mindless and P.state != 'retreat' and not H.nerveLost and P.morale < nerve(m): H.nerveLost = true; drop m's loot on its tile; emit HostileFled{nerve: true}; morale -= the fled share; check the party
  if (H.nerveLost or blood(m) < fleeBlood(species)) and not (P is a mindless party) and m's species is not mindless and faction != 'deep': flee to edge (a flight's first tick costs the fled share); emit HostileFled; return
  if P's powder charge's fuse burns and m stands within POWDER_STEP_BACK of its face: walk to the step-back tile; return (18 § Siege breakers, the powder crew)
  if P.purpose == 'beast': beastThink(m); return       // 18 § Great beasts: leave when driven off, sated or its days are up; struck, fight; else sleep, hunt a pastured animal, or go to what its aim wants, all under the open sky until struck
  target = nearest fortress creature within perception (archers prefer soldiers; reachability by m's own movement class); keep combat.targetOf(m) instead while it is still a valid choice no farther than target (an archer still trades a non-soldier for a soldier); if target: combat.setTarget(m, target); a reachable target takes an approaching or (non-archer) loitering party that has not stalled into engage; return
  if combat.targetOf(m) != 0: return        // a held target survives losing sight of it; 16 drops it
  if m is of a ram crew and the goal is unreachable: walk to the plan's face, and its lead emits DoorBreakAttempt { ram } each tick both stand beside it (18 § Siege breakers); return
  if m is the picklock and the goal is unreachable: walk to the plan's lock (stopping at a wrong door it comes by), and beside it pick a tick; heard by a guard animal or in candle light, lose its nerve; when the lock gives, emit LockPicked (18 § Siege breakers, T-823); return
  if m is the party's first standing sapper: once dug through and the tunnel's end is of the party's region, emit TunnelBroke and the party goes back to approach; else while the goal is unreachable: plan the tunnel (planTunnel) unless the plan holds, walk to the tile before the next, dig a tick, sound it (TunnelHeard, TunnelClose), and at SAPPER_DIG_TICKS cut the tile through terrain.setKind (18 § Siege breakers, diggers, T-824); return
  if m is the party's chained rockgnaw: once through, walk to the goal while the party approaches; else dig as a digger, but only with its driver within ROCKGNAW_DRIVE_RADIUS, try its chain at the first stroke of each day (slipsOnDay), and wait at an engraved face while its driver defaces it (18 § Siege breakers, the rockgnaw, T-825); return
  if m is a driver and its party's rockgnaw is chained and digging: walk behind the beast; return
  if m is of a powder crew (blaster or porter), the goal is unreachable and its porter stands with the kegs: the packer (the blaster, else the porter) plans the face from the outdoor loiter tile (planCharge: doors, then built walls and a raised drawbridge's span, then thin rock) unless it stands, walks to its stand while the porter keeps beside it, and packs a tick (the first rolls the misfire and emits PowderPacking); water beside the face drowns it (PowderDrowned); at the misfire point it blasts early (PowderMisfired); fully packed, it lays the charge with 03, its fuse lit (PowderFuseLit) (18 § Siege breakers, the powder crew, T-826); return
  if P.state in {engage, loiter}: if breaksDoors(m) and adjacent locked door on the way to the goal, other than H.leftFaceId (a dropped ram's face, T-852): emit DoorBreakAttempt each tick (14 counts the door material's break time); return
                                  if item within LOOT_RADIUS unattended and m carries nothing: pick up (P.loot.push); return
  if m == P.leaderId: walkTo(P.goalTile, 'combat'), but a captain of a wary party stands while ARRIVAL_TICKS last
  else if P.state == loiter and not breaksDoors(m) and m can reach its loiter place: walkTo(place, 'combat') unless on it   // 18 § Party AI, Loiter: places = walker steps outward from P.goalTile on its level within FOLLOW_RADIUS, never onto or through a door's tile; the leader's tile is no place; non-leader k of n takes places[min(T-1, floor(k / max(CROWD_FREE, ceil(n / T))))]
  else: if dist(m, leader) > FOLLOW_RADIUS: walkTo(leader's tile)   // at its own speed: 22 § Movement helper, A target that moves
spotted(m): conscious dwarf within SPOT_RADIUS, or conscious war/hunting-trained animal of an eligible trainable species within SPOT_RADIUS_DOG, with lineOfSight, or a trap trigger
```

An unrelated `TilesChanged` does not restart loiter at a reachable empty goal; only a previously unreachable goal becoming reachable returns it to approach. Spotting an already retreating thief does not restart its deadline. The party idle clock and member retreat progress are saved with their components; absent fields begin tracking on the next decision without resetting the saved party retreat deadline.

Each threat step builds one ascending-id snapshot of the living, conscious fortress creatures (position, soldier status, spotting radius) and shares it across the member decisions; the party cadence step builds its own, and a direct target or spotting query builds a fresh one. Each hostile's own distance, line-of-sight and tie rules are unchanged by the sharing.

Only a departing item holder emits its ThiefEscaped; other members' held items stay. Unconscious survivors trigger retreat (except a mindless party, which never retreats), not a wiped ending. On a member escaping with loot, add to the party's saved escapedLootCount when emitting ThiefEscaped: the item's stack count (at least 1), or 1 for a stolen animal. At party end, any recorded loot escape makes the outcome looted even if remaining members die. Held loot that never left does not qualify; otherwise resolve wiped, repelled or withdrew from the actual ending and retreat reason. Missing escape counts in older saves mean zero.

Ambush arrival emits no `RaidArrived`; all members start stealthed, independent of species. Creature and trap spotting share one reveal: save `ambushSprung`, clear stealth and set spotted on every living member, enter engage, then emit one `AmbushSprung`. Trap triggering may clear the victim's stealth before its queued event is delivered; the party reveal guard uses `ambushSprung`, independent of that victim flag. Late spawns read the reveal flag and arrive already visible; a restored flag prevents another reveal announcement. Hidden ambush members cannot start an engagement by perception alone, including during loiter.

Thief specifics: on reaching the goal item: pick up (`P.loot`), `P.state = 'retreat'`; if spotted before pickup: retreat empty. The dead who rise (`threats/risings.ts`): at dusk each row of `risings` whose trait the map has and whose night it is raises its count on random tiles of its ground; at sunrise (`HourPassed`) every `dawnbound` creature, but one whose rows are all of another season, dies by 17's `killCreature` with `cause: dawn` and `noCorpse`, so 13 makes no corpse, and leaves its row's `bones`.

On `CavernBreached`, change each living sleeping monster of that cavern to `wander` and emit `MonsterSpawned { id, cavern }` once for it; leave already-awake monsters and other caverns unchanged, except an `unheralded` one that can now walk to the fortress. Each `MonsterSpawned` of a monster that cannot walk to the fortress then (no fortress dwarf's walker label is its own) sets `unheralded`; on `TilesChanged`, each `unheralded` monster that now can emits its `MonsterSpawned` and clears the flag (18 § Cavern monsters).

Cavern monsters: `Wild`-like idle/wander within the cavern, its band and the ground under it; aggressive ones every think take the nearest fortress creature of their own walker label within `CAVE_SEEK_RADIUS` tiles and set targets (none for `CAVE_BALK_TICKS` after a walk that found no way); return after `CAVE_RETURN_TICKS` without a target. Hollow-born: target = nearest fortress creature on the map, taken when they have none. Every `THREATS_CADENCE` ticks each looks whether it is shut out (`lookForWay`, `threats/hollow-doors.ts`):

```
look(h, target):
  if walker labels join h and target, and `large` labels do too: open          // no door is in the labels of `large`
  ground = tiles h walks to, its own mover, at most SHUT_DOOR_SEARCH           // one search a tick for all who stand together
  if target in ground: open
  if some fortress creature in ground: target = the nearest of them; open
  for q in fortress creatures, the nearest first, q not in `closed`:
    way = wayIn(q, ground)                                                     // from q outward, doors passed through whatever their lock
    if way has a door: h.way = { stand, door }; return
    closed += the tiles that search saw                                        // the hall is searched once, not once a dwarf
  h.way = { stand: nearestReachable(q0, DOOR_NEAR_SEARCH) or here, door: 0 }   // rock, a wall, a hatch

each tick with h.way:
  a fortress creature at arm's length, or the door gone: delete h.way; go for the target again
  beside the door and breaksDoors: not hidden any more; DoorBreakAttempt       // the first one tells the hall: HollowAtDoor
  else walkTo(stand)
```

While `h.way` is set it holds no combat target, so 16 does not walk it into the shut door.

Animal loot saves its carrier in Party.animalCarriers and has neither Position nor a spatial entry while held; pickup stops its movement. Only its carrier reports its escape. CreatureDied restores the carrier's stolen animals at the recorded death tile through the movement/spatial API, then clears their party loot and carrier entries.

## Caravan AI (party every 50 ticks; members every tick)

`arrive (each member on an edge tile that walks to a depot, 20 § Movement step 1) → toDepot (leader path to depot's south entrance tile; members follow) → unload (goods from pack animals into the depot container) → wait (CARAVAN_STAY_DAYS) → pack → leave (walk to edge, despawn)`. On `AttackResolved` against any member (but a missile of the fortress's gone astray, 20 § Movement step 5): the party goes to `leave`; guards set targets on the attacker's faction for the first `CARAVAN_GUARD_FIGHT_DAYS` of the leave, then walk out; merchants and animals `flee` to the edge; after `CARAVAN_LEAVE_DAYS` of `leave` the caravan departs with whoever is left (20 § Movement); if a merchant dies: `pack` immediately with whatever goods are in pack animals still alive; goods in the depot stay (`CaravanLost`).

A requested trade job belongs to the current depot stay: cancel it on packing, attack-driven departure or final departure. While it waits, compare its assigned and claimed worker with the living Broker whose trading labor is enabled; reissue for that Broker, or any trading worker if none is eligible, retaining priority. Title changes and deaths repair it at event dispatch; the job producer also checks labor changes before assignment. Repeated `TradeOpen` repairs the same request. A completion with an ineligible worker opens no session and requests a replacement in the job producer phase, after the old job has been removed.
