import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetContentRegistry } from '@content/loader';
import { World } from '@core/world';
import { ALONE, projectOf, testProjects } from '../projects';
import { leftChanged, sharedState } from '../shared-state';

describe('the processes test files share (docs/process/testing-strategy.md § Shared processes)', () => {
  it('each test file is in one project, and each named to run alone exists, with a reason', () => {
    const projects = testProjects();
    const all = [...projects.values()].flat();
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBeGreaterThan(1800);
    for (const [path, why] of Object.entries(ALONE)) {
      expect(existsSync(path), path).toBe(true);
      expect(why, path).not.toBe('');
    }
  });

  it('scenarios, property tests and files that replace a module run alone, the rest share', () => {
    expect(projectOf('test/scenarios/m8.test.ts', '')).toBe('node-alone');
    expect(projectOf('test/property/command-fuzz.test.ts', '')).toBe('node-alone');
    expect(projectOf('test/unit/a.test.ts', '')).toBe('node');
    expect(projectOf('test/unit/ui/a.test.ts', '')).toBe('jsdom');
    for (const call of ['mock', 'doMock', 'resetModules']) expect(projectOf('test/unit/render/a.test.ts', `vi.${call}('x')`)).toBe('jsdom-alone');
  });
});

describe('the guard on what a file leaves behind', () => {
  const step = Object.getOwnPropertyDescriptor(World.prototype, 'step') as PropertyDescriptor;
  afterEach(() => {
    Object.defineProperty(World.prototype, 'step', step);
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('finds nothing where nothing was changed', () => {
    expect(leftChanged(sharedState(), sharedState())).toEqual([]);
  });

  it('names a method replaced, a global, an environment variable and a registry loaded anew', () => {
    const before = sharedState();
    World.prototype.step = () => undefined as never;
    vi.stubGlobal('leftBehind', 1);
    vi.stubEnv('LEFT_BEHIND', '1');
    resetContentRegistry();
    expect(leftChanged(before, sharedState()).sort()).toEqual(['World.step', 'globalThis.leftBehind', 'process.env.LEFT_BEHIND', 'the content registry']);
  });
});

describe('the scripts of the three-year hall', () => {
  it('have the same priorities whichever of their modules is loaded first', async () => {
    for (const first of ['fortress', 'economy', 'mason', 'cistern']) {
      vi.resetModules();
      await import(`../scenarios/three_years_${first}.ts`);
      expect((await import('../scenarios/three_years_mason')).QUARRY_PRIORITY, first).toBe(4);
    }
  });
});
