/** `10` § Inspiration and 27: a master with an idea who goes raiding, or is held far off, still has it when he is home. */
import { describe, expect, it } from 'vitest';
import type { GameSystem, TickContext } from '@core/system';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { DwarvesReader, DwarvesSystem } from '@systems/dwarves';
import type { JobBoard } from '@systems/jobs/board';
import { raidHall } from '../sorties/raid-hall';

describe('the idea of a master who is away', () => {
  it('is kept while he raids, can be answered meanwhile, and is lost with him alone', () => {
    const h = raidHall({ minDays: 1 });
    const { w } = h;
    const master = h.fighters[0]!;
    w.setSkill(master, 'weaponsmithing', 18);
    for (const [k, [type, material]] of ([['bar', 'iron'], ['bar', 'steel'], ['bar', 'silver'], ['charcoal_bar', 'charcoal'], ['cut_gem', 'ruby'], ['log', 'oak']] as const).entries()) w.spawnItem(type, material, w.index(40 + k, 58, 32), 20);
    const sys = w.game.world.scheduler.byId('10') as DwarvesSystem;
    const ctx = (): TickContext => (w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(sys);
    for (let k = 0; k < 40 && sys.inspirations.all.length === 0; k += 1) { sys.inspirations.season(ctx()); sys.inspirations.day(ctx(), 27); }
    const idea = sys.inspirations.all[0]!;
    expect(idea.dwarfId).toBe(master);
    expect(h.send()).toBe('ok');
    w.until(() => h.reader().current()?.state === 'away', 4800);
    expect(w.game.world.entities.has(master, C.Away)).toBe(true);
    w.step(TICKS_PER_DAY + 1);
    expect(w.events('InspirationLapsed')).toEqual([]);
    expect(w.game.world.applyCommand({ type: 'AnswerInspiration', inspirationId: idea.id, answer: 'yes' }).ok).toBe(true);
    // A bench made ready for him the day he left waits for him no longer than that day.
    const bench = w.build('forge', w.index(38, 58, 32), 'granite');
    w.step(1);
    const board = w.game.world.services.jobs as JobBoard;
    board.create(`inspire:${idea.id}`, { type: 'inspired_work', target: { kind: 'building', ref: bench }, workTile: w.index(38, 58, 32), priority: 3, inputs: [], data: { assignedWorker: master, inspirationId: idea.id } });
    Object.assign(idea, { state: 'working', jobBench: bench });
    w.step(TICKS_PER_DAY + 1);
    expect(sys.inspirations.all).toMatchObject([{ id: idea.id, state: 'held' }]);
    expect(sys.inspirations.jobAt(bench)).toBe(0);
    h.reload();
    const ideas = () => w.readers.of<DwarvesReader>('10').inspirations();
    w.until(() => !w.game.world.entities.has(master, C.Away), 12 * TICKS_PER_DAY);
    if (w.game.world.entities.alive(master)) expect(ideas().map((i) => [i.id, i.dwarfId, i.state === 'offered'])).toEqual([[idea.id, master, false]]);
    else expect([ideas(), w.events('InspirationLapsed').map((e) => e['why'])]).toEqual([[], ['maker_gone']]);
  }, 60_000);
});
