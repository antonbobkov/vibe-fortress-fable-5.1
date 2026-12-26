/** The review of daily life (2026-12-26): one who was held and is home before his wounds have closed is nursed like any other. */
import { expect, it } from 'vitest';
import { C, type Body } from '@core/components';
import { BODY_SLOTS } from '@core/types';
import type { SortiesStateV1 } from '@systems/sorties';
import { campHall } from './camp-hall';

it('a dwarf bought back in the second week with a gash in his arm heals at home', () => {
  const h = campHall();
  const who = h.fighters[0]!;
  h.ends({ taken: [who], standing: 5 });
  h.raid('goblin_camp');
  const { entities } = h.w.game.world;
  const away = entities.get(who, C.Away)!;
  const body = JSON.parse(away.kept['Body']!) as Body;
  const arm = BODY_SLOTS.indexOf('left_arm');
  const wound = { type: 'cut', severity: 'serious', damage: 10, pain: 12, bleed: 1, bandaged: false, cleaned: false, sutured: false, splinted: false, infected: false, healRemaining: 90_000, createdTick: h.w.tick };
  const hurt = { ...body, parts: body.parts.map((p, k) => (k === arm ? { ...p, hp: p.hp - 10, wounds: [wound] } : p)) };
  entities.add(who, C.Away, { ...away, kept: { ...away.kept, Body: JSON.stringify(hurt) } });
  // The price is paid, and he is at the gate tomorrow.
  const state = h.system().serialize() as SortiesStateV1;
  h.system().deserialize({ ...state, held: state.held!.map((x) => ({ ...x, due: h.w.tick, how: 'bought' as const })) }, undefined as never);
  h.pass(1);
  expect(h.events.filter((e) => e.type === 'CaptiveReturned').map((e) => e['dwarfId'])).toEqual([who]);
  const left = (): number => entities.get(who, C.Body)!.parts.flatMap((p) => p.wounds).reduce((n, w) => n + w.healRemaining, 0);
  const then = left();
  expect(then).toBeGreaterThan(0);
  h.pass(1);
  expect(left()).toBeLessThan(then);
}, 300_000);
