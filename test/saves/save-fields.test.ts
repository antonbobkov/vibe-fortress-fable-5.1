/**
 * Every field a system writes into a save comes back from it (`process/testing-strategy.md` § Old saves). The old saves
 * show it for what one of them holds. The rest, which a hall has for a moment or seldom, is in
 * `test/fixtures/save-fields.json`, each with a value: TILE, DWARF, ANIMAL, ITEM and BUILDING stand for one of the save
 * it is put into.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';
import { loadGame, saveGame } from '@app/game-save';
import { readJsonSection, readSave } from '@app/save-manager';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import type { EntityId } from '@core/types';

const ROOT = resolve(import.meta.dirname, '../..');
const OLD = `${ROOT}/test/fixtures/old-saves/`;
type State = Record<string, unknown>;
const FIELDS = JSON.parse(readFileSync(`${ROOT}/test/fixtures/save-fields.json`, 'utf8')) as Record<string, State>;

/** Fields an earlier build may have used: always written empty and never read. */
const UNUSED = ['17.patientJobs', '18.namedCaptains'];

const empty = (v: unknown): boolean => v === null || v === undefined || v === false || v === 0 || v === '' || v === -1 || (typeof v === 'object' && Object.values(v).every(empty));

/** The fields of each system's `serialize()`, by its id, as the types say them. */
function declared(): Map<string, string[]> {
  const config = ts.parseJsonConfigFileContent(ts.readConfigFile(`${ROOT}/tsconfig.json`, (f) => ts.sys.readFile(f)).config, ts.sys, ROOT);
  const dirs = readdirSync(`${ROOT}/src/systems`, { withFileTypes: true }).filter((d) => d.isDirectory());
  const program = ts.createProgram(dirs.map((d) => `${ROOT}/src/systems/${d.name}/index.ts`).filter((f) => ts.sys.fileExists(f)), { ...config.options, noEmit: true });
  const checker = program.getTypeChecker();
  const out = new Map<string, string[]>();
  for (const file of program.getSourceFiles()) {
    if (!file.fileName.includes('/src/systems/')) continue;
    for (const c of file.statements.filter(ts.isClassDeclaration)) {
      const id = c.members.find((m): m is ts.PropertyDeclaration => ts.isPropertyDeclaration(m) && m.name.getText() === 'id');
      const save = c.members.find((m): m is ts.MethodDeclaration => ts.isMethodDeclaration(m) && m.name.getText() === 'serialize');
      if (id?.initializer === undefined || save === undefined) continue;
      const type = checker.getTypeAtLocation(id.initializer);
      const signature = checker.getSignatureFromDeclaration(save);
      if (type.isStringLiteral() && signature !== undefined) out.set(type.value, checker.getPropertiesOfType(signature.getReturnType()).map((p) => p.name));
    }
  }
  return out;
}

it('every field of a system\'s save is in an old save or in save-fields.json', async () => {
  const held = new Set<string>();
  for (const name of readdirSync(OLD)) {
    const section = (await readSave(new Uint8Array(readFileSync(OLD + name)))).sections.find((s) => s.name === 'systems');
    if (section === undefined) throw new Error(`${name} has no systems`);
    for (const [id, { state }] of Object.entries(readJsonSection(section) as Record<string, { state: State }>)) for (const [k, v] of Object.entries(state)) if (!empty(v)) held.add(`${id}.${k}`);
  }
  const fields = declared();
  expect(fields.size).toBe(22);
  const all = Array.from(fields, ([id, names]) => names.map((k) => `${id}.${k}`)).flat();
  expect(all.filter((k) => !held.has(k) && !UNUSED.includes(k) && FIELDS[k.slice(0, 2)]?.[k.slice(3)] === undefined), 'in neither: give each a value in test/fixtures/save-fields.json').toEqual([]);
  expect(Object.entries(FIELDS).flatMap(([id, f]) => Object.keys(f).map((k) => `${id}.${k}`)).filter((k) => !all.includes(k)), 'no longer a field of a save').toEqual([]);
});

it('each field of save-fields.json comes back from a save as it went in', async () => {
  const registry = loadContent();
  const { game, worldMap } = await loadGame(new Uint8Array(readFileSync(`${OLD}2026-12-29-siege-and-caravan.deepholm`)), { registry });
  const entities = game.world.entities;
  const first = (is: (id: EntityId) => boolean): EntityId => entities.allIds().find(is) as EntityId;
  const stands: Record<string, number> = {
    TILE: 264204,
    DWARF: first((id) => entities.get(id, C.Needs) !== undefined),
    ANIMAL: first((id) => entities.get(id, C.Tame) !== undefined),
    ITEM: first((id) => entities.kind(id) === 'item'),
    BUILDING: first((id) => entities.kind(id) === 'building'),
  };
  expect(Object.entries(stands).filter(([, id]) => id === undefined)).toEqual([]);
  const real = JSON.parse(JSON.stringify(FIELDS), (_, v: unknown) => (typeof v === 'string' ? stands[v] ?? v : v)) as Record<string, State>;
  for (const system of game.world.scheduler.inOrder()) {
    const save = system.serialize.bind(system);
    system.serialize = () => ({ ...(save() as State), ...real[system.id] });
  }
  const again = (await loadGame(await saveGame(game, { kind: 'manual', worldMap }), { registry })).game;
  const lost: string[] = [];
  for (const [id, fields] of Object.entries(real)) {
    const now = again.world.scheduler.byId(id)?.serialize() as State;
    for (const [k, v] of Object.entries(fields)) if (!sameJson(v, now[k])) lost.push(`${id}.${k}: ${JSON.stringify(v).slice(0, 90)} -> ${(JSON.stringify(now[k]) ?? 'gone').slice(0, 90)}`);
  }
  expect(lost, 'what the save held and the loaded game does not').toEqual([]);
});

/** The same as JSON, the order of an object's keys aside. */
function sameJson(a: unknown, b: unknown): boolean {
  const sorted = (v: unknown): string | undefined => JSON.stringify(v, (_, x: unknown) => (x !== null && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => (p < q ? -1 : 1))) : x));
  return sorted(a) === sorted(b);
}
