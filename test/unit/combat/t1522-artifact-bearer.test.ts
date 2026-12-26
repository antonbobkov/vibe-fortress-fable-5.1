/**
 * T-1522, 16 § Bearing an artifact: the player gives an artifact to one dwarf, who keeps it through every
 * look at kit; a plain one a squad takes by itself; and one nobody bears any more is told of where it lies.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import type { ArtifactDesign } from '@core/artifacts';
import { C, ItemFlag } from '@core/components';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import { artifactRows } from '@ui/panels/look-artifact';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;
const design = (type: string, traits: string[], extra: Partial<ArtifactDesign> = {}): ArtifactDesign => ({ type, material: 'bronze', traits, name: `The ${type}`, ...extra });
const PLAIN_SWORD = design('short_sword', ['old_edge'], { name: 'Stormfell' });

function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const { entities } = w.game.world;
  const core = (w.game.world.scheduler.byId('13') as ItemsSystem).core;
  const combat = w.readers.of<CombatReader>('16');
  const send = (cmd: Record<string, unknown>) => w.game.world.applyCommand(cmd as never);
  const apply = (cmd: Record<string, unknown>) => expect(send(cmd), String(cmd['type'])).toEqual({ ok: true });
  let x = 20;
  const dwarf = (opts: Parameters<TestWorld['spawnDwarf']>[0] = {}): EntityId => {
    const id = w.spawnDwarf({ at: w.index((x += 2), 30, Z), ...opts });
    if ((opts.ageYears ?? 30) >= 12) for (const labor of ['mining', 'woodcutting', 'hauling', 'hunting']) apply({ type: 'SetLabor', dwarfId: id, labor, on: false });
    return id;
  };
  const lay = (d: ArtifactDesign, quality = 1): EntityId => core.layArtifact(d, quality, w.index((x += 2), 30, Z), { road: 'vault', how: 'vault' });
  const plain = (type: string, material = 'iron', n = 1): EntityId => w.spawnItem(type, material, w.index((x += 2), 30, Z), n);
  const give = (itemId: EntityId, dwarfId: EntityId) => apply({ type: 'SetBearer', itemId, dwarfId });
  const refused = (itemId: EntityId, dwarfId: EntityId) => (send({ type: 'SetBearer', itemId, dwarfId }) as { reason?: string }).reason;
  const squad = (members: EntityId[], equipment: Record<string, unknown> = {}): EntityId => {
    apply({ type: 'CreateSquad', name: 'Guard' });
    const squadId = combat.squads().at(-1)!.id;
    if (Object.keys(equipment).length > 0) apply({ type: 'SetSquadEquipment', squadId, equipment });
    apply({ type: 'SetSquadMembers', squadId, members });
    return squadId;
  };
  const eq = (id: EntityId) => entities.get(id, C.Equipment)!;
  const item = (id: EntityId) => entities.get(id, C.Item)!;
  const bearer = (id: EntityId): EntityId => item(id).art?.bearerId ?? 0;
  return { w, core, combat, send, apply, dwarf, lay, plain, give, refused, squad, eq, item, bearer };
}

describe('T-1522 the order', () => {
  it('puts it in the dwarf\'s hands at once, names it among the bearers, and takes it back where they stand', () => {
    const f = hall('t1522-order');
    const [asa, liv] = [f.dwarf({ name: 'Asa Forgehall' }), f.dwarf({ name: 'Liv Ironhand' })];
    const sword = f.lay(PLAIN_SWORD);
    f.give(sword, asa);
    expect(f.eq(asa).weapon).toBe(sword);
    expect(f.item(sword)).toMatchObject({ carriedBy: asa, ownerId: asa, art: { bearerId: asa, bearers: ['Asa Forgehall'] } });
    f.give(sword, liv);
    expect([f.eq(asa).weapon, f.eq(liv).weapon]).toEqual([0, sword]);
    expect(f.item(sword).art?.bearers).toEqual(['Asa Forgehall', 'Liv Ironhand']);
    f.give(sword, 0);
    expect(f.eq(liv).weapon).toBe(0);
    expect(f.item(sword)).toMatchObject({ carriedBy: 0, ownerId: 0, art: { lastBearerId: liv } });
    expect(f.w.game.world.entities.get(sword, C.Position)).toMatchObject({ x: f.w.game.world.entities.get(liv, C.Position)!.x });
    f.w.step(1);
    expect(f.w.events('BearerSet').map((e) => [e['prevId'], e['dwarfId'], e['fell']])).toEqual([[0, asa, undefined], [asa, liv, undefined], [liv, 0, undefined]]);
  });

  it('puts down what is in its place, and what two hands cannot hold beside it', () => {
    const f = hall('t1522-hands');
    const asa = f.dwarf();
    const [sword, shield, axe, crutch] = [f.lay(PLAIN_SWORD), f.lay(design('shield', ['arrow_turner'])), f.lay(design('great_axe', ['old_edge'])), f.lay(design('crutch', ['good_crutch'], { material: 'oak' }))];
    f.give(sword, asa);
    f.give(shield, asa);
    expect(f.combat.bearerPutsDown(axe, asa)).toEqual([sword, shield]);
    f.give(axe, asa);
    expect([f.eq(asa).weapon, f.eq(asa).shield, f.bearer(sword), f.bearer(shield)]).toEqual([axe, 0, 0, 0]);
    f.give(crutch, asa);
    expect([f.eq(asa).weapon, f.eq(asa).shield, f.bearer(axe)], 'a crutch takes a hand').toEqual([0, crutch, 0]);
    const cloak = f.lay(design('cloak', ['hearth_warm'], { material: 'wool_cloth' }));
    f.give(cloak, asa);
    expect(f.eq(asa).clothing.over).toBe(cloak);
    f.w.step(1);
    expect(f.w.events('BearerSet').some((e) => e['fell'] !== undefined), 'nothing the player ordered is told as a fall').toBe(false);
  });

  it('neither the order nor a squad takes a thing out of the bin a thief runs off with', () => {
    const f = hall('t1522-thief');
    const bin = f.plain('bin', 'oak');
    const sword = f.lay(PLAIN_SWORD);
    expect(f.core.putIn(sword, bin)).toBe(true);
    const thief = f.w.spawnCreature('gloam_snatcher', f.w.index(60, 60, Z), 'hostile:gloam');
    f.core.attachToCarrier(bin, thief);
    const asa = f.dwarf();
    expect(f.refused(sword, asa)).toBe('not_ours');
    f.squad([asa]);
    f.w.step(2);
    expect([f.eq(asa).weapon, f.item(sword).containerId]).toEqual([0, bin]);
    f.core.dropAt(bin, f.w.index(30, 30, Z));
    expect(f.refused(sword, asa)).toBeUndefined();
  });

  it('refuses with a reason: not an artifact, not ours, no fit dwarf, no hands, no rune, Jealous, Proud', () => {
    const f = hall('t1522-refuse');
    const [asa, child] = [f.dwarf(), f.dwarf({ ageYears: 6 })];
    const sword = f.lay(PLAIN_SWORD);
    expect(f.refused(f.plain('mace'), asa)).toBe('not_artifact');
    expect(f.refused(sword, child)).toBe('bad_dwarf');
    expect(f.refused(sword, 99_999)).toBe('bad_dwarf');
    for (const flag of [ItemFlag.Forbidden, ItemFlag.Merchant, ItemFlag.AtDepot, ItemFlag.Foreign]) {
      f.core.setFlag(sword, flag, true);
      expect(f.refused(sword, asa)).toBe('not_ours');
      f.core.setFlag(sword, flag, false);
    }
    const staff = f.lay(design('staff', ['deep_well'], { material: 'oak' }));
    expect(f.refused(staff, asa)).toBe('no_caster');
    expect(f.refused(staff, f.dwarf({ skills: { runecraft: 2 } }))).toBeUndefined();

    const helm = f.lay(design('helm', ['stalwart'], { quirk: 'jealous' }));
    f.give(sword, asa);
    expect(f.refused(helm, asa)).toBe('jealous');
    f.give(sword, 0);
    f.give(helm, asa);
    expect(f.refused(sword, asa), 'nor beside a Jealous one').toBe('jealous');

    const proud = f.lay(design('mace', ['old_edge'], { quirk: 'proud' }));
    expect(f.refused(proud, f.dwarf({ skills: { mace: 5 } }))).toBe('too_proud');
    const able = f.dwarf({ skills: { mace: 6 } });
    f.give(proud, able);
    const body = f.w.game.world.entities.get(asa, C.Body)!;
    f.w.game.world.entities.add(asa, C.Body, { ...body, permanent: ['lost_left_arm'] });
    expect(f.refused(f.lay(design('maul', ['old_edge'])), asa)).toBe('no_hands');
  });

  it('is kept through a save', () => {
    const f = hall('t1522-save');
    const asa = f.dwarf({ name: 'Asa Forgehall' });
    const sword = f.lay(PLAIN_SWORD);
    f.give(sword, asa);
    const back = roundTrip(f.w.game);
    expect(back.game.world.entities.get(sword, C.Item)).toEqual(f.item(sword));
    expect(back.game.world.entities.get(asa, C.Equipment)?.weapon).toBe(sword);
  });
});

describe('T-1522 the kit look', () => {
  it('never swaps, drops or hands in what is borne by order', () => {
    const f = hall('t1522-kept');
    const asa = f.dwarf();
    const [dagger, helm] = [f.lay(design('dagger', ['old_edge'], { material: 'copper' })), f.lay(design('helm', ['wide_brimmed'], { material: 'copper' }))];
    f.give(dagger, asa);
    f.give(helm, asa);
    const [steel, better, shield] = [f.plain('short_sword', 'steel'), f.plain('helm', 'steel'), f.plain('shield', 'iron')];
    const id = f.squad([asa], { weaponClass: 'sword', armor: 'leather' });
    expect([f.eq(asa).weapon, f.eq(asa).armor.head, f.eq(asa).shield]).toEqual([dagger, helm, shield]);
    f.apply({ type: 'SetSquadMembers', squadId: id, members: [] });
    expect([f.eq(asa).weapon, f.eq(asa).armor.head, f.eq(asa).shield]).toEqual([dagger, helm, 0]);
    expect([f.bearer(dagger), f.bearer(helm), f.item(steel).carriedBy, f.item(better).carriedBy]).toEqual([asa, asa, 0, 0]);
    const liv = f.dwarf();
    f.squad([liv]);
    expect(f.eq(liv).weapon, 'nor does another claim it').toBe(steel);
  });

  it('arms the bearer of a shield with one hand, in a squad of archers too', () => {
    const f = hall('t1522-shield');
    const asa = f.dwarf();
    const shield = f.lay(design('shield', ['arrow_turner']));
    f.plain('crossbow', 'steel');
    f.plain('great_axe', 'steel');
    const mace = f.plain('mace', 'copper');
    f.give(shield, asa);
    f.squad([asa], { ranged: true });
    expect([f.eq(asa).weapon, f.eq(asa).shield]).toEqual([mace, shield]);
  });

  it('takes a plain artifact by itself at half a point a trait point, and one with a quirk or a price never', () => {
    const f = hall('t1522-plain');
    const asa = f.dwarf({ name: 'Asa Forgehall' });
    f.lay(design('short_sword', ['old_edge'], { material: 'steel', quirk: 'heavy', name: 'Quirk' }));
    f.lay(design('short_sword', ['thirsting'], { material: 'steel', name: 'Price' }));
    const ordinary = f.plain('short_sword', 'iron');
    const id = f.squad([asa]);
    expect(f.eq(asa).weapon).toBe(ordinary);
    const taken = f.lay(design('short_sword', ['old_edge'], { material: 'iron', name: 'Plain' }));
    f.apply({ type: 'SetSquadEquipment', squadId: id, equipment: { weaponClass: 'any' } });
    expect(f.eq(asa).weapon).toBe(taken);
    expect(f.bearer(taken), 'worn, not borne by order').toBe(0);
    const rows = () => artifactRows(f.w.readers, new Strings(f.w.game.registry), taken, { quality: '', enchant: null, creature: (who) => [{ text: f.w.game.world.entities.get(who, C.Creature)!.name }] })![1]!.map((r) => r.spans[0]!.text + (r.spans[1]?.text ?? ''));
    expect(rows(), 'its view says who has it').toEqual(['Taken up by Asa Forgehall', 'As kit, by no order: a better piece may take its place.']);
    f.w.step(1);
    expect(f.w.events('ArtifactTakenUp').map((e) => [e['itemId'], e['dwarfId'], e['name']])).toEqual([[taken, asa, 'Plain']]);
    f.apply({ type: 'SetSquadMembers', squadId: id, members: [] });
    expect(f.eq(asa).weapon, 'and handed in').toBe(0);
    expect(rows()).toEqual(['Borne by nobody']);
  });
});

describe('T-1522 a Jealous artifact and the kit look', () => {
  it('has the squad\'s look take no artifact beside it, and put down one it took', () => {
    const f = hall('t1522-jealous-look');
    const asa = f.dwarf();
    const [helm, iron] = [f.lay(design('helm', ['stalwart'], { material: 'iron' })), f.plain('helm', 'iron')];
    f.squad([asa]);
    expect(f.eq(asa).armor.head).toBe(helm);
    const sword = f.lay(design('short_sword', ['old_edge'], { quirk: 'jealous' }));
    f.give(sword, asa);
    expect([f.eq(asa).weapon, f.eq(asa).armor.head]).toEqual([sword, iron]);
    expect(f.item(helm).carriedBy).toBe(0);
    f.give(sword, 0);
    expect(f.eq(asa).armor.head, 'and again once it is gone').toBe(helm);
  });
});

describe('T-1522 a bearer at work', () => {
  it('uses the borne pick for the job, and no one else is handed it as a tool', () => {
    const f = hall('t1522-pick');
    const [asa, liv] = [f.dwarf(), f.dwarf()];
    const pick = f.lay(design('pick', ['rock_eager'], { material: 'iron' }));
    f.w.step(1);
    const jobs = (f.w.game.world.scheduler.byId('11') as unknown as { board: { items: { findTool(t: string, from: number): number; heldTool(id: number, t: string): number } } }).board.items;
    expect(jobs.findTool('pick', f.w.index(30, 30, Z)), 'no job tool unasked').toBe(0);
    f.give(pick, asa);
    expect(jobs.heldTool(asa, 'pick')).toBe(pick);
    f.apply({ type: 'SetLabor', dwarfId: asa, labor: 'mining', on: true });
    const spare = f.plain('pick', 'iron');
    f.core.attachToCarrier(spare, asa);
    f.w.game.world.entities.add(asa, C.Worker, { ...f.w.game.world.entities.get(asa, C.Worker)!, toolId: spare });
    f.w.step(5);
    expect(jobs.heldTool(asa, 'pick'), 'the spare is put down').toBe(pick);
    expect(f.item(spare).carriedBy).not.toBe(asa);
    expect(f.eq(liv).weapon).toBe(0);
    expect(f.bearer(pick)).toBe(asa);
  });
});

describe('T-1522 nobody\'s again', () => {
  it('falls where its bearer dies, a cloak too, and the line names the place', () => {
    const f = hall('t1522-death');
    const asa = f.dwarf({ name: 'Asa Forgehall' });
    const [sword, cloak] = [f.lay(PLAIN_SWORD), f.lay(design('cloak', ['hearth_warm'], { material: 'wool_cloth', name: 'Greywrap' }))];
    f.give(sword, asa);
    f.give(cloak, asa);
    const p = f.w.game.world.entities.get(asa, C.Position)!;
    killCreature((f.w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(f.w.game.world.scheduler.byId('17')), asa, 'killed');
    f.w.step(20);
    expect(f.w.game.world.entities.alive(asa)).toBe(false);
    for (const id of [sword, cloak]) {
      expect(f.item(id)).toMatchObject({ carriedBy: 0, containerId: 0, ownerId: 0, art: { lastBearerId: asa } });
      expect(f.bearer(id)).toBe(0);
    }
    const fell = f.w.events('BearerSet').filter((e) => e['fell'] !== undefined);
    expect(fell.map((e) => [e['fell'], e['bearer'], e['prevId'], e['tile']]).sort()).toEqual([0, 1].map(() => ['death', 'Asa Forgehall', asa, f.w.index(p.x, p.y, p.z)]));
    expect(f.w.readers.of<ItemsReader>('13').artifacts().map((r) => [r.name, r.held])).toEqual([['Stormfell', true], ['Greywrap', true]]);
  });

  it('falls from arms that can hold it no longer', () => {
    const f = hall('t1522-arm');
    const asa = f.dwarf();
    const axe = f.lay(design('great_axe', ['old_edge']));
    f.give(axe, asa);
    const body = f.w.game.world.entities.get(asa, C.Body)!;
    f.w.game.world.entities.add(asa, C.Body, { ...body, permanent: ['lost_left_arm'] });
    f.w.game.world.emit({ type: 'LimbLost', id: asa, part: 'left_arm' } as never);
    f.w.step(2);
    expect([f.eq(asa).weapon, f.bearer(axe)]).toEqual([0, 0]);
    expect(f.w.events('BearerSet').at(-1)).toMatchObject({ fell: 'dropped', prevId: asa });
  });
});
