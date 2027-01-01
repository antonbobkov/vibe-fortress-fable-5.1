/** NOT FOR MASTER: the hash of a save played on with nothing watched. */
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
const g = (await loadGame(readFileSync(process.argv[2] as string))).game;
g.step(Number(process.argv[3])); console.log(g.hash());
