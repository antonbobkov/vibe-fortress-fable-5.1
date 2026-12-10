/**
 * T-1093: the legend keeps each kill of note's doer by species (24 › The legend record, Graphical
 * layouts): the journal counts a kill with its doer's species and, for a dwarf, whether it is a
 * child; the record keeps them beside the deeds (`killDoers`), and the graphics legend draws the
 * doer's portrait from them. A named dog gets the dog's portrait, a child its child's bust. A
 * journal or a record from before (no species) loads and draws by name, as it did.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { composeLegend } from '@app/legend';
import { C } from '@core/components';
import type { InitContext } from '@core/system';
import type { EntityId } from '@core/types';
import { appearanceOf } from '@render/sprites/appearance';
import { LegendSystem, type LegendReader, type LegendStateV1 } from '@systems/legend';
import { LegendScreen, legendLines, type LegendRecord } from '@ui/screens/legend';
import type { UiMark } from '@ui/ui-marks';
import { TestWorld } from '../../../scenarios/test-world';
import { registry, strings, surface } from '../ui-fixture';

const BASE: LegendRecord = {
  id: 'final-emberhall', name: 'Emberhall', seed: 's', region: 'the Ashen Vale', regionId: 3, biome: 'forest', wealthRating: 2, perilRating: 3,
  foundedTick: 0, endedTick: 500000, yearsSurvived: 2, daysSurvived: 40, peakPopulation: 31, deepestLevel: 14, finalWealth: 48210,
  milestones: [],
  killsOfNote: ['Fang slew 3 enemies.', 'Brynja Coldhammer slew 1 enemy.', 'Solveig Deephand slew 1 enemy.'],
  lastWords: [],
  cause: 'Retired in Year 3 with 31 dwarves.',
};

type Portrait = Extract<UiMark, { kind: 'portrait' }>;

function portraits(record: LegendRecord): Portrait[] {
  const s = surface(80, 40);
  s.mode = 'graphics';
  new LegendScreen([record], { strings, registry, back: () => undefined }, record.id).draw(s);
  return s.marks.filter((m): m is Portrait => m.kind === 'portrait');
}

/** A world with a named fortress dog, a grown dwarf and a child, each to kill a hillfolk bandit. */
function killers(seed: string): { w: TestWorld; dog: EntityId; grown: EntityId; child: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const at = (x: number) => w.index(40 + x, 48, w.map.columnSurfaceZ(40 + x, 48));
  const dog = w.spawnCreature('dog', at(0), 'fortress');
  const creature = w.game.world.entities.get(dog, C.Creature);
  if (creature === undefined) throw new Error('no dog');
  creature.name = 'Fang';
  const grown = w.spawnDwarf({ at: at(2), name: 'Solveig Deephand', ageYears: 40 });
  const child = w.spawnDwarf({ at: at(4), name: 'Brynja Coldhammer', ageYears: 6 });
  return { w, dog, grown, child };
}

function kill(w: TestWorld, killerId: EntityId): void {
  const bandit = w.spawnCreature('hillfolk_bandit', w.index(60, 60, w.map.columnSurfaceZ(60, 60)), 'hillfolk');
  w.game.world.emit({ type: 'CreatureDied', id: bandit, faction: 'hillfolk', species: registry.table('creatures').index('hillfolk_bandit'), name: 'hillfolk_bandit', cause: 'wounds', killerId });
  w.step(1);
}

describe('T-1093 the legend keeps each kill\'s doer by species', () => {
  it('the journal counts a kill with its doer\'s species, a child dwarf marked so; it saves and loads them', () => {
    const { w, dog, grown, child } = killers('t1093-journal');
    for (const id of [dog, dog, dog, grown, child]) kill(w, id);
    const journal = w.readers.of<LegendReader>('24');
    expect(journal.kills()).toEqual([
      { name: 'Fang', count: 3, species: 'dog' },
      { name: 'Brynja Coldhammer', count: 1, species: 'dwarf', child: true },
      { name: 'Solveig Deephand', count: 1, species: 'dwarf' },
    ]);
    // The record keeps them beside its deeds, in the deeds' order; the words are as they were.
    const record = composeLegend(w.game, null, registry, journal, [], { kind: 'retired' });
    expect(record.killsOfNote).toEqual(['Fang slew 3 enemies.', 'Brynja Coldhammer slew 1 enemy.', 'Solveig Deephand slew 1 enemy.']);
    expect(record.killDoers).toEqual([{ species: 'dog' }, { species: 'dwarf', child: true }, { species: 'dwarf' }]);
    // Saved and loaded whole.
    const own = w.game.world.scheduler.inOrder().find((s) => s instanceof LegendSystem) as LegendSystem;
    const saved = JSON.parse(JSON.stringify(own.serialize())) as LegendStateV1;
    expect(saved.kills).toEqual(journal.kills());
    const system = new LegendSystem();
    system.init({ registry, register: { milestone: () => undefined }, world: { map: { d: 64 } } } as unknown as InitContext);
    system.deserialize(saved, {} as InitContext);
    expect(system.reader().kills()).toEqual(journal.kills());
  });

  it('an older save\'s journal, with no species, loads and composes a record with no doers', () => {
    const system = new LegendSystem();
    system.init({ registry, register: { milestone: () => undefined }, world: { map: { d: 64 } } } as unknown as InitContext);
    system.deserialize({ stateVersion: 1, peakPopulation: 7, seeded: true, deepestZ: 30, kills: [{ name: 'Fang', count: 2 }] }, {} as InitContext);
    expect(system.reader().kills()).toEqual([{ name: 'Fang', count: 2 }]);
    const { w } = killers('t1093-old');
    const record = composeLegend(w.game, null, registry, system.reader(), [], { kind: 'retired' });
    expect(record.killsOfNote).toEqual(['Fang slew 2 enemies.']);
    expect(record.killDoers).toBeUndefined();
  });

  it('graphics: a named dog\'s deed draws the dog\'s portrait, a child\'s the child\'s bust; the words are unchanged', () => {
    const record: LegendRecord = { ...BASE, killDoers: [{ species: 'dog' }, { species: 'dwarf', child: true }, null] };
    const [dog, child, grown] = portraits(record);
    expect(dog?.name).toBe('Fang');
    expect(dog?.look).toMatchObject({ kind: 'species', species: 'dog', hostile: false });
    expect(child?.look).toEqual({ kind: 'dwarf', appearance: appearanceOf('Brynja Coldhammer', 'dwarf'), child: true, helm: null });
    // A deed with no doer kept is drawn by its name, as an older record's is.
    expect(grown?.look).toEqual({ kind: 'dwarf', appearance: appearanceOf('Solveig Deephand', 'dwarf'), child: false, helm: null });
    expect(legendLines(record, strings)).toEqual(legendLines(BASE, strings));
  });

  it('graphics: an older record with no doers draws by name, as before: a named dog is a grown dwarf', () => {
    const [dog, child] = portraits(BASE);
    expect(dog?.look).toEqual({ kind: 'dwarf', appearance: appearanceOf('Fang', 'dwarf'), child: false, helm: null });
    expect(child?.look).toMatchObject({ kind: 'dwarf', child: false });
  });

  it('glyphs: the record draws no portrait, doers or not', () => {
    const s = surface(80, 40);
    const record: LegendRecord = { ...BASE, killDoers: [{ species: 'dog' }, null, null] };
    new LegendScreen([record], { strings, registry, back: () => undefined }, record.id).draw(s);
    expect(s.marks.filter((m) => m.kind === 'portrait')).toEqual([]);
  });
});
