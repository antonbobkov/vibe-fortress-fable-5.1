/** Branch t-dead-measure-sweeps-tr only, not for master: DEAD_OFF=A,B,M,E leaves parts of the unquiet dead out. */
const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
export const DEAD_OFF: ReadonlySet<string> = new Set((env['DEAD_OFF'] ?? '').split(','));
export const envNumber = (key: string, otherwise: number): number => (env[key] === undefined ? otherwise : Number(env[key]));
