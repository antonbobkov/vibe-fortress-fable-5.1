/**
 * T-1840's follow-up: a raid of a played hall followed from the order to ten days after it is home. A measurement, not a gate: it runs
 * only with `RAID` set to a JSON {@link Ask}, and writes its story to `RAID_OUT`.
 *
 *   RAID='{"save":"x.deepholm","place":"beast_lair:2216","squads":["The Hearthguard"]}' RAID_OUT=out/scratch/x.txt \
 *     npx vitest run -c vitest.perf.config.ts test/perf/raid_after_probe.test.ts
 *
 * With `loads`, the game is saved at each stage of the raid, and each save is loaded and played to the end beside the
 * hashes of the game that was never loaded: where one parts from it, the first tick and what differs are written down.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame, saveGame } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { Pocket } from '@app/pocket';
import { SortieTrials, turnBackAt } from '@app/sortie-record';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { Command } from '@core/commands';
import type { GameEvent } from '@core/events';
import { fightSeed, trialEnd, type TrialEnd } from '@core/reckoning';
import type { EntityId } from '@core/types';
import { compressor } from '@platform/compress';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { CombatReader } from '@systems/combat/reader';
import type { DwarvesReader } from '@systems/dwarves/reader';
import type { ItemsReader } from '@systems/items/reader';
import type { JobsReader } from '@systems/jobs';
import type { SortieOrder, SortiesReader, SortieView } from '@systems/sorties';
import { DRINK, FOOD } from '@systems/sorties/rules';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { registry } from '../unit/ui/ui-fixture';
import { checkInvariants } from '../scenarios/invariants';
import { startShadow } from '../scenarios/save-shadow';

interface Ask {
  readonly save: string;
  readonly place: string;
  /** By name; the first with anybody in it otherwise. */
  readonly squads?: readonly string[];
  readonly medic?: boolean;
  readonly way?: 'storm' | 'sneak';
  readonly turnBack?: SortieOrder['turnBack'];
  /** Ticks to let go by before the order. */
  readonly wait?: number;
  /** Days to go on after the count at the gate. */
  readonly after?: number;
  /** Load at each stage. */
  readonly loads?: boolean;
  /** A party of 18's own schedule (`raid`, `bandits`, `siege`) is due so many ticks after a state of the raid begins. */
  readonly foe?: { readonly kind: string; readonly at?: SortieView['state']; readonly after?: number; /** Or at this tick. */ readonly on?: number };
  /** Nobody is sent: the same days of the same hall, to compare with. */
  readonly stays?: true;
  /** The player sends the civilians to shelter and wakes the squads when they come. */
  readonly shelters?: true;
  /** The odds: so many fights on the seeds of trials, and as many on those of other worlds' real raids. */
  readonly odds?: number;
  /** Stop when the fight is over. */
  readonly brief?: true;
}

const ASK = JSON.parse(process.env['RAID'] ?? 'null') as Ask | null;
const OUT = process.env['RAID_OUT'] ?? 'out/scratch/raid.txt';
const EVERY = 100;

const sorties = (g: HeadlessGame): SortiesReader => g.world.readers.of<SortiesReader>('27');
const say = (text: string): void => appendFileSync(OUT, `${text}\n`);
const nameOf = (g: HeadlessGame, id: EntityId): string => g.world.entities.get(id, C.Creature)?.name ?? `#${id}`;

function orderFor(g: HeadlessGame, ask: Ask): SortieOrder {
  const choices = sorties(g).choices();
  const names = new Map(g.world.readers.of<CombatReader>('16').squads().map((s) => [s.id, s.name]));
  const squads = ask.squads === undefined ? choices.squads.filter((s) => s.goes.length > 0).slice(0, 1) : choices.squads.filter((s) => ask.squads!.includes(names.get(s.id) ?? ''));
  const medic = ask.medic === true ? choices.hands.filter((h) => h.as.includes('medic')).slice(0, 1).map((h) => h.id) : [];
  const bare: SortieOrder = { place: ask.place, way: ask.way ?? 'storm', squads: squads.map((s) => s.id), members: [], hands: medic, beasts: [], first: [], turnBack: ask.turnBack ?? 'third', confirmed: [] };
  return { ...bare, confirmed: sorties(g).check(bare).confirmations.map((c) => c.id) };
}

/** How the hall is today, in a line or two. */
function today(g: HeadlessGame, party: readonly EntityId[]): string {
  const { entities } = g.world;
  const { readers } = g.world;
  const list = readers.of<DwarvesReader>('10').list();
  const items = readers.of<ItemsReader>('13');
  const patients = list.filter((id) => entities.has(id, C.Patient));
  const bedded = patients.filter((id) => entities.get(id, C.Patient)?.bedId !== 0);
  const mean = (of: (id: EntityId) => number): number => Math.round(list.reduce((sum, id) => sum + of(id), 0) / Math.max(1, list.length));
  const jobs = readers.of<JobsReader>('11').list();
  const squads = readers.of<CombatReader>('16').squads().map((s) => `${s.name.replace('The ', '')} ${s.mode} ${s.members.length}`).join(', ');
  const doing = party.map((id) => {
    if (!entities.alive(id)) return `${nameOf(g, id)} dead`;
    const b = entities.get(id, C.Brain);
    const body = entities.get(id, C.Body);
    const wounds = body?.parts.flatMap((p) => p.wounds) ?? [];
    return `${nameOf(g, id)} ${entities.has(id, C.Away) ? 'AWAY' : `${b?.behavior}:${b?.activity}`}${wounds.length === 0 ? '' : ` w${wounds.length}${wounds.some((w) => w.infected) ? '!' : ''}${wounds.some((w) => w.bleed > 0) ? '~' : ''}`}${entities.has(id, C.Patient) ? (entities.get(id, C.Patient)?.bedId !== 0 ? ' bed' : ' PATIENT-NO-BED') : ''}${body === undefined || (body.conscious && !entities.has(id, C.Patient)) ? '' : ` [${body.conscious ? '' : 'SENSELESS '}pain ${body.pain} blood ${Math.round((100 * body.blood) / body.maxBlood)}% hunger ${entities.get(id, C.Needs)?.hunger} thirst ${entities.get(id, C.Needs)?.thirst}: ${wounds.map((w) => `${w.severity} ${w.type}${w.bandaged ? ' b' : ''}${w.sutured ? ' s' : ''}${w.splinted ? ' sp' : ''} ${w.healRemaining}`).join(', ')}]`}`;
  });
  return `  day ${(g.tick / TICKS_PER_DAY).toFixed(1)}: ${list.length} at home, food ${items.countAvailable(FOOD)}, drink ${items.countAvailable(DRINK)}; patients ${patients.length} (${bedded.length} in bed); hunger ${mean((id) => entities.get(id, C.Needs)?.hunger ?? 0)} thirst ${mean((id) => entities.get(id, C.Needs)?.thirst ?? 0)} rest ${mean((id) => entities.get(id, C.Needs)?.rest ?? 0)} mood ${mean((id) => entities.get(id, C.Mood)?.value ?? 0)}; jobs ${jobs.length}; ${squads}\n    ${doing.join('; ')}`;
}

function depotTiles(g: HeadlessGame): Set<number> {
  const buildings = g.world.readers.of<BuildingsReader>('14');
  return new Set(buildings.depots().flatMap((id) => buildings.get(id)?.footprint ?? []));
}

/** What of a raid should not be there when it is over. */
function leftOver(g: HeadlessGame): string[] {
  const { entities, readers } = g.world;
  const jobs = new Set(readers.of<JobsReader>('11').list().map((j) => j.id));
  const out: string[] = [];
  for (const id of entities.with(C.Away)) out.push(`${nameOf(g, id)} is away still`);
  for (const id of entities.with(C.Item)) {
    const it = entities.get(id, C.Item)!;
    // One who eats or drinks keeps his meal by his own id while he is at it.
    if (it.reservedBy !== 0 && !jobs.has(it.reservedBy) && entities.get(it.reservedBy, C.Brain)?.behavior !== 'need') out.push(`item ${id}, ${it.count} ${registry.table('items').idOf(it.type)}, is kept for ${entities.has(it.reservedBy, C.Creature) ? nameOf(g, it.reservedBy) : `job ${it.reservedBy}`}, and carried by ${it.carriedBy === 0 ? 'nobody' : nameOf(g, it.carriedBy)}`);
    if (it.carriedBy !== 0 && !entities.alive(it.carriedBy)) out.push(`item ${id} is carried by one who is gone`);
    if (it.containerId !== 0 && !entities.alive(it.containerId)) out.push(`item ${id} is in a container that is gone`);
  }
  for (const s of readers.of<CombatReader>('16').squads()) for (const id of s.members) if (!entities.alive(id) || entities.get(id, C.Soldier)?.squadId !== s.id) out.push(`${nameOf(g, id)} is a member of ${s.name} and no soldier of it`);
  const now = sorties(g).current();
  if (now !== undefined) out.push(`the raid is ${now.state}`);
  return [...out, ...checkInvariants(g).filter((f) => !JSON.stringify(f).includes('frozen')).map((f) => JSON.stringify(f).slice(0, 220))];
}

/** Without the numbers that move from day to day. */
const plainly = (finding: string): string => finding.replace(/"tick":\d+/g, '');
const spread = (counts: readonly number[]): string => `${counts.reduce((a, b) => a + b, 0) / counts.length} (${[...counts].sort((a, b) => a - b).join('')})`;
function ends(what: string, list: readonly TrialEnd[]): void {
  const won = list.filter((e) => e.outcome !== 'turned_back' && e.outcome !== 'lost').length;
  say(`${what}: won ${won}, back ${list.filter((e) => e.outcome === 'turned_back').length}, lost ${list.filter((e) => e.outcome === 'lost').length} of ${list.length}; struck down ${spread(list.map((e) => e.down))}; dead or lost ${spread(list.map((e) => e.gone))}`);
}

describe.runIf(ASK !== null)('a raid followed home', () => {
  it('is followed', async () => {
    const ask = ASK as Ask;
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, `${JSON.stringify(ask)}\n`);
    const { game: g } = await loadGame(new Uint8Array(readFileSync(ask.save)), { registry, now: () => 0 });
    g.step(ask.wait ?? 0);
    const order = orderFor(g, ask);
    const check = sorties(g).check(order);
    say(`goes ${check.goes.map((id) => nameOf(g, id)).join(', ')} + ${order.hands.map((id) => nameOf(g, id)).join(', ')}; home ${check.home}; ${JSON.stringify(check.supplies)}; refused: ${check.refusals.map((r) => JSON.stringify(r)).join(' ')}`);
    if (ask.odds !== undefined) {
      const trials = new SortieTrials(g);
      const record = trials.record(order)!;
      ends('the page', Array.from({ length: ask.odds }, (_, k) => trialEnd(new Pocket({ ...record, ...trials.patch(order, k + 1), turnBack: turnBackAt(order.turnBack, check.goes.length + order.hands.length) }).seal())));
    }
    const log = new AnnouncementLog(new Strings(registry), registry);
    log.register(g.world.registrations.announcements);
    g.world.onEvents((events: readonly GameEvent[]) => {
      for (const e of events) {
        const line = log.announce(e, g.world.readers, g.tick);
        if (line !== null && !/ (hits|misses|blocks|parries|dodges) /.test(line.line.text)) say(`    ${(g.tick / TICKS_PER_DAY).toFixed(2)} ${line.line.severity}: ${line.line.text}`);
      }
    });
    const deeds: { tick: number; run: (at: HeadlessGame) => void }[] = [];
    const hashes = new Map<number, string>();
    const saves: { stage: string; tick: number; blob: Uint8Array }[] = [];
    const keep = async (stage: string): Promise<void> => {
      if (ask.loads !== true || saves.some((s) => s.stage === stage)) return;
      saves.push({ stage, tick: g.tick, blob: await saveGame(g, { kind: 'manual', compress: compressor }) });
      say(`  saved: ${stage}, day ${(g.tick / TICKS_PER_DAY).toFixed(2)}`);
    };
    let shelter = false;
    g.world.onEvents((events: readonly GameEvent[]) => {
      if (ask.shelters !== true) return;
      if (events.some((e) => e.type === 'RaidArrived' || e.type === 'RaidEnded')) shelter = true;
    });
    const orders = (at: HeadlessGame): void => {
      const danger = at.world.readers.of<{ activeParties(): readonly EntityId[] }>('18').activeParties().length > 0;
      at.world.applyCommand({ type: 'SetAlert', level: danger ? 'hearth' : 'calm' } as unknown as Command);
      if (danger) for (const s of at.world.readers.of<CombatReader>('16').squads()) at.world.applyCommand({ type: 'SetSquadMode', squadId: s.id, mode: 'active' } as unknown as Command);
    };
    const comes = (): void => {
      const { kind } = ask.foe!;
      const run = (at: HeadlessGame): void => {
        const { schedule } = at.world.scheduler.byId('18') as unknown as { schedule: Map<string, { nextTick: number; earliestTick: number }> };
        const entry = schedule.get(kind)!;
        entry.nextTick = at.tick;
        entry.earliestTick = Math.min(entry.earliestTick, at.tick);
      };
      deeds.push({ tick: g.tick, run });
      run(g);
      say(`  day ${(g.tick / TICKS_PER_DAY).toFixed(2)}: a ${kind} is due by the schedule`);
    };
    const obey = (): void => {
      if (!shelter) return;
      shelter = false;
      deeds.push({ tick: g.tick, run: orders });
      orders(g);
    };
    if (ask.stays === true) {
      const until = g.tick + (ask.after ?? 10) * TICKS_PER_DAY;
      while (g.tick < until) {
        if (g.tick === ask.foe?.on) comes();
        obey();
        if (g.tick % TICKS_PER_DAY === 0) say(today(g, check.goes));
        g.step(1);
      }
      return;
    }
    const command = { type: 'SendSortie', ...order } as unknown as Command;
    const result = g.world.applyCommand(command);
    expect(result).toEqual({ ok: true });
    const view = (): SortieView => sorties(g).sent().at(-1)!;
    const party = [...view().members, ...view().hands];
    const own = new Set(g.world.entities.with(C.Item));
    let state = '';
    let since = g.tick;
    let endAt = Infinity;
    let sealed = false;
    let foeDone = false;
    let taken: EntityId[] = [];
    say(today(g, party));
    const before = new Set(leftOver(g).map(plainly));
    say(`amiss before: ${[...before].join('\n  ') || 'nothing'}`);
    while (g.tick < endAt) {
      const was = state;
      state = view().state;
      if (state !== was) {
        since = g.tick;
        say(`  day ${(g.tick / TICKS_PER_DAY).toFixed(2)}: ${was} -> ${state}${view().told === undefined ? '' : ` ${JSON.stringify({ ...view().told, takings: undefined })}`}`);
        if (was === 'away' || was === 'waiting') {
          const { entities } = g.world;
          taken = (view().told?.takings ?? []).flatMap((t) => entities.with(C.Item).filter((id) => !own.has(id) && entities.has(id, C.Position) && registry.table('items').idOf(entities.get(id, C.Item)!.type) === t.good && depotTiles(g).has(g.world.services.movement?.tileOf(id) ?? -1)));
          endAt = g.tick + (ask.after ?? 10) * TICKS_PER_DAY;
        }
        if (state === 'cancelled') endAt = g.tick + 2 * TICKS_PER_DAY;
      }
      const long = g.tick - since;
      if ((state === 'mustering' || state === 'leaving') && (view().muster?.here.length ?? 0) * 2 >= party.length) await keep(state === 'mustering' ? 'half have gathered' : 'half are at the edge');
      if (state === 'leaving' && long >= 100) await keep('on the way to the edge');
      if (state === 'away' && long >= 500) await keep('the fight is being worked out');
      if (state === 'away' && long >= 1500) await keep('the road');
      if (state === 'away' && g.tick >= (view().due ?? 0) - 600) await keep('half a day from home');
      if (view().runner !== undefined && state === 'away') await keep('the runner is home');
      if (state === 'waiting') await keep('in the hills');
      if (state === 'returning' && long >= 20) await keep('from the gate to the depot');
      if (state === 'home' && long >= TICKS_PER_DAY) await keep('the day after');
      if (!foeDone && ask.foe !== undefined && (ask.foe.on === undefined ? state === ask.foe.at && long >= (ask.foe.after ?? 0) : g.tick >= ask.foe.on)) {
        foeDone = true;
        comes();
      }
      obey();
      if (!sealed) {
        const real = (g.world.scheduler.byId('27') as unknown as { sorties: { result?: Parameters<typeof trialEnd>[0]; input?: ConstructorParameters<typeof Pocket>[0] }[] }).sorties.at(-1)!;
        if (real.result !== undefined && real.input !== undefined) {
          sealed = true;
          const end = trialEnd(real.result);
          say(`  the fight: ${end.outcome}, struck down ${end.down}, dead or lost ${end.gone}, taken ${end.taken}`);
          if (ask.odds !== undefined) ends('the same party, as it left, in other worlds', Array.from({ length: ask.odds }, (_, k) => trialEnd(new Pocket({ ...real.input!, seed: fightSeed(`w${k}`, ask.place, 1) }).seal())));
          if (ask.brief === true) return;
        }
      }
      if (g.tick % TICKS_PER_DAY === 0) {
        say(today(g, party));
        if (taken.length > 0 && view().told !== undefined) {
          const { entities } = g.world;
          const there = taken.filter((id) => entities.alive(id) && entities.has(id, C.Position) && depotTiles(g).has(g.world.services.movement?.tileOf(id) ?? -1));
          const why = there.map((id) => `${entities.get(id, C.Item)!.count} ${registry.table('items').idOf(entities.get(id, C.Item)!.type)} ${g.world.readers.of<{ haulState(id: EntityId): string }>('13').haulState(id)}`);
          say(`    of ${taken.length} heaps they brought ${taken.filter((id) => !entities.alive(id)).length} are used up or in another heap, ${there.length} lie at the depot: ${why.join(', ')}`);
        }
      }
      g.step(1);
      if (ask.loads === true && g.tick % EVERY === 0) hashes.set(g.tick, g.hash());
    }
    say(today(g, party));
    say(`left over: ${leftOver(g).filter((f) => !before.has(plainly(f))).join('\n  ') || 'nothing'}`);
    const last = g.tick;
    for (const { stage, tick, blob } of saves) {
      const { game: b } = await loadGame(blob, { registry, now: () => 0 });
      let parted = -1;
      while (b.tick < last && parted < 0) {
        for (const deed of deeds) if (deed.tick === b.tick && b.tick >= tick) deed.run(b);
        b.step(1);
        const want = hashes.get(b.tick);
        if (want !== undefined && want !== b.hash()) parted = b.tick;
      }
      say(`load "${stage}", day ${(tick / TICKS_PER_DAY).toFixed(2)}: ${parted < 0 ? `the same for ${((last - tick) / TICKS_PER_DAY).toFixed(1)} days` : `PARTED by tick ${parted}, ${parted - tick} after the load`}`);
      if (parted < 0) continue;
      const { game: a } = await loadGame(blob, { registry, now: () => 0 });
      const show = startShadow(a, { label: stage, ticks: parted - tick, every: 1, objects: false, onDone: (r) => say(`  a load beside its own load: ${r.divergedAt === null ? 'equal' : `parted at ${r.divergedAt}: ${r.diff.slice(0, 12).map((d) => `${d.path}: ${d.what}`).join('\n    ')}`}`) });
      while (!show.done) a.step(1);
    }
  }, 4 * 3600 * 1000);
});
