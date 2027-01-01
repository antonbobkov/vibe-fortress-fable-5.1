/**
 * The number of the release that the site publishes from this checkout (`04-implementation/save-format.md` § Releases):
 * the unix seconds of the last commit on the first-parent line that changes `src/`. It is the same for every build of
 * the same source, and goes up with every release.
 *
 *   node scripts/release-number.mjs [--after <address of the site>]
 *
 * With `--after` it fails where the site has a release of a higher number: every save made there since would be refused.
 */
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The number of the checkout in `directory`; it throws where git cannot give the right one. */
export function releaseNumber(directory = '.') {
  const git = (...args) => execFileSync('git', args, { cwd: directory, encoding: 'utf8' }).trim();
  // A shallow checkout's oldest commit seems to change every file.
  if (git('rev-parse', '--is-shallow-repository') !== 'false') throw new Error('this checkout has no history (fetch-depth: 0)');
  if (git('status', '--porcelain', '--', 'src') !== '') throw new Error('src/ has changes that are not committed');
  const number = git('log', '-1', '--first-parent', '--format=%ct', 'HEAD', '--', 'src');
  if (!/^\d+$/.test(number)) throw new Error('no commit changes src/');
  return Number(number);
}

/** Throws where the page of the site, `html`, is of a later release than `number`. */
export function checkAfter(number, html) {
  const there = /<meta name="release" content="(\d+)"/.exec(html);
  if (there !== null && Number(there[1]) > number) {
    throw new Error(`the site has release ${there[1]}, later than this one, ${number}: it would refuse the saves made since. See docs/process/agent-workflow.md § Setting the site back`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const number = releaseNumber();
  const at = process.argv.indexOf('--after');
  if (at >= 0) {
    const answer = await globalThis.fetch(process.argv[at + 1], { cache: 'no-store' }).catch((error) => error);
    if (answer.ok === true) checkAfter(number, await answer.text());
    else console.error(`release-number: the site does not answer (${answer.status ?? answer.message}); its release is not compared`);
  }
  console.log(number);
}
