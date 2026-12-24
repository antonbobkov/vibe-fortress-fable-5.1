/**
 * T-1540, 16 § Bearing an artifact, Fetched first: one that is nobody's yet is neither found nor borne at the
 * order; a hauler walks to it, and then it is both. No squad takes it from afar either.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import type { ArtifactDesign } from '@core/artifacts';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import { artifactRows } from '@ui/panels/look-artifact';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const SWORD: ArtifactDesign = { type: 'short_sword', material: 'bronze', traits: ['old_edge'], name: 'Stormfell' };

function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const { entities } = w.game.world;
  const send = (cmd: Record<string, unknown>) => w.game.world.applyCommand(cmd as never);
  const dwarf = (name: string, x: number, hauls: boolean): EntityId => {
    const id = w.spawnDwarf({ at: w.index(x, 30, Z), name });
    for (const labor of ['mining', 'woodcutting', 'hunting']) send({ type: 'SetLabor', dwarfId: id, labor, on: false });
    send({ type: 'SetLabor', dwarfId: id, labor: 'hauling', on: hauls });
    return id;
  };
  const sword = (w.game.world.scheduler.byId('13') as ItemsSystem).core.layArtifact(SWORD, 1, w.index(40, 30, Z), { road: 'vault' });
  const item = () => entities.get(sword, C.Item)!;
  const held = (): boolean => w.readers.of<ItemsReader>('13').artifactList().find((r) => r.itemId === sword)?.held === true;
  const rows = (): string[] => artifactRows(w.readers, new Strings(), sword, { quality: 'fine', enchant: null, creature: (id) => [{ text: entities.get(id, C.Creature)?.name ?? '' }] })![1]!
    .map((r) => r.spans.map((s) => s.text).join(''));
  return { w, send, dwarf, sword, item, held, rows, combat: w.readers.of<CombatReader>('16') };
}

describe('T-1540 an artifact that is nobody\'s yet', () => {
  it('is fetched by a hauler for the dwarf it was given to, and only then found and borne', () => {
    const f = hall('t1540-fetch');
    const [asa, liv, hild] = [f.dwarf('Asa', 20, false), f.dwarf('Liv', 22, false), f.dwarf('Hild', 24, true)];
    expect(f.rows()).toEqual(['Borne by nobody', 'It is ours once a dwarf has taken it up.']);
    for (const dwarfId of [liv, asa]) expect(f.send({ type: 'SetBearer', itemId: f.sword, dwarfId })).toEqual({ ok: true });
    expect([f.combat.fetchedFor(f.sword), f.held(), f.item().art?.bearerId, f.item().carriedBy]).toEqual([asa, false, undefined, 0]);
    expect(f.rows()).toContain('To be fetched for Asa');
    f.w.until(() => f.item().art?.bearerId !== undefined, 3000);
    expect(f.item()).toMatchObject({ carriedBy: asa, art: { bearerId: asa, bearers: ['Asa'] } });
    expect([f.combat.fetchedFor(f.sword), f.held()]).toEqual([0, true]);
    f.w.step(1);
    expect(f.w.events('ArtifactGained').map((e) => [e['how'], e['byId']])).toEqual([['found', hild]]);
  });

  it('the order is called off by nobody, waits through a save, and a squad takes no such artifact from afar', () => {
    const f = hall('t1540-off');
    const asa = f.dwarf('Asa', 20, false);
    f.send({ type: 'CreateSquad', name: 'Guard' });
    f.send({ type: 'SetSquadMembers', squadId: f.combat.squads()[0]!.id, members: [asa] });
    f.w.step(5);
    expect([f.held(), f.item().carriedBy]).toEqual([false, 0]);
    f.send({ type: 'SetBearer', itemId: f.sword, dwarfId: asa });
    expect(roundTrip(f.w.game).game.world.readers.of<CombatReader>('16').fetchedFor(f.sword)).toBe(asa);
    f.send({ type: 'SetBearer', itemId: f.sword, dwarfId: 0 });
    expect(f.combat.fetchedFor(f.sword)).toBe(0);
  });
});
