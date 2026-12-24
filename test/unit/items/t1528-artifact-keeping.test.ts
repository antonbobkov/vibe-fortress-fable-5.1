/**
 * T-1528: an artifact kept, left and remembered: the stockpile's artifact setting (13 § Stockpiles), an
 * artifact in a ruin (02 § Ruins) and the legend's lines (24 § The legend record).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z, HeadlessGame } from '@app/headless';
import { composeLegend } from '@app/legend';
import { composeRuin, ruinItems } from '@app/ruins';
import { C, type Equipment, type Stockpile } from '@core/components';
import { WORLD_SIZE_SMALL } from '@core/constants';
import type { RngStream } from '@core/rng';
import type { EntityId } from '@core/types';
import { contentRegistry } from '@content/loader';
import { localMapSpec } from '@systems/embark';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import type { LegendReader } from '@systems/legend';
import { ruinsOf, withRuin } from '@systems/terrain/generate/ruins';
import { generate } from '@systems/worldgen';
import { Strings } from '@ui/strings';
import { artifactRows } from '@ui/panels/look-artifact';
import { deedDoer, legendLines } from '@ui/screens/legend';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const strings = new Strings(registry);
const Z = FLAT_TEST_SURFACE_Z;
const STORMFELL = { type: 'axe', material: 'iron', traits: ['old_edge'], quirk: 'jealous', name: 'Stormfell' };
const coreOf = (game: HeadlessGame): ItemsSystem['core'] => (game.world.scheduler.byId('13') as ItemsSystem).core;

describe('T-1528 the strongroom', () => {
  it('only: takes the artifact and no plain axe; none: lets the artifact be carried out', () => {
    const w = new TestWorld({ seed: 't1528-strongroom', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.spawnDwarf({ at: w.index(20, 20, Z) });
    const tiles = (x: number) => [0, 1, 2].map((d) => w.index(x + d, 24, Z));
    const [strong, open] = [w.zone('stockpile', tiles(20)), w.zone('stockpile', tiles(28))];
    const apply = (cmd: Record<string, unknown>) => w.game.world.applyCommand(cmd as never);
    for (const zoneId of [strong, open]) expect(apply({ type: 'SetStockpileFilter', zoneId, filter: 'everything' }).ok).toBe(true);
    const set = (zoneId: EntityId, artifacts: string) => apply({ type: 'SetStockpileArtifacts', zoneId, artifacts });
    const sp = (id: EntityId) => w.game.world.entities.get<Stockpile>(id, C.Stockpile)!;
    expect(set(strong, 'only').ok && set(open, 'none').ok).toBe(true);
    expect([sp(strong).artifacts, sp(open).artifacts]).toEqual(['only', 'none']);
    const relic = coreOf(w.game).layArtifact(STORMFELL, 2, w.index(24, 20, Z), { road: 'vault', how: 'vault' });
    const axes = [0, 1, 2, 3].map((d) => w.spawnItem('axe', 'iron', w.index(24 + d, 21, Z)));
    const reader = w.readers.of<ItemsReader>('13');
    const at = (id: EntityId): EntityId => ([strong, open].find((z) => (z === strong ? tiles(20) : tiles(28)).includes(reader.tileOf(id))) ?? 0);
    expect([reader.stockpileAccepts(strong, relic), reader.stockpileAccepts(open, relic)]).toEqual([true, false]);
    expect([reader.stockpileAccepts(strong, axes[0]!), reader.stockpileAccepts(open, axes[0]!)]).toEqual([false, true]);
    w.until(() => at(relic) === strong && axes.filter((a) => at(a) === open).length === 3, 6_000);
    expect(at(relic)).toBe(strong);
    expect(axes.filter((a) => at(a) === strong)).toEqual([]);
    expect(axes.filter((a) => at(a) === open)).toHaveLength(3);
    // Turned about, the strongroom has its artifact carried out.
    expect(set(strong, 'none').ok && set(open, 'any').ok).toBe(true);
    expect('artifacts' in sp(open)).toBe(false);
    w.until(() => at(relic) !== strong, 6_000);
    expect(at(relic)).not.toBe(strong);
    expect([set(open, 'some'), set(9_999, 'only')].map((r) => (r as { reason?: string }).reason)).toEqual(['bad_setting', 'not_found']);
  });
});

describe('T-1528 a ruin and a legend', () => {
  it('a ruin keeps an artifact a quality worse, without its stone, kills or bearers; the next hall finds it', () => {
    const world = generate('t1528-world', WORLD_SIZE_SMALL, registry);
    const site = world.regions.find((r) => registry.table<{ id: string; embarkable: boolean }>('biomes').byId(r.biome)?.embarkable === true)!;
    const embark = (w: typeof world): HeadlessGame =>
      new HeadlessGame({ seed: w.seed, world: 'local', spec: localMapSpec(w, site.id, registry), embark: 'default', ruins: ruinsOf(w, site.id) });
    const first = embark(world);
    const { wagon } = first.arrival!;
    const tile = first.map.index(wagon.x, wagon.y, wagon.z);
    coreOf(first).layArtifact(STORMFELL, 3, tile, { road: 'vault', how: 'vault', kills: 7, bearers: ['Urist'], enchant: { id: 'keen', tier: 3 } });
    const always = { chance: () => true, int: () => 0 } as unknown as RngStream;
    const kept = ruinItems(first, registry, always).filter((i) => i.art !== undefined);
    expect(kept).toEqual([{ tile, type: 'axe', material: 'iron', count: 1, quality: 2, art: { design: STORMFELL, road: 'vault' } }]);

    const ruin = { ...composeRuin(first, world, registry)!, items: kept };
    const next = embark(withRuin(world, ruin));
    const relic = next.world.entities.with(C.Item).find((id) => next.world.entities.get(id, C.Item)!.art !== undefined)!;
    const item = next.world.entities.get(relic, C.Item)!;
    expect([item.name, item.quality, item.enchant, item.art!.kills, item.art!.bearers]).toEqual(['Stormfell', 2, undefined, undefined, undefined]);
    const rows = artifactRows(next.world.readers, strings, relic, { quality: 'superior', enchant: null, creature: () => [] });
    expect(rows?.flat().flatMap((r) => r.spans.map((x) => x.text))).toContain(`Older than this hall, left behind by ${ruin.fortress}`);
    const dwarf = next.world.entities.with(C.Brain)[0]!;
    coreOf(next).attachToCarrier(relic, dwarf);
    next.step(1);
    expect(next.world.readers.of<LegendReader>('24').artifacts?.().map((a) => [a.name, a.how])).toEqual([['Stormfell', 'found']]);
  }, 60_000);

  it('the legend tells each gain and loss with its year, and the weapon a killer had in hand', () => {
    const w = new TestWorld({ seed: 't1528-legend', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const ent = w.game.world.entities;
    const dwarf = w.spawnDwarf({ at: w.index(30, 30, Z), name: 'Urist Ironvein' });
    const core = coreOf(w.game);
    const relic = core.layArtifact(STORMFELL, 2, w.index(2, 2, Z), { road: 'vault', how: 'vault' });
    const kill = (): void => {
      const foe = w.spawnCreature('gloam_warrior', w.index(40, 40, Z), 'hostile:gloam');
      const c = ent.get(foe, C.Creature)!;
      w.game.world.emit({ type: 'CreatureDied', id: foe, cause: 'killed', killerId: dwarf, faction: c.faction, species: c.species, tile: w.index(40, 40, Z), name: c.name });
      w.step(1);
    };
    const record = () => composeLegend(w.game, null, registry, w.readers.of<LegendReader>('24'), [], { kind: 'abandoned' });
    kill();
    expect(record().killsOfNote).toEqual(['Urist Ironvein slew 1 enemy.']);
    const old = ent.get(dwarf, C.Equipment);
    core.attachToCarrier(relic, dwarf);
    ent.add<Equipment>(dwarf, C.Equipment, { shield: 0, quiver: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 }, ...old, weapon: relic });
    kill();
    const line = record().killsOfNote[0]!;
    expect(line).toBe('Urist Ironvein slew 2 enemies, Stormfell in hand.');
    expect(deedDoer(line, strings)).toBe('Urist Ironvein');
    core.loseArtifact(relic, 'stolen');
    w.step(1);
    const lines = legendLines(record(), strings);
    const from = lines.indexOf('Artifacts');
    expect(lines.slice(from + 1, from + 3).map((l) => l.trim())).toEqual(['Stormfell came out of a sealed vault in Year 1.', 'Stormfell was stolen in Year 1.']);
    // The journal survives a save.
    const system = w.game.world.scheduler.byId('24')!;
    const state = system.serialize();
    system.deserialize(JSON.parse(JSON.stringify(state)) as never, { world: w.game.world, registry } as never);
    expect(system.serialize()).toEqual(state);
  });
});
