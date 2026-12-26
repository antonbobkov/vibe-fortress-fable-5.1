/** T-1708: the party that waits in the hills is called in on the enemy's back (27 § The road, *Calling them in*). */

import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { Command } from '@core/commands';
import { CALL_IN_CLEAR } from '@systems/sorties';
import { SortiesPanel, drawSortiesPanel } from '@ui/panels/sorties';
import type { PanelContext } from '@ui/panels/context';
import { Strings } from '@ui/strings';
import { ConfirmScreen } from '@ui/screens/confirm';
import { surface } from '../ui/ui-fixture';
import { waitingRaid } from './raid-hall';

const LONG = 240_000;

describe('T-1708 calling them in', () => {
  it('asks with who, where and how far the enemy is; they step on there under orders, their goods at their feet', () => {
    const h = waitingRaid(40, { beasts: [] });
    const { world, registry } = h.w.game;
    const { map, entities } = world;
    const strings = new Strings(registry);
    const asked: { id: string; params: Readonly<Record<string, string | number>>; run: () => void }[] = [];
    const sent: Command[] = [];
    const focus: number[] = [];
    const panel = new SortiesPanel();
    const ctx = { readers: h.w.readers, registry, strings, submit: (c: Command) => { sent.push(c); }, focusOn: (t: number) => { focus.push(t); }, confirm: (id: string, params: Readonly<Record<string, string | number>>, run: () => void) => { asked.push({ id, params, run }); } } as unknown as PanelContext;
    const s = surface(60, 60);
    drawSortiesPanel(s, { col: 0, row: 0, cols: 60, rows: 60 }, panel, ctx);
    expect(s.lines().join('\n')).toContain('[c] call them in now');
    const now = h.reader().callIn()!;
    expect(now.tile).toBe(h.gate);
    expect(now.foes?.tiles).toBeGreaterThanOrEqual(CALL_IN_CLEAR);
    expect(panel.key(ctx, { key: 'c', shift: false, ctrl: false, alt: false } as never)).toBe(true);
    const q = surface(100, 30);
    new ConfirmScreen(registry, strings, asked[0]!.id, asked[0]!.params, () => {}).draw(q);
    const text = q.lines().map((l) => l.replace(/[│║]/g, ' ').trim()).join(' ').replace(/\s+/g, ' ');
    expect(text).toContain(`${now.dwarves.length} dwarves would step on at the`);
    expect(text).toContain(`3 goblin warriors, and the nearest is ${now.foes!.tiles} tiles from there`);

    asked[0]!.run();
    expect(focus).toEqual([h.gate]);
    expect(world.applyCommand(sent[0] as never)).toMatchObject({ ok: true });
    for (const id of now.dwarves) {
      expect(world.services.movement!.tileOf(id)).toBe(h.gate);
      expect(h.reader().marchTile(id)).toBe(-1);
    }
    const told = h.reader().sent()[0]!;
    expect(told.told?.takings?.length ?? 0).toBeGreaterThan(0);
    // All they brought lies there and nowhere else.
    for (const taken of told.told!.takings!.filter((t) => t.what === 'item')) {
      expect(entities.with(C.Item).some((id) => entities.get(id, C.Item)!.carriedBy === 0 && entities.get(id, C.Position)?.z === map.zOf(h.gate) && map.index(entities.get(id, C.Position)!.x, entities.get(id, C.Position)!.y, map.zOf(h.gate)) === h.gate && registry.table<{ id: string }>('items').byIndex(entities.get(id, C.Item)!.type)?.id === taken.good), taken.good).toBe(true);
    }
    expect(told.tale?.lines.at(-1)?.beat).toBe('home.called');
    // The squad is the player's from there: sent at the goblins, it goes.
    expect(world.applyCommand({ type: 'SquadOrder', squadId: h.squad, order: { kind: 'kill', targetId: h.goblins[0] } } as never)).toMatchObject({ ok: true });
    h.w.until(() => h.goblins.some((id) => !entities.alive(id) || (entities.get(id, C.Body)?.parts.some((p) => p.wounds.length > 0) ?? false)), 2400);
    expect(h.goblins.some((id) => !entities.alive(id) || (entities.get(id, C.Body)?.parts.some((p) => p.wounds.length > 0) ?? false))).toBe(true);
    expect(world.applyCommand({ type: 'CallInSortie', sortieId: told.id } as never)).toMatchObject({ ok: false, reason: 'precondition_failed' });
  }, LONG);

  it('goes round to the edge farthest from an enemy who stands where they left', () => {
    const h = waitingRaid(4);
    const now = h.reader().callIn()!;
    expect(now.tile).not.toBe(h.gate);
    expect(now.foes!.tiles).toBeGreaterThan(CALL_IN_CLEAR);
  }, LONG);
});
