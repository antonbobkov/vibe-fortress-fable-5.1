/** T-1669: an engraving shows one of the hall's own moments, or a small thing, in a sentence with its carver (03 § Engravings). */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { gameSections, roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { TileFlag } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { LegendReader } from '@systems/legend';
import { chooseScene, type Carved, type Scene } from '@systems/terrain/rules/carving';
import { carvingAt } from '@ui/carvings';
import { tileContents } from '@ui/panels/look';
import { UI_STRINGS } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z - 6;

function hall(): { w: TestWorld; carver: EntityId; tiles: TileIndex[] } {
  const w = new TestWorld({ seed: 't1669', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(10, 10, Z, 12, 2);
  const carver = w.spawnDwarf({ at: w.index(10, 11, Z), name: 'Runa Ashmark', skills: { engraving: 8 } });
  w.setLabor(carver, 'crafts', true);
  w.spawnDwarf({ at: w.index(21, 11, Z), name: 'Orm Ashbrow' });
  w.step(2);
  const party = w.game.world.entities.create('party');
  w.game.world.entities.add(party, C.Party, {
    civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'gone', goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: 0,
    loot: [], edge: 'n', size: 9, wreck: { why: [], told: true },
  } as never);
  const emit = (event: Record<string, unknown>): void => { w.game.world.emit(event as never); };
  emit({ type: 'RaidEnded', partyId: party, outcome: 'withdrew' });
  emit({ type: 'CavernBreached', cavern: 1, tile: 0, open: true });
  emit({ type: 'CavernOpened', cavern: 1, tile: 0 });
  emit({ type: 'MidwinterFeast', grade: 'great', again: false, came: 12, ale: 1, meals: 1, short: '', names: [] });
  emit({ type: 'StudyCompleted', studyId: 'x', workshopId: 0, dwarfId: carver, opens: 'workshop', workshopType: 'forge' });
  emit({ type: 'CaravanArrived', civ: 'mountainhome' });
  w.step(2);
  return { w, carver, tiles: Array.from({ length: 10 }, (_, k) => w.index(11 + k, 10, Z)) };
}

describe('T-1669 engravings tell the hall', () => {
  it('ten engravings of one hall are ten different sentences, five of them of what happened there', () => {
    const { w, tiles } = hall();
    const legend = w.readers.of<LegendReader>('24');
    expect(legend.moments?.().filter((m) => m.k === 'cavern')).toHaveLength(1);
    for (const t of tiles) w.game.world.services.terrain.setFlag(t, TileFlag.Smoothed, true);
    w.submit({ type: 'Designate', kind: 'engrave', tiles });
    w.until(() => tiles.every((t) => w.map.hasFlag(t, TileFlag.Engraved)), 9_000);
    const said = tiles.map((t) => carvingAt(w.readers, w.game.registry, strings, t));
    expect(new Set(said).size).toBe(10);
    const kinds = new Set(tiles.map((t) => w.game.terrain!.core.engravings.get(t)!.scene!.k));
    for (const k of ['raid_shut', 'cavern', 'feast', 'study', 'caravan']) expect(kinds, k).toContain(k);
    for (const line of said) expect(line).not.toMatch(/[{}]|undefined|_/);
    const shut = said[tiles.findIndex((t) => w.game.terrain!.core.engravings.get(t)!.scene!.k === 'raid_shut')]!;
    expect(shut).toMatch(/Runa Ashmark carved/);
    expect(tileContents(w.readers, w.game.registry, strings, tiles[0] as TileIndex)).toContain(said[0]);
    // It survives a save word for word, and the journal with it.
    const again = roundTrip(w.game).game;
    expect(carvingAt(again.world.readers as never, again.registry, strings, tiles[3] as TileIndex)).toBe(said[3]);
    expect(JSON.stringify(gameSections(again).find((x) => x.name === 'system.24'))).toBe(JSON.stringify(gameSections(w.game).find((x) => x.name === 'system.24')));
  });

  it('a dwarf that passes a carving of itself, of the dead or of what it saw has a thought of it; a newcomer has none of what it missed', () => {
    const { w, tiles } = hall();
    const engravings = w.game.terrain!.core.engravings;
    const carve = (t: TileIndex, scene: Scene): void => {
      engravings.set(t, { quality: 2, engraverId: 0, motif: 1, scene, by: 'Runa Ashmark' });
      w.game.world.services.terrain.setFlag(t, TileFlag.Engraved, true);
    };
    const pass = (name: string, t: TileIndex): string[] => {
      const id = w.spawnDwarf({ at: t + 1, name });
      if (name === 'New Comer') w.game.world.emit({ type: 'ImmigrantsArrived', ids: [id], count: 1, children: 0, guaranteed: false });
      w.step(2);
      w.game.world.emit({ type: 'EntitiesMoved', moves: [[id, t + 1, t]] });
      w.step(2);
      return (w.game.world.entities.get(id, C.Mood)?.thoughts ?? []).map((x) => w.game.registry.table<{ id: string }>('thoughts').byIndex(x.thought)!.id);
    };
    carve(tiles[0] as TileIndex, { k: 'feast', t: 2, n: 12 });
    carve(tiles[3] as TileIndex, { k: 'death', t: 2, who: 'Dagny Slate' });
    carve(tiles[6] as TileIndex, { k: 'kill', t: 2, who: 'Ketil Ironvein', what: 'wolf' });
    expect(pass('Sigrun Oakhand', tiles[0] as TileIndex)).toContain('saw_it_carved');
    expect(pass('New Comer', tiles[0] as TileIndex)).not.toContain('saw_it_carved');
    expect(pass('New Comer', tiles[3] as TileIndex)).toContain('saw_the_dead_carved');
    expect(pass('Ketil Ironvein', tiles[6] as TileIndex)).toContain('saw_myself_carved');
  });

  it('an engraving from before says a small thing, its neighbours others, and a gone carver is somebody', () => {
    const { w, tiles } = hall();
    for (const t of tiles) w.game.terrain!.core.engravings.set(t, { quality: 1, engraverId: 0, motif: 0 });
    const said = tiles.map((t) => carvingAt(w.readers, w.game.registry, strings, t));
    expect(new Set(said).size).toBe(10);
    for (const line of said) expect(line).toMatch(/^Somebody carved .*[.?]$/);
  });

  it('a moment is carved three times at the most, never near itself, and each kind has its words', () => {
    const moments: Scene[] = [{ k: 'feast', t: 1, n: 9 }, { k: 'cavern', t: 2, n: 1 }];
    const carved: Carved[] = [];
    for (let k = 0; k < 40; k += 1) carved.push({ tile: k as TileIndex, ...chooseScene(k as TileIndex, 9, 'Runa', moments, carved, (a, b) => Math.abs(a - b)) });
    for (const m of moments) {
      const at = carved.filter((c) => c.scene === m).map((c) => c.tile);
      expect(at).toHaveLength(3);
      expect(at[1]! - at[0]!).toBeGreaterThan(6);
    }
    expect(Object.keys(UI_STRINGS).filter((key) => key.startsWith('ui.carving.small.'))).toHaveLength(61);
  });
});
