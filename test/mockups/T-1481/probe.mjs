import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
const server = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
const saves = await server.ssrLoadModule('/src/app/game-save.ts');
const { contentRegistry } = await server.ssrLoadModule('/src/content/loader.ts');
const reg = contentRegistry();
const game = (await saves.loadGame(new Uint8Array(readFileSync(process.argv[2])), { registry: reg })).game;
const map = game.map; const mt = reg.table('materials');
// surface heights
const [x0,y0,x1,y1] = process.argv[3].split(',').map(Number);
for (let y=y0;y<=y1;y++){ let s=String(y).padStart(3)+' '; for (let x=x0;x<=x1;x++){ let z=47; while(z>0 && map.kindAt(map.index(x,y,z))===0 && map.fluidLevelAt(map.index(x,y,z))===0) z--; const i=map.index(x,y,z); s+= (z%10)+(map.fluidLevelAt(i)>0?'w':'.#_/<>X+T s o'.split('')[map.kindAt(i)]??'?')+' ';} console.log(s);}
if (process.argv[4]) { const [x,y]=process.argv[4].split(',').map(Number); for (let z=24;z<31;z++){const i=map.index(x,y,z); console.log(z, map.kindAt(i), (map.materialAt(i)?mt.idOf(map.materialAt(i)):0), map.flagsAt(i).toString(2), map.fluidLevelAt(i));} }
await server.close();
