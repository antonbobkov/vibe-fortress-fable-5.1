/**
 * T-1106: what a creature carries is drawn (23 § Graphical mode › Creatures): a dead dwarf across
 * the arms in its looks' colours in their pallor, in front of the carrier facing the camera and
 * behind it facing away; goods by their kind at the hands or on the shoulder; a raider's loot. A
 * coffin holding its dead is shut with a name plate, an empty one open (› Buildings).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { C, type Building, type Corpse, type Item } from '@core/components';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, DrawOp, SpriteOp } from '@render/iso/draw-list';
import { pale } from '@render/iso/layers/items';
import { ART_MODULES } from '@render/iso/painter';
import { toTurn } from '@render/iso/projection';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SceneLayers } from '@render/scene/scene';
import { appearanceOf, dwarfColors } from '@render/sprites/appearance';
import { CARRY_BODY_KEYS, carryKeyOf } from '@render/sprites/art/carried';
import { SpriteAtlas } from '@render/sprites/atlas';
import { FACINGS } from '@render/sprites/registry';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

const registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const Z = FLAT_TEST_SURFACE_Z;
/** Midday: the surface in full light, so a tint is its colour undimmed. */
const NOON = 12 * TICKS_PER_HOUR;

/** Every frame id a key may draw, in any animation and facing. */
function framesOf(key: string): Set<number> {
  const s = atlas.resolve(key);
  const out = new Set<number>();
  for (const anim of s.def === null ? ['idle'] : Object.keys(s.def.frames)) {
    for (let f = 0; f < (s.def?.frames[anim] ?? 1); f += 1) for (let facing = 0; facing < FACINGS; facing += 1) out.add(atlas.frame(s, anim, f * 125, facing).id);
  }
  return out;
}

function sprites(list: DrawList): SpriteOp[] {
  const ops: readonly DrawOp[] = list.levels.find((l) => l.z === Z)?.moving ?? [];
  return ops.filter((op): op is SpriteOp => op.kind === 'sprite');
}

/** A dwarf on open ground holding the corpse of a dead dwarf, and the iso renderer over it. */
function carrying(): { w: TestWorld; dwarf: EntityId; corpse: EntityId; x: number; y: number } {
  const w = new TestWorld({ seed: 't1106', world: 'flat-test', embark: 'none', startTick: NOON });
  const x = 20;
  const y = 20;
  const dwarf = w.spawnDwarf({ at: w.index(x, y, Z), name: 'Knud Ironhand' });
  const corpse = w.spawnItem('corpse', 'granite', w.index(x + 1, y, Z));
  const entities = w.game.world.entities;
  entities.add(corpse, C.Corpse, { species: registry.table('creatures').index('dwarf'), diedTick: 0, wornItems: [], dwarfName: 'Revna Graniteshield' } as Corpse);
  w.items.attachToCarrier(corpse, dwarf);
  (entities.get(dwarf, C.Worker) as { carrying: EntityId }).carrying = corpse;
  return { w, dwarf, corpse, x, y };
}

function draw(w: TestWorld, x: number, y: number, turn: number, renderer = new IsoRenderer({ registry, palette, atlas })): DrawList {
  const camera = new IsoCamera(w.game.world.readers.map);
  camera.resize(320, 240);
  camera.turnBy(toTurn(turn));
  camera.centreOn(x, y, Z);
  return renderer.build({ readers: w.game.world.readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 });
}

describe('T-1106 what a creature carries', () => {
  it('names a carried thing by its kind', () => {
    expect(carryKeyOf('container/barrel')).toBe('carry:barrel');
    expect(carryKeyOf('container/bag')).toBe('carry:sack');
    expect(carryKeyOf('container/bin')).toBe('carry:crate');
    expect(carryKeyOf('wood/log')).toBe('carry:log');
    expect(carryKeyOf('stone/raw')).toBe('carry:block');
    expect(carryKeyOf('weapon/melee')).toBe('carry:long');
    expect(carryKeyOf('food/cheese')).toBe('carry:bundle');
    // Every kind has art.
    const rows = registry.table<{ id: string; category: string }>('items');
    for (const row of rows.ids().map((id) => rows.byId(id))) {
      expect(atlas.resolve(carryKeyOf(row?.category ?? '')).coverage).toBe('own');
    }
  });

  it('T-1530: draws a fallen dwarf in its carrier\'s arms in its own colours, and not a second time on the floor', () => {
    const w = new TestWorld({ seed: 't1530-drawn', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: NOON });
    const [x, y] = [20, 20];
    w.build('bed', w.index(50, y, Z), 'oak');
    w.zone('hospital', [w.index(50, y, Z)]);
    const patient = w.spawnDwarf({ at: w.index(x, y, Z), name: 'Revna Graniteshield' });
    const carrier = w.spawnDwarf({ at: w.index(x + 1, y, Z), name: 'Knud Ironhand' });
    const body = w.game.world.entities.get(patient, C.Body)!;
    body.blood = Math.floor(body.maxBlood * 0.3);
    body.conscious = false;
    w.game.world.emit({ type: 'DamageDealt', defenderId: patient, attackerId: 0, part: 'torso', damageType: 'edge', amount: 1 });
    w.until(() => w.readers.of<JobsReader>('11').carriedBy(carrier) === patient, 600);
    const at = w.map.unpack(w.movement.tileOf(carrier));
    const looks = dwarfColors(appearanceOf('Revna Graniteshield', 'dwarf'));
    const ops = sprites(draw(w, at.x, at.y, 0));
    const op = (key: string): SpriteOp | undefined => ops.find((o) => framesOf(key).has(o.frame.id));
    expect([CARRY_BODY_KEYS.skin, CARRY_BODY_KEYS.clothes, CARRY_BODY_KEYS.hair].map((k) => op(k)?.tint)).toEqual([looks.skin, looks.clothes, looks.hair]);
    expect(ops.filter((o) => framesOf('dwarf:body/adult').has(o.frame.id))).toHaveLength(1);
  });

  it('draws a dead dwarf across the carrier\'s arms in its pallor: in front facing the camera, behind facing away', () => {
    const { w, x, y } = carrying();
    const looks = dwarfColors(appearanceOf('Revna Graniteshield', 'dwarf'));
    const bodyFrames = framesOf('dwarf:body/adult');
    const seen = new Set<string>();
    for (const turn of [0, 1, 2, 3]) {
      const ops = sprites(draw(w, x, y, turn));
      const at = (key: string): number => ops.findIndex((op) => framesOf(key).has(op.frame.id));
      const skin = ops[at(CARRY_BODY_KEYS.skin)];
      const clothes = ops[at(CARRY_BODY_KEYS.clothes)];
      const hair = ops[at(CARRY_BODY_KEYS.hair)];
      expect(skin?.tint).toBe(pale(looks.skin));
      expect(clothes?.tint).toBe(pale(looks.clothes));
      expect(hair?.tint).toBe(pale(looks.hair));
      const carrier = ops.findIndex((op) => bodyFrames.has(op.frame.id));
      const facing = [0, 1, 2, 3].find((f) => atlas.frame(atlas.resolve('dwarf:body/adult'), 'idle', 0, f).id === ops[carrier]?.frame.id);
      const away = facing === 2 || facing === 3;
      seen.add(away ? 'away' : 'toward');
      // Facing the camera the body is drawn over the carrier; facing away, under it.
      expect(at(CARRY_BODY_KEYS.skin) > carrier, `turn ${turn}`).toBe(!away);
    }
    expect([...seen].sort()).toEqual(['away', 'toward']);
  });

  it('draws nothing in the hands of a dwarf carrying nothing, and goods by their kind', () => {
    const { w, dwarf, x, y } = carrying();
    const worker = w.game.world.entities.get(dwarf, C.Worker) as { carrying: EntityId };
    worker.carrying = 0;
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const carried = new Set([...Object.values(CARRY_BODY_KEYS), 'carry:barrel'].flatMap((k) => [...framesOf(k)]));
    expect(sprites(draw(w, x, y, 0, renderer)).filter((op) => carried.has(op.frame.id))).toEqual([]);
    const barrel = w.spawnItem('barrel', 'oak', w.index(x, y + 1, Z));
    w.items.attachToCarrier(barrel, dwarf);
    worker.carrying = barrel;
    const ops = sprites(draw(w, x, y, 0, renderer)).filter((op) => framesOf('carry:barrel').has(op.frame.id));
    expect(ops).toHaveLength(1);
    expect(ops[0]?.tint).toBe(palette.color((registry.table<{ id: string; color: string }>('materials').byId('oak')?.color ?? '')));
  });

  it('a raider carries the largest of its party\'s loot it holds', () => {
    const w = new TestWorld({ seed: 't1106-loot', world: 'flat-test', embark: 'none' });
    const at = w.index(20, 20, Z);
    const raider = w.spawnCreature('gloam_warrior', at, 'hostile:gloam');
    const entities = w.game.world.entities;
    const party = entities.create('party');
    const cheese = w.spawnItem('cheese', 'cheese', w.index(21, 20, Z));
    const log = w.spawnItem('log', 'oak', w.index(21, 20, Z));
    const elsewhere = w.spawnItem('barrel', 'oak', w.index(22, 20, Z));
    w.items.attachToCarrier(cheese, raider);
    w.items.attachToCarrier(log, raider);
    entities.add(party, C.Party, { loot: [cheese, elsewhere, log] } as never);
    entities.add(raider, C.Hostile, { partyId: party, role: 'warrior', behaviorState: 'loot', stealthed: false, spotted: true, breakingDoorId: 0 } as never);
    const scene = new SceneLayers(registry);
    scene.beginFrame(w.game.world.readers, {});
    expect(scene.creatures(at)[0]?.carrying).toBe(log);
  });

  it('an occupied coffin is shut over its dead; an empty one stands open', () => {
    const w = new TestWorld({ seed: 't1106-coffin', world: 'flat-test', embark: 'none' });
    const at = w.index(20, 20, Z);
    const coffin = w.build('coffin', at, 'granite');
    const scene = new SceneLayers(registry);
    scene.beginFrame(w.game.world.readers, {});
    expect(scene.building(at)?.state).toBeNull();
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const shown = (): Set<number> => new Set(draw(w, 20, 20, 0, renderer).levels.flatMap((l) => l.layers.flatMap((layer) => layer.ops)).filter((op): op is SpriteOp => op.kind === 'sprite').map((op) => op.frame.id));
    const open = atlas.frame(atlas.resolve('building:coffin'), 'idle', 0, 0);
    const shut = atlas.frame(atlas.resolve('building:coffin'), 'occupied', 0, 0);
    expect(shut.id).not.toBe(open.id);
    expect(atlas.pixels(shut).data).not.toEqual(atlas.pixels(open).data);
    expect(shown().has(open.id)).toBe(true);
    const entities = w.game.world.entities;
    const b = entities.get(coffin, C.Building) as Building;
    entities.add(coffin, C.Building, { ...b, settings: { ...b.settings, occupantId: 12345 } });
    renderer.onEvents([{ type: 'Buried', dwarfId: 12345, coffinId: coffin, tombTier: 'none' } as never]);
    scene.beginFrame(w.game.world.readers, {});
    expect(scene.building(at)?.state).toBe('occupied');
    const after = shown();
    expect(after.has(shut.id)).toBe(true);
    expect(after.has(open.id)).toBe(false);
  });

  it('a memorial slab bearing a name is carved; a blank one is not', () => {
    const slab = atlas.resolve('building:memorial_slab');
    expect(atlas.pixels(atlas.frame(slab, 'occupied', 0, 0)).data).not.toEqual(atlas.pixels(atlas.frame(slab, 'idle', 0, 0)).data);
    const w = new TestWorld({ seed: 't1106-slab', world: 'flat-test', embark: 'none' });
    const at = w.index(20, 20, Z);
    const item = w.spawnItem('memorial_slab', 'granite', w.index(21, 20, Z));
    (w.game.world.entities.get(item, C.Item) as Item).memorialDwarfId = 777;
    w.build('memorial_slab', at, 'granite', 0, item);
    const scene = new SceneLayers(registry);
    scene.beginFrame(w.game.world.readers, {});
    expect(scene.building(at)?.state).toBe('occupied');
  });
});
