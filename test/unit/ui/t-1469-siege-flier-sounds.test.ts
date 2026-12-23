/**
 * T-1469 (26 § Siege and flier sounds): each new row's trigger names an event the game has, with
 * fields that event carries, and plays its row when that event comes as the game emits it: the
 * catapult heard at its own tile (`@from`), a blow matched by its attacker's species; and a roost's
 * bats in view raise the ambience's `roost` layer, their cues playing.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { SOUND_TRIGGER, type SoundDef } from '@content/schema';
import { SoundBoard, type SoundView } from '@ui/sounds';
import { Ambience, ambienceLevels, placeOfView } from '@ui/ambience';
import { EVENT_FIELDS, EVENT_TYPES, type EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import { C } from '@core/components';

const registry = loadContent();
const table = registry.table<SoundDef>('sounds');
const SOUNDS = table.ids().map((id) => table.byId(id) as SoundDef);
const NEW = ['ladder', 'rungs', 'timber_fall', 'engine_set', 'catapult', 'stone_strike', 'stone_thud', 'wall_break', 'screech', 'bite'];
const creatures = registry.table('creatures');
const W = 100;
const H = 100;
const at = (x: number, y: number, z: number): number => (z * H + y) * W + x;
const VIEW: SoundView = { centre: { x: 50, y: 50, z: 20 }, box: { x0: 30, y0: 30, x1: 70, y1: 70 } };
/** Creature 7 stands in the view's middle and is of `species`; a bat's `Wild` record for the ambience. */
function readers(species: number, bats: { state: string }[] = []): ReaderSet {
  return {
    map: { w: W, h: H, d: 40, index: at, unpack: (i: number) => ({ x: i % W, y: Math.floor(i / W) % H, z: Math.floor(i / (W * H)) }), fluidAt: () => 0, flagsAt: () => 0 },
    entities: {
      get: (id: number, component: unknown) => {
        if (component === C.Position) return id === 7 || id >= 100 ? { x: 50, y: 50, z: 20 } : undefined;
        if (component === C.Creature) return id === 7 ? { species } : undefined;
        if (component === C.Wild) return id >= 100 ? { ...bats[id - 100], roost: at(50, 50, 20) } : undefined;
        return undefined;
      },
      kind: () => 'creature',
    },
    calendar: { tick: 1, season: 0, isDaylight: false },
    has: (id: string) => id === '08',
    of: () => ({ wildList: () => bats.map((_, k) => 100 + k) }),
  } as unknown as ReaderSet;
}

describe('T-1469: the siege and the fliers are heard', () => {
  it('each new trigger names a real event and its fields, and plays its row on the event as emitted', () => {
    const events = new Set<string>(EVENT_TYPES);
    let checked = 0;
    for (const def of SOUNDS.filter((d) => NEW.includes(d.id))) {
      for (const entry of def.plays) {
        const m = SOUND_TRIGGER.exec(entry);
        expect(m?.[4], `${def.id}: ${entry} is an event trigger`).toBe('event');
        const type = m?.[5] as EventType;
        expect(events.has(type), `${def.id}: ${type} is an event`).toBe(true);
        const fields = EVENT_FIELDS[type].replace(/\(.*\)/g, '').split(/[\s,[\]]+/).filter((f) => f !== '');
        const field = m?.[6];
        const place = m?.[8];
        for (const f of [field, place]) if (f !== undefined) expect(fields, `${def.id}: ${type} has ${f}`).toContain(f);
        // The event as the game emits it: a species by its row id, a creature by its entity id; a
        // placed trigger's own tile in view, the event's `tile` far out of it.
        const event: Record<string, unknown> = { type, id: 7, tile: place === undefined ? at(50, 50, 20) : at(5, 5, 20) };
        let species = 0;
        if (field === 'species') event['species'] = m?.[7];
        else if (field?.endsWith('Id') === true) {
          event[field] = 7;
          species = creatures.index(m?.[7] as string);
        } else if (field !== undefined) event[field] = m?.[7] === 'true' ? true : m?.[7] === 'false' ? false : m?.[7];
        if (place !== undefined) event[place] = at(52, 50, 20);
        const board = new SoundBoard(SOUNDS, () => 0.5, (id) => creatures.index(id));
        board.onEvents([event as GameEvent]);
        const cues = board.frame(0, readers(species), VIEW);
        expect(cues.map((c) => c.id), `${def.id} plays on ${entry}`).toContain(def.id);
        checked += 1;
      }
    }
    expect(checked).toBe(13);
    // A blow by another species makes no bite.
    const board = new SoundBoard(SOUNDS, () => 0.5, (id) => creatures.index(id));
    board.onEvents([{ type: 'DamageDealt', defenderId: 7, attackerId: 7 } as unknown as GameEvent]);
    expect(board.frame(0, readers(creatures.index('dwarf')), VIEW).map((c) => c.id)).not.toContain('bite');
  });

  it("a roost's bats in view raise the roost layer, sleeping ones less, and its cues play", () => {
    const box = VIEW.box;
    const asleep = placeOfView(readers(0, [{ state: 'sleep' }, { state: 'sleep' }]), VIEW.centre, box).bats ?? 0;
    const awake = placeOfView(readers(0, [{ state: 'idle' }, { state: 'idle' }]), VIEW.centre, box).bats ?? 0;
    expect(awake).toBe(2);
    expect(asleep).toBeGreaterThan(0);
    expect(asleep).toBeLessThan(awake);
    expect(placeOfView(readers(0), VIEW.centre, box).bats).toBe(0);
    const place = { outdoors: 0, cavern: true, magma: 0, season: 0, daylight: false, weather: 'clear' };
    expect(ambienceLevels({ ...place, bats: 2 }).roost).toBeGreaterThan(0);
    expect(ambienceLevels({ ...place, bats: 40 }).roost).toBe(1);
    expect(ambienceLevels(place).roost).toBe(0);
    const out = { now: 0, played: [] as string[], setAmbienceAudible: () => undefined, setAmbienceVolume: () => undefined, setLoop: () => undefined, playAmbient(id: string) { this.played.push(id); } };
    const ambience = new Ambience(registry, () => 0.5);
    ambience.attach(() => out as never);
    for (let k = 0; k < 40; k += 1) {
      ambience.update(() => ({ ...place, bats: 4 }), { ambience: true, ambienceVolume: 50 });
      out.now += 0.5;
    }
    expect(out.played).toEqual(expect.arrayContaining(['flutter', 'squeak']));
  });
});
