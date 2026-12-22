// Gets the photo model file and keeps a copy in the browser's cache (Cache API), so a photo check works offline.
// Online, a small HEAD request asks the server whether the file changed since the copy was saved. A re-tuned
// model at the same address then replaces the old copy (CLAUDE.md section 11: tuning overwrites models/).
// When the network fails, or the server gives something that is not the model, the saved copy is used.

/** The Cache API store the model is kept in. */
export const MODEL_CACHE = "dfd-models";
/** An answer smaller than this is never the model (the photo model is about 24 MB). */
export const MIN_MODEL_BYTES = 1_000_000;
/** How long to wait for the HEAD answer before using the saved copy. */
const CHECK_TIMEOUT_MS = 5_000;

export interface FetchModelOptions {
  /** Only tests replace these. */
  fetch?: typeof fetch;
  /** null means no Cache API, as on a page that is not https. */
  caches?: CacheStorage | null;
  checkTimeoutMs?: number;
}

/** The model file's bytes: the saved copy when it is still current or the network fails, else a fresh download. */
export async function fetchModel(url: string, options: FetchModelOptions = {}): Promise<Uint8Array<ArrayBuffer>> {
  const send = options.fetch ?? ((input, init) => fetch(input, init));
  const storage = options.caches !== undefined ? options.caches : typeof caches !== "undefined" ? caches : null;
  const cache = storage ? await storage.open(MODEL_CACHE).catch(() => null) : null;
  const saved = (await cache?.match(url).catch(() => undefined)) ?? null;

  // The saved copy is read at most once, and only when it is needed.
  let savedBytes: Promise<Uint8Array<ArrayBuffer> | null> | undefined;
  const fromCache = () =>
    (savedBytes ??= saved ? modelBody(saved).then((b) => (typeof b === "string" ? null : b), () => null) : Promise.resolve(null));

  if (saved) {
    const state = await serverState(url, saved, send, options.checkTimeoutMs ?? CHECK_TIMEOUT_MS);
    if (state === "same" || state === "offline") {
      const bytes = await fromCache();
      if (bytes) return bytes;
      await cache?.delete(url).catch(() => undefined); // not a model, for example a page saved by an old version
    }
  }

  let failure: unknown;
  try {
    const response = await send(url, { cache: "no-cache" }).catch((error: unknown) => {
      const why = error instanceof Error ? error.message : String(error);
      throw new Error(`Could not load the photo model (${why}).`);
    });
    if (!response.ok) throw new Error(`Could not load the photo model (${response.status}).`);
    const bytes = await modelBody(response);
    if (typeof bytes === "string") throw new Error(`Could not load the photo model (${bytes}).`);
    await cache?.put(url, new Response(bytes, { status: 200, headers: savedHeaders(response.headers) })).catch(() => undefined);
    return bytes;
  } catch (error) {
    failure = error;
  }
  const bytes = await fromCache();
  if (bytes) return bytes; // offline, or the server sent something else: the saved copy still works
  throw failure;
}

/**
 * Does the server still have the file we saved? "offline" when the HEAD request fails or is too slow.
 * Only ETag and Last-Modified can tell two tunings apart: a re-tuned model has the same size in bytes.
 * When the server sends neither, the answer is "changed", so the file is downloaded again.
 */
async function serverState(
  url: string,
  saved: Response,
  send: typeof fetch,
  timeoutMs: number,
): Promise<"same" | "changed" | "offline"> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooSlow = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("too slow"));
      controller.abort();
    }, timeoutMs);
  });
  let head: Response;
  try {
    // Raced with the timer as well, so a request that ignores the abort cannot hold up the photo check.
    head = await Promise.race([send(url, { method: "HEAD", cache: "no-store", signal: controller.signal }), tooSlow]);
  } catch {
    return "offline";
  } finally {
    clearTimeout(timer);
  }
  if (!head.ok) return "changed";
  return sameFile(saved.headers, head.headers) ? "same" : "changed";
}

function sameFile(a: Headers, b: Headers): boolean {
  const pair = (name: string) => [tag(a.get(name)), tag(b.get(name))] as const;
  const validators = [pair("etag"), pair("last-modified")].filter(([x, y]) => x !== null || y !== null);
  if (validators.length === 0) return false;
  return [...validators, pair("content-length")].every(([x, y]) => x === y);
}

/** The headers kept with the saved copy: what serverState compares, and the type. */
function savedHeaders(from: Headers): Headers {
  const kept = new Headers();
  for (const name of ["content-type", "etag", "last-modified", "content-length"]) {
    const value = from.get(name);
    if (value !== null) kept.set(name, value);
  }
  return kept;
}

/** A header value to compare. A CDN may mark an ETag weak (W/) on one answer and not on another. */
const tag = (value: string | null): string | null => (value === null ? null : value.replace(/^W\//, "").trim());

/**
 * The body, or a short code when it cannot be the model: "text/html" for a web page (a wrong address can answer
 * 200 with the site's page), or its size such as "512 B" when it is too small. Codes, not words, so the
 * sentence they go into still translates.
 */
async function modelBody(response: Response): Promise<Uint8Array<ArrayBuffer> | string> {
  if (/^\s*text\/html/i.test(response.headers.get("content-type") ?? "")) return "text/html";
  const bytes = new Uint8Array(await response.arrayBuffer());
  return bytes.byteLength >= MIN_MODEL_BYTES ? bytes : `${bytes.byteLength} B`;
}
