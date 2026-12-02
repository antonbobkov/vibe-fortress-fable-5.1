/**
 * T-855: a trace of a job that T-176's invariants find blocked as unreachable for a day
 * (`job.unreachable-with-path`, `job.unreachable-anchor-beside`): its last events, its anchor and stand
 * tiles with the ground, buildings, zones and labels about them, and where its workers stand. Printed
 * once per job as `[stuck_job]`; it reads the game and changes nothing.
 */
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { JobsSystem } from '@systems/jobs';
import type { BuildingsReader } from '@systems/buildings';
import type { Finding } from '../scenarios/invariants';
import type { TestWorld } from '../scenarios/test-world';

const KEEP = 16;

export class StuckJobTrace {
  private readonly history = new Map<number, string[]>();
  private readonly done = new Set<number>();
  private readonly unsub: () => void;

  constructor(private readonly w: TestWorld, private readonly seed: string) {
    this.unsub = w.game.world.onEvents((events) => {
      for (const e of events) {
        if (!e.type.startsWith('Job')) continue;
        const r = e as unknown as Record<string, unknown>;
        const id = Number(r['jobId'] ?? 0);
        if (id === 0) continue;
        if (e.type === 'JobCompleted' || e.type === 'JobCancelled') { this.history.delete(id); continue; }
        const h = this.history.get(id) ?? [];
        const worker = Number(r['workerId'] ?? r['dwarfId'] ?? 0);
        h.push(`t${w.tick} ${e.type.slice(3)}${r['reason'] !== undefined ? `:${String(r['reason'])}` : ''}${worker !== 0 ? ` w${worker}@${this.at(worker)}` : ''}`);
        if (h.length > KEEP) h.shift();
        this.history.set(id, h);
      }
    });
  }

  stop(): void { this.unsub(); }

  private xyz(t: number): string {
    const m = this.w.map;
    return t >= 0 && m.validIndex(t) ? `${m.xOf(t)},${m.yOf(t)},${m.zOf(t)}` : String(t);
  }

  private at(id: number): string {
    const q = this.w.game.world.entities.get(id, C.Position);
    return q === undefined ? '-' : `${q.x},${q.y},${q.z}`;
  }

  /** The ground, building, zone, designation, fluid and labels of a tile. */
  private tile(t: number, board: JobsSystem['board']): string {
    const w = this.w, m = w.map;
    if (t < 0 || !m.validIndex(t)) return `${t}: off`;
    const b = w.readers.of<BuildingsReader>('14');
    const bid = b.at(t);
    const bv = bid !== 0 ? b.get(bid) : undefined;
    const zones = b.zonesAt(t).map((z) => b.zone(z)?.type ?? '?');
    const p = w.readers.pathing;
    const flags = [m.hasFlag(t, TileFlag.Constructed) ? 'C' : '', m.hasFlag(t, TileFlag.Outdoor) ? 'O' : ''].join('');
    const fluid = m.fluidLevelAt(t);
    return `${this.xyz(t)} ${TileKind[m.kindAt(t)]}${flags ? `/${flags}` : ''}${bv !== undefined ? ` b=${bv.typeId}#${bid}:${bv.state}${bv.mode ? `/${bv.mode}` : ''}` : ''}` +
      `${zones.length > 0 ? ` z=${zones.join('+')}` : ''}${m.designationAt(t) !== 0 ? ` d=${m.designationAt(t)}` : ''}${fluid > 0 ? ` fl=${fluid}` : ''}` +
      ` pass=${p.passable(t, 'walker') ? 1 : 0}${p.passable(t, 'walker', { faction: 'fortress' }) ? 1 : 0} L${p.labelOf(t, 'walker')}/k${board.pocketOf(t)}`;
  }

  /** Trace each stuck job of these findings that has not been traced yet. */
  findings(findings: readonly Finding[]): void {
    for (const f of findings) {
      if (!f.inv.startsWith('job.unreachable')) continue;
      for (const s of f.samples) {
        const id = Number(/job (\d+)/.exec(s)?.[1] ?? 0);
        if (id !== 0 && !this.done.has(id)) { this.done.add(id); this.trace(id, f.inv); }
      }
    }
  }

  private trace(jobId: number, inv: string): void {
    const w = this.w, m = w.map;
    const board = (w.game.world.scheduler.byId('11') as JobsSystem).board;
    const job = board.jobs.get(jobId);
    const out: string[] = [`${inv} job ${jobId} at t${w.tick}`];
    if (job === undefined) { out.push('gone'); console.log(`[stuck_job] ${this.seed} ${out.join(' | ')}`); return; }
    const anchor = board.anchorTile(job);
    const labor = board.jobLabor(job);
    const workers = board.workers().filter((d) => labor === 0 || board.laborEnabled(d, labor));
    out.push(`type ${board.typeId(job)} producer ${job.producer} state ${job.state}/${job.blockedReason} retry t${job.retryTick} failedWalk ${job.failedWalk === true}` +
      ` workTile ${typeof job.workTile === 'number' ? this.xyz(job.workTile) : job.workTile} target ${job.target.kind}:${job.target.kind === 'tile' ? this.xyz(job.target.ref) : job.target.ref}` +
      ` created t${job.createdTick} data ${JSON.stringify(job.data).slice(0, 300)}`);
    if (job.target.kind === 'building') {
      const bv = w.readers.of<BuildingsReader>('14').get(job.target.ref);
      out.push(`building ${bv?.typeId ?? 'gone'} ${bv?.state ?? ''} origin ${bv !== undefined ? this.xyz(bv.origin) : '-'} footprint ${(bv?.footprint ?? []).map((t) => this.xyz(t)).join(' ')}`);
    }
    out.push(`anchor ${this.tile(anchor, board)}`);
    if (m.validIndex(anchor)) {
      for (const n of [...m.neighbors8(anchor), m.above(anchor), m.below(anchor)]) if (n >= 0) out.push(`  near ${this.tile(n, board)}`);
    }
    out.push(`stands ${board.standTiles(job).map((t) => this.xyz(t)).join(' ') || 'none'}`);
    const byLabel = new Map<string, number>();
    let reach = 0;
    for (const d of workers) {
      const t = board.workerTile(d);
      const key = t >= 0 ? `L${w.readers.pathing.labelOf(t, 'walker')}/k${board.pocketOf(t)}` : 'off';
      byLabel.set(key, (byLabel.get(key) ?? 0) + 1);
      if (board.hasReachableStand(job, d)) reach += 1;
    }
    out.push(`workers ${workers.length} (${[...byLabel].map(([k, n]) => `${k}x${n}`).join(' ')}), with a reachable stand ${reach}`);
    const first = workers.find((d) => board.hasReachableStand(job, d));
    if (first !== undefined) {
      const from = board.workerTile(first);
      out.push(`e.g. worker ${first} at ${this.xyz(from)}: reachable(stand) ${board.reachableStands(job, first).map((t) => `${this.xyz(t)}=${w.readers.pathing.reachable(from, t, 'walker') ? 1 : 0}`).join(' ')}`);
    }
    out.push(`history ${(this.history.get(jobId) ?? []).join('; ')}`);
    console.log(`[stuck_job] ${this.seed} ${out.join(' | ')}`);
  }
}
