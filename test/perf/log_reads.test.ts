/**
 * How the log reads (reports/audits/2026-12-26-how-the-log-reads.md): halls played on from saves with their own standing orders, and
 * every line the player would be shown written down, with what it did: a new line, one that counted up, a flash, a pause.
 *
 *   LOG_SAVES=<dir with *.deepholm> LOG_HALLS=peril4,cavern LOG_DAYS=56 npx vitest run -c vitest.perf.config.ts test/perf/log_reads.test.ts
 *
 * The player is a simple one: the doors shut while raiders are on the map (nine days at the most), every question is answered with
 * yes, drink and meals and coffins are kept, and the hall named in `LOG_RAIDS` sends its best squad out every twelve days. The
 * lines go to `LOG_OUT/<hall>.jsonl`; `LOG_SHOT=1.5` saves the hall with its log a day and a half in and stops there, for a still. It uses only what builds since 2026-12-20 have, so an older build can be set beside this one.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadGame, saveGame } from '@app/game-save';
import { C } from '@core/components';
import { jsonSection } from '@app/save-manager';
import { TICKS_PER_DAY } from '@core/constants';
import type { Command } from '@core/commands';
import type { GameEvent } from '@core/events';
import { computeLayout } from '@render/cellbuffer';
import { lineText, type LogLine } from '@ui/announcements';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState, fromSaved, toSaved, type SavedUiState } from '@ui/ui-state';
import { keymap, registry, strings } from '../unit/ui/ui-fixture';

const DIR = process.env['LOG_SAVES'] ?? 'out/lr-saves';
const HALLS = (process.env['LOG_HALLS'] ?? '').split(',').filter((h) => h !== '');
const RAIDS = (process.env['LOG_RAIDS'] ?? 'raider').split(',');
const DAYS = Number(process.env['LOG_DAYS'] ?? 56);
const OUT = process.env['LOG_OUT'] ?? 'out/log-reads';
const SHOT = Number(process.env['LOG_SHOT'] ?? 0);
const ALERT_DAYS = 9;
const RAID_EVERY = 12;

/** What one line did at one moment. */
interface Row { id: number; tick: number; day: number; severity: string; key: string; text: string; category?: string; what: 'new' | 'count' | 'told'; last?: string; flash?: true; pause?: true; count?: number; days?: number }

async function play(hall: string): Promise<Record<string, unknown>> {
  const loaded = await loadGame(new Uint8Array(readFileSync(`${DIR}/${hall}.deepholm`)), { registry, now: () => 0 });
  const { game } = loaded;
  const { world } = game;
  const { entities } = world;
  const ui = defaultUiState(0);
  let paused = false;
  const host = {
    readers: world.readers, registry, ui, submit: () => undefined, speed: () => (paused ? 0 : 1), setSpeed: (s: number) => { if (s === 0) paused = true; },
    pan: () => undefined, changeZ: () => undefined, centerOn: () => undefined, home: () => undefined, zoom: () => undefined,
    layout: () => computeLayout(137, 77, true), precondition: () => true, registeredPanels: () => world.registrations.panels,
    announcements: () => world.registrations.announcements, now: () => world.calendar.tick * 50,
  } as unknown as FortressHost;
  const screen = new FortressScreen(host, keymap, strings);
  if (loaded.ui !== null) screen.log.lines.push(...fromSaved(ui, loaded.ui as SavedUiState));
  ui.panel = null;
  const known = new Map<LogLine, { count: number; tick: number; days: number; row?: Row | undefined }>();
  for (const line of screen.log.lines) known.set(line, { count: line.count, tick: line.tick, days: line.days ?? 1 });
  const from = world.calendar.tick;
  const rows: Row[] = [];
  const said: Record<string, string> = {};
  const command = (cmd: Record<string, unknown>): boolean => {
    try {
      const r = world.applyCommand(cmd as unknown as Command);
      said[String(cmd['type'])] = r.ok ? 'ok' : r.reason;
      return r.ok;
    } catch (e) { said[String(cmd['type'])] = String(e).slice(0, 80); return false; }
  };
  const todo: (() => void)[] = [];
  let ids = 0;
  // The player does as the line says: the door by which the hall lies open is set to Lock on alert, and locked now.
  const shutDoor = (at: number): void => {
    const p = world.map.unpack(at);
    for (const id of entities.with(C.Building)) {
      const q = entities.get(id, C.Position);
      if (q !== undefined && q.z === p.z && Math.abs(q.x - p.x) <= 1 && Math.abs(q.y - p.y) <= 1) command({ type: 'SetDoorMode', buildingId: id, mode: 'lock_on_alert' });
    }
  };
  const parties = new Set<number>();
  let shutSince = -1;
  world.onEvents((events: readonly GameEvent[]) => {
    paused = false;
    const flashed = (screen as unknown as { flashUntil: number }).flashUntil;
    screen.onEvents(events);
    const flash = (screen as unknown as { flashUntil: number }).flashUntil !== flashed;
    const { tick } = world.calendar;
    const now: Row[] = [];
    const { lines } = screen.log;
    for (let k = Math.max(0, lines.length - 120); k < lines.length; k += 1) {
      const line = lines[k] as LogLine;
      const was = known.get(line);
      if (was !== undefined && was.count === line.count && was.tick === line.tick) continue;
      const days = line.days ?? 1;
      const grew = was !== undefined && was.count === line.count && was.days === days;
      known.set(line, { ...was, count: line.count, tick: line.tick, days });
      // A line that only took new words is written down once, with its last ones.
      if (grew) continue;
      now.push({ id: was?.row?.id ?? (ids += 1), tick, day: Math.floor(tick / TICKS_PER_DAY) + 1, severity: line.severity, key: line.key ?? '', text: lineText(line, strings), ...(line.category === undefined ? {} : { category: line.category }),
        what: was === undefined ? 'new' : was.count < line.count ? 'count' : 'told', ...(line.count > 1 ? { count: line.count } : {}), ...(line.days === undefined ? {} : { days: line.days }) });
      if (was?.row === undefined) (known.get(line) as { row?: Row }).row = now[now.length - 1] as Row;
      if (String(line.key).startsWith('announce.hall_open') && line.focus !== undefined) { const at = line.focus; todo.push(() => shutDoor(at)); }
    }
    // The pause and the flash belong to the gravest line of the batch.
    const rank = (r: Row): number => (r.severity === 'danger' ? 2 : r.severity === 'alert' ? 1 : 0);
    const top = [...now].sort((a, b) => rank(b) - rank(a))[0];
    if (top !== undefined && flash) top.flash = true;
    if (paused) { if (top !== undefined) top.pause = true; else now.push({ id: 0, tick, day: Math.floor(tick / TICKS_PER_DAY) + 1, severity: 'none', key: 'pause', text: events.map((e) => e.type).join(' '), what: 'new', pause: true }); }
    rows.push(...now);
    for (const e of events) {
      if (e.type === 'RaidArrived' && ['raid', 'siege', 'ambush', 'bandits', 'bandit'].includes(String(e['kind']))) parties.add(Number(e['partyId']));
      if (e.type === 'RaidEnded') parties.delete(Number(e['partyId']));
      const type = e.type as string;
      if (type === 'HarvestOffered') todo.push(() => command({ type: 'AnswerHarvest', answer: 'yes' }));
      if (type === 'MidwinterOffered') todo.push(() => command({ type: 'AnswerMidwinter', answer: 'yes' }));
      if (type === 'TravellerOffered') todo.push(() => command({ type: 'AnswerTraveller', answer: 'yes' }));
      if (type === 'GuestCame') todo.push(() => command({ type: 'AnswerGuest', answer: 'yes' }));
      if (type === 'RaidersOffer') todo.push(() => command({ type: 'AnswerRaiders', partyId: e['partyId'], answer: 'yes' }));
      if (type === 'InspirationOffered' || type === 'InspirationStruck') todo.push(() => command({ type: 'AnswerInspiration', inspirationId: e['inspirationId'], answer: 'yes' }));
      if (type === 'SortieShort') todo.push(() => command({ type: 'AnswerMuster', sortieId: e['sortieId'], answer: 'go', without: e['missing'] }));
      if (type === 'RansomAsked') todo.push(() => command({ type: 'PayRansom', dwarfId: e['dwarfId'] }));
    }
  });
  // The standing orders: what the hall's own player had, and drink, meals and coffins where it had none.
  const orders = (): void => {
    const types = registry.table<{ id: string }>('recipes');
    const buildings = registry.table<{ id: string }>('buildings');
    for (const [workshop, recipeId, threshold] of [['still', 'brew', 80], ['kitchen', 'cook_easy_meal', 30], ['mason', 'make_coffin_stone', 2]] as const) {
      const at = entities.with(C.Workshop).find((id) => buildings.byIndex(entities.get(id, C.Building)?.type ?? -1)?.id === workshop);
      if (at === undefined || !types.has(recipeId)) continue;
      const has = ((entities.get(at, C.Workshop) as unknown as { orders: { recipe: number; mode: unknown }[] }).orders).some((o) => o.recipe >= 0 && types.byIndex(o.recipe)?.id === recipeId);
      if (!has) command({ type: 'AddWorkOrder', workshopId: at, order: { recipeId, mode: 'maintain', threshold, priority: 3 } });
    }
  };
  orders();
  const raid = (): void => {
    if (!world.readers.has('27')) return;
    const reader = world.readers.of<Record<string, (...a: unknown[]) => never>>('27') as unknown as {
      current(): unknown; choices(): { squads: { id: number; goes: number[] }[] }; seen(): { key: string; known: string; empty?: unknown; travel: number; kind: string }[]; check(o: unknown): { confirmations: { id: string }[]; refusals: { reason: string }[] };
    };
    if (reader.current() !== undefined) return;
    const squad = [...reader.choices().squads].sort((a, b) => b.goes.length - a.goes.length)[0];
    if (squad === undefined || squad.goes.length < 4) return;
    for (const place of reader.seen().filter((p) => p.known !== 'rumoured' && p.empty === undefined && p.kind !== 'settlement').sort((a, b) => a.travel - b.travel)) {
      const order = { place: place.key, way: 'storm', squads: [squad.id], members: [], hands: [], beasts: [], first: [], turnBack: 'third', confirmed: [] as string[] };
      order.confirmed = reader.check(order).confirmations.map((c) => c.id);
      if (reader.check(order).refusals.length === 0 && command({ type: 'SendSortie', ...order })) return;
    }
  };
  const dwarves = (): number => entities.with(C.Labors).filter((id) => entities.get(id, C.Creature)?.faction === 'fortress').length;
  const start = dwarves();
  const t0 = Date.now();
  let died = '';
  for (let k = 0; k < DAYS * TICKS_PER_DAY && dwarves() > 0; k += 1) {
    try { game.step(); } catch (e) { died = String((e as Error).stack).slice(0, 600); break; }
    for (const act of todo.splice(0)) act();
    if (SHOT > 0 && k >= SHOT * TICKS_PER_DAY) {
      mkdirSync(OUT, { recursive: true });
      writeFileSync(`${OUT}/${hall}-shot.deepholm`, await saveGame(game, { kind: 'manual', ui: jsonSection('ui', toSaved(ui, screen.log.lines)) }));
      break;
    }
    if (k % 100 !== 0) continue;
    const { alert } = world.fortress;
    if (parties.size > 0 && shutSince < 0 && alert === 'calm') { shutSince = k; for (const squadId of entities.with(C.Squad)) command({ type: 'SetSquadMode', squadId, mode: 'active' }); command({ type: 'SetAlert', level: 'hearth' }); }
    if (shutSince >= 0 && alert !== 'calm' && (parties.size === 0 || k - shutSince > ALERT_DAYS * TICKS_PER_DAY)) { command({ type: 'SetAlert', level: 'calm' }); if (parties.size === 0) shutSince = -1; }
    if (parties.size === 0) shutSince = -1;
    if (RAIDS.includes(hall) && k % (RAID_EVERY * TICKS_PER_DAY) === 0) raid();
  }
  for (const [line, { row }] of known) if (row !== undefined && lineText(line, strings) !== row.text) row.last = lineText(line, strings);
  mkdirSync(OUT, { recursive: true });
  const head = { hall, from, to: world.calendar.tick, start, end: dwarves(), said, died, ms: Date.now() - t0 };
  writeFileSync(`${OUT}/${hall}.jsonl`, `${[head, ...rows].map((r) => JSON.stringify(r)).join('\n')}\n`);
  return head;
}

describe.skipIf(HALLS.length === 0)('how the log reads', () => {
  it.each(HALLS)('%s', async (hall) => {
    const head = await play(hall);
    console.log(`[log] ${JSON.stringify(head)}`);
    expect(head['died']).toBe('');
  });
});
