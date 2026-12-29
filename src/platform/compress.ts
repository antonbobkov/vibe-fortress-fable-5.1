/**
 * Deflate for the save container.
 *
 * `01-architecture/persistence.md` § Container format: "The body is compressed with
 * `CompressionStream('deflate-raw')` when available." When it is not, the body is written raw and
 * the header's `compressed` flag says so, which is the case `save-format.md` already allows.
 *
 * This is the only module that touches the compression globals; `core` never does.
 */

export interface Compressor {
  /** False when the platform has no `CompressionStream`; the body is then stored raw. */
  readonly available: boolean;
  deflateRaw(bytes: Uint8Array): Promise<Uint8Array>;
  inflateRaw(bytes: Uint8Array): Promise<Uint8Array>;
}

type StreamCtor = new (format: string) => { readable: unknown; writable: unknown };

function ctor(name: 'CompressionStream' | 'DecompressionStream'): StreamCtor | undefined {
  const holder = globalThis as unknown as Record<string, unknown>;
  const found = holder[name];
  return typeof found === 'function' ? (found as StreamCtor) : undefined;
}

/** A browser packs what it is given on the page's own thread, some 100 ms for an old hall: so many bytes at a time, with a rest between. */
const PACK_PIECE = 1 << 19;

/** Lets the page draw and answer; a hidden one draws nothing, and is woken but once a second. */
const rest = (): Promise<void> => (typeof document !== 'undefined' && document.hidden ? Promise.resolve() : new Promise((done) => { setTimeout(done, 0); }));

async function through(stream: { readable: unknown; writable: unknown }, bytes: Uint8Array, piece = Math.max(1, bytes.byteLength)): Promise<Uint8Array> {
  const writable = stream.writable as { getWriter(): { write(chunk: Uint8Array): Promise<void>; close(): Promise<void> } };
  const writer = writable.getWriter();
  const pump = (async (): Promise<void> => {
    for (let from = 0; from < bytes.byteLength; from += piece) {
      if (from > 0) await rest();
      await writer.write(bytes.subarray(from, from + piece));
    }
    await writer.close();
  })();
  // A corrupt body fails on both sides; the reading side's error is the one reported, and the
  // writing side's must not surface as an unhandled rejection (`persistence.md` § Failure handling).
  pump.catch(() => undefined);
  const body = await new Response(stream.readable as BodyInit).arrayBuffer();
  await pump;
  return new Uint8Array(body);
}

/** The platform compressor: real deflate when the browser or runtime offers it, else a pass-through. */
export const compressor: Compressor = {
  get available(): boolean {
    return ctor('CompressionStream') !== undefined && ctor('DecompressionStream') !== undefined;
  },
  async deflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
    const Ctor = ctor('CompressionStream');
    if (Ctor === undefined) return bytes;
    return through(new Ctor('deflate-raw'), bytes, PACK_PIECE);
  },
  async inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
    const Ctor = ctor('DecompressionStream');
    if (Ctor === undefined) return bytes;
    return through(new Ctor('deflate-raw'), bytes);
  },
};

/** A compressor that never compresses; used by tests and by the export path when asked for raw. */
export const noCompressor: Compressor = {
  available: false,
  deflateRaw: (bytes) => Promise.resolve(bytes),
  inflateRaw: (bytes) => Promise.resolve(bytes),
};
