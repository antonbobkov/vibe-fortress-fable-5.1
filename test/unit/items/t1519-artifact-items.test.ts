/**
 * T-1519, 13 § Artifacts: an artifact as an item: its worth, its effects, the list with its ways of
 * coming and going, the guards, and a save. An item without art is as it was.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C, ItemFlag, type Personality } from '@core/components';
import type { ArtifactDesign } from '@core/artifacts';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import { itemSourceOf } from '@systems/jobs';
import type { MoraleReader } from '@systems/morale';
import { ARTIFACT_RENOWN_CAP, RENOWN_PORTABLE_CAP } from '@systems/threats/constants';
import { AnnouncementLog } from '@ui/announcements';
import { artifactRows } from '@ui/panels/look-artifact';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const STORMFELL: ArtifactDesign = { type: 'great_axe', material: 'bronze', traits: ['bloodletter', 'killer'], kind: 'bat', name: 'Stormfell' };
const MIREBROW: ArtifactDesign = { type: 'mace', material: 'iron', traits: ['old_edge', 'dread_song'], quirk: 'gloam_forged', name: 'Mirebrow' };

function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const reader = w.readers.of<ItemsReader>('13');
  const core = (w.game.world.scheduler.byId('13') as ItemsSystem).core;
  return { w, reader, core, at: (x: number): number => w.index(x, 12, 32) };
}

describe('T-1519 artifacts as items', () => {
  it('is worth the ordinary value times (4 + trait points) / 2, and no less than its floor', () => {
    const { core, at } = hall('t1519-worth');
    expect(core.value(core.layArtifact(STORMFELL, 4, at(4), { road: 'inspired', how: 'made' }))).toBe(2592);
    expect(core.value(core.layArtifact(MIREBROW, 2, at(5), { road: 'captain', from: 'a goblin captain' }))).toBe(708);
    expect(core.value(core.layArtifact({ type: 'pick', material: 'steel', traits: ['rock_eager'], name: 'Deephand' }, 3, at(6), { road: 'trader' }))).toBe(1680);
    expect(core.value(core.layArtifact({ type: 'crutch', material: 'oak', traits: ['good_crutch'], name: 'Oldstep' }, 1, at(7), { road: 'inspired', floor: 900 }))).toBe(900);
    expect(core.wealth).toBe(core.recount().wealth);
  });

  it('counts toward renown as no more than the cap, or its ordinary value', () => {
    const { reader, core, at } = hall('t1519-renown');
    const relic = core.layArtifact({ type: 'great_axe', material: 'deepsilver', traits: ['old_edge', 'light_in_hand'], name: 'Grimsong' }, 5, at(4), { road: 'vault', how: 'vault' });
    expect(core.value(relic)).toBe(75_000);
    expect(reader.portableWealth(RENOWN_PORTABLE_CAP).goods).toBe(15_000);
    core.destroy(relic, 'test');
    core.layArtifact({ type: 'breastplate', material: 'steel', traits: ['stalwart', 'staunch', 'hearth_warm'], name: 'Deepshield' }, 5, at(4), { road: 'vault' });
    expect(reader.portableWealth(RENOWN_PORTABLE_CAP).goods).toBe(ARTIFACT_RENOWN_CAP);
  });

  it('gives the larger of its art and its stone for each effect kind, and nothing for a plain item', () => {
    const { w, reader, core, at } = hall('t1519-effect');
    const id = core.layArtifact({ ...MIREBROW, quirk: 'heavy' }, 2, at(4), { road: 'vault' });
    expect(core.effect(id, 'damage_percent')).toBe(50);
    expect(core.effect(id, 'size_delta')).toBe(1);
    expect(core.effect(id, 'armor')).toBe(0);
    const enchants = w.game.world.registry.table<{ id: string; effects: { kind: string }[] }>('enchants');
    const keen = enchants.ids().find((e) => enchants.byId(e)?.effects.some((x) => x.kind === 'damage_percent')) as string;
    core.setEnchant(id, { id: enchants.index(keen), tier: 1 });
    expect(core.effect(id, 'damage_percent')).toBe(50);
    const plain = w.spawnItem('mace', 'iron', at(6));
    expect(core.effect(plain, 'damage_percent')).toBe(0);
    core.setEnchant(plain, { id: enchants.index(keen), tier: 1 });
    expect(core.effect(plain, 'damage_percent')).toBeGreaterThan(0);
    expect(reader.artifactParts(plain)).toBeNull();
    expect(reader.artifactParts(id)).toMatchObject({ traitPoints: 5, strength: 4, byOrder: true });
    expect(reader.artifactParts(core.layArtifact(STORMFELL, 4, at(5), { road: 'inspired' }))?.traits.map((t) => [t.name, t.points, t.line])).toEqual([
      ['Bloodletter', 3, 'Wounds it makes bleed at twice the rate.'], ['Bat-killer', 1, '+75% damage to bats.']]);
  });

  it('takes another thing that happens to bear the name of a lost one for another', () => {
    const { w, reader, core, at } = hall('t1519-namesake');
    const axe = core.layArtifact(STORMFELL, 4, at(4), { road: 'vault', how: 'vault' });
    core.loseArtifact(axe, 'stolen');
    core.destroy(axe, 'stolen');
    const helm = core.layArtifact({ type: 'helm', material: 'iron', traits: ['old_edge'], name: 'Stormfell' }, 2, at(5), { road: 'vault', how: 'found' });
    w.step(1);
    expect(w.events('ArtifactGained').map((e) => (e as { how?: string }).how)).toEqual(['vault', 'found']);
    expect(reader.artifacts()).toMatchObject([{ name: 'Stormfell', itemId: 0, away: { how: 'stolen' } }, { name: 'Stormfell', itemId: helm, held: true }]);
  });

  it('keeps a record of each: found, stolen, back in a captain\'s hand, taken again', () => {
    const { w, reader, core, at } = hall('t1519-list');
    const dwarf = w.spawnDwarf({ at: at(8) });
    const found = core.layArtifact(STORMFELL, 4, at(4), { road: 'vault', kills: 3 });
    expect(reader.artifacts()).toEqual([{ name: 'Stormfell', itemId: found }]);
    core.attachToCarrier(found, dwarf);
    core.dropAt(found, at(5));
    core.attachToCarrier(found, dwarf);
    w.step(1);
    expect(w.events('ArtifactGained').map((e) => [e['name'], e['how'], e['byId']])).toEqual([['Stormfell', 'found', dwarf]]);
    core.dropAt(found, at(5));
    core.destroy(found, 'stolen');
    w.step(1);
    expect(w.events('ArtifactLost').map((e) => [e['name'], e['how'], e['itemType'], e['material']])).toEqual([['Stormfell', 'stolen', 'great_axe', 'bronze']]);
    const kept = reader.artifacts()[0]?.away?.item;
    if (kept === undefined) throw new Error('nothing kept');
    const back = core.layArtifact(kept.design, kept.quality, at(9), { ...kept, flags: ItemFlag.Foreign });
    expect(reader.artifacts()).toEqual([{ name: 'Stormfell', itemId: back, had: true }]);
    expect(core.get(back)?.art).toMatchObject({ kills: 3, road: 'vault' });
    core.attachToCarrier(back, dwarf);
    w.step(1);
    expect(w.events('ArtifactGained').at(-1)).toMatchObject({ how: 'regained', byId: dwarf });
    // A captain's own is taken; a merchant's own that leaves with him is forgotten.
    core.attachToCarrier(core.layArtifact(MIREBROW, 2, at(10), { road: 'captain', flags: ItemFlag.Foreign }), dwarf);
    w.step(1);
    expect(w.events('ArtifactGained').at(-1)).toMatchObject({ name: 'Mirebrow', how: 'taken' });
    core.destroy(core.layArtifact({ ...MIREBROW, name: 'Coldmark' }, 2, at(11), { road: 'trader', flags: ItemFlag.Merchant }), 'caravan_departed');
    expect(reader.artifacts().map((r) => r.name)).toEqual(['Stormfell', 'Mirebrow']);
    w.step(1);
    expect(w.events('ArtifactLost').length).toBe(1);
  });

  it('is passed over by an order for tiles or a type, and taken by one that names it', () => {
    const { w, core, at } = hall('t1519-guards');
    const art = core.layArtifact(MIREBROW, 2, at(4), { road: 'vault', how: 'vault' });
    const plain = w.spawnItem('mace', 'iron', at(4));
    const has = (id: number, flag: number): boolean => (((core.get(id)?.flags ?? 0) & flag) !== 0);
    const order = (command: Parameters<TestWorld['submit']>[0]): void => { w.submit(command); w.step(1); };
    for (const [type, flag] of [['MeltItem', ItemFlag.Melt], ['DumpItem', ItemFlag.Dump], ['ForbidItem', ItemFlag.Forbidden]] as const) {
      order({ type, tiles: [at(4)], on: true });
      order({ type, typeId: 'mace', on: true });
      expect([has(plain, flag), has(art, flag)]).toEqual([true, false]);
      order({ type, itemId: art, on: true });
      expect(has(art, flag)).toBe(true);
      order({ type, tiles: [at(4)], on: false });
      expect(has(art, flag)).toBe(false);
    }
  });

  it('goes through a save with its record, and a world without one saves no list', () => {
    const { w, reader, core, at } = hall('t1519-save');
    const state = (): Record<string, unknown> => (w.game.world.scheduler.byId('13') as ItemsSystem).serialize() as unknown as Record<string, unknown>;
    expect('artifacts' in state()).toBe(false);
    const id = core.layArtifact(MIREBROW, 2, at(4), { road: 'captain', from: 'a goblin captain', how: 'taken', bearers: ['Asa'] });
    core.destroy(core.layArtifact(STORMFELL, 4, at(5), { road: 'vault', how: 'vault' }), 'melted');
    w.step(20);
    const loaded = roundTrip(w.game).game;
    expect(loaded.hash()).toBe(w.game.hash());
    const again = loaded.world.scheduler.byId('13') as ItemsSystem;
    expect(again.core.get(id)?.art).toEqual(w.game.world.entities.get(id, C.Item)?.art);
    expect(again.core.artifacts.records).toEqual(reader.artifacts());
    expect(again.core.artifacts.records.map((r) => r.away?.how)).toEqual([undefined, 'destroyed']);
  });

  it('is loaded in no trap and built in none, but goes to the job that names it', () => {
    const { w, reader, core, at } = hall('t1519-trap');
    const art = core.layArtifact(MIREBROW, 2, at(4), { road: 'vault', how: 'vault' });
    const adapter = itemSourceOf(w.items, reader as never, w.readers.entities, w.game.world.registry);
    const types = [w.game.world.registry.table('items').index('mace')];
    expect(adapter.findItems({ types }, 1, at(5))).toEqual([]);
    expect(adapter.findItems({ itemId: art }, 1, at(5))).toEqual([art]);
    const plain = w.spawnItem('mace', 'iron', at(8));
    expect(adapter.findItems({ types }, 1, at(5))).toEqual([plain]);
  });

  it('gladdens who likes its kind, is missed by its maker, and is the hall\'s first in the legend', () => {
    const { w, core, at } = hall('t1519-thoughts');
    const dwarf = w.spawnDwarf({ at: at(8) });
    const mind = w.game.world.entities.get(dwarf, C.Personality) as Personality;
    w.game.world.entities.add(dwarf, C.Personality, { ...mind, likes: [w.game.world.registry.table('likes').index('great_axe') as never] });
    const id = core.layArtifact(STORMFELL, 3, at(4), { road: 'inspired', how: 'made', crafterId: dwarf });
    w.step(2);
    const texts = (): string[] => w.readers.of<MoraleReader>('15').thoughts(dwarf).map((t) => t.text);
    expect(texts()).toContain('Stormfell is ours now. Just what I like.');
    expect(w.game.world.fortress.milestones).toContainEqual(expect.objectContaining({ id: 'm_first_artifact', name: 'Stormfell' }));
    core.destroy(id, 'melted');
    w.step(2);
    expect(texts()).toContain('Stormfell is gone.');
  });

  it('says in its view and in the log all that it does', () => {
    const { w, core, at } = hall('t1519-words');
    const strings = new Strings(w.game.world.registry);
    const id = core.layArtifact(MIREBROW, 2, at(4), { road: 'captain', from: 'a goblin captain', kills: 2, bearers: ['Asa Forgehall'], flags: ItemFlag.Foreign });
    const words = { quality: 'Fine', enchant: null, creature: () => [] };
    const rows = artifactRows(w.readers, strings, id, words)?.flat().map((r) => `${r.spans.map((x) => x.text).join('')}${r.right === undefined ? '' : ` ${r.right}`}`);
    expect(rows).toEqual([
      'Fine · 708 ☼', 'Strength 4', 'Old edge 3', 'Its blows do 50% more damage.', 'Dread-song 2', 'A kill with it counts twice for morale.',
      'Goblin-forged -1', 'Its bearer does not like carrying it: -2.',
      'Borne by nobody', 'Borne only by order: it has a quirk.',
      'Taken Year 1 from a goblin captain', 'Kills 2 · bearers 1', 'Before: Asa Forgehall',
    ]);
    expect(artifactRows(w.readers, strings, w.spawnItem('mace', 'iron', at(6)), words)).toBeNull();
    const log = new AnnouncementLog(strings, w.game.world.registry);
    log.register(w.game.world.registrations.announcements);
    const said = (event: Record<string, unknown>): [string, string] | null => {
      const line = log.announce(event as never, w.readers, w.tick);
      return line === null ? null : [line.severity, line.line.text];
    };
    expect(said({ type: 'ArtifactGained', itemId: id, name: 'Mirebrow', how: 'taken' })).toEqual(['alert',
      'Mirebrow, an iron mace, is ours, taken from a goblin captain. Its blows do 50% more damage. A kill with it counts twice for morale. Its bearer does not like carrying it: -2.']);
    // Laid at the hearth by a party come home: nobody found it alone. One who took it up did.
    expect(said({ type: 'ArtifactGained', itemId: id, name: 'Mirebrow', how: 'found' })?.[1]).toMatch(/^Mirebrow, an iron mace, is ours: the party has brought it home\. Its blows/);
    expect(said({ type: 'ArtifactGained', itemId: id, name: 'Mirebrow', how: 'found', byId: w.spawnDwarf({ at: at(9), name: 'Asa Forgehall' }) })?.[1]).toMatch(/^Asa Forgehall has found Mirebrow, an iron mace\. /);
    expect(said({ type: 'ArtifactGained', itemId: id, name: 'Mirebrow', how: 'made' })).toBeNull();
    expect(said({ type: 'ArtifactLost', name: 'Mirebrow', how: 'sold', itemType: 'mace', material: 'iron' })).toEqual(['note', 'Mirebrow, an iron mace, is sold and gone.']);
  });
});
