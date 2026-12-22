import { describe, expect, it, vi } from "vitest";
import { MIN_MODEL_BYTES, MODEL_CACHE, fetchModel } from "./fetch-model";

const URL_ = "/models/photo_model_int8.onnx";

/** A model-sized body whose first byte tells the copies apart. */
const model = (mark: number, size = MIN_MODEL_BYTES + 10) => {
  const bytes = new Uint8Array(size);
  bytes[0] = mark;
  return bytes;
};

const answer = (body: Uint8Array<ArrayBuffer> | string | null, headers: Record<string, string> = {}, status = 200) =>
  new Response(body, { status, headers: { "content-type": "application/octet-stream", ...headers } });

/** A Cache API store with one cache, as the browser has. */
function fakeCaches(saved?: Response) {
  const store = new Map<string, Response>();
  if (saved) store.set(URL_, saved);
  const cache = {
    match: vi.fn(async (url: string) => store.get(url)?.clone()),
    put: vi.fn(async (url: string, response: Response) => void store.set(url, response)),
    delete: vi.fn(async (url: string) => store.delete(url)),
  };
  const open = vi.fn(async (_name: string) => cache);
  return { caches: { open } as unknown as CacheStorage, store, cache, open };
}

/** A fake fetch: HEAD answers come from head, GET answers from get. Records every call. */
function fakeFetch(head: () => Promise<Response>, get: () => Promise<Response>) {
  const calls: { method: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (_input: RequestInfo | URL, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    calls.push({ method, init });
    return method === "HEAD" ? head() : get();
  });
  return { fetch: fn as unknown as typeof fetch, calls, methods: () => calls.map((c) => c.method) };
}

const offline = () => Promise.reject(new TypeError("Failed to fetch"));
const never = () => new Promise<Response>(() => undefined);

describe("fetchModel", () => {
  it("uses the saved copy without downloading when the server still has the same file", async () => {
    const c = fakeCaches(answer(model(1), { etag: '"v1"', "last-modified": "Mon, 21 Dec 2026 10:00:00 GMT" }));
    const f = fakeFetch(
      async () => answer(null, { etag: '"v1"', "last-modified": "Mon, 21 Dec 2026 10:00:00 GMT" }),
      async () => answer(model(2)),
    );
    const bytes = await fetchModel(URL_, { fetch: f.fetch, caches: c.caches });
    expect(bytes[0]).toBe(1);
    expect(f.methods()).toEqual(["HEAD"]);
    expect(f.calls[0]!.init.cache).toBe("no-store");
    expect(c.open).toHaveBeenCalledWith(MODEL_CACHE);
    expect(c.cache.put).not.toHaveBeenCalled();
  });

  it("downloads and replaces the saved copy when the server has a new file", async () => {
    const c = fakeCaches(answer(model(1), { etag: '"v1"' }));
    const f = fakeFetch(async () => answer(null, { etag: '"v2"' }), async () => answer(model(2), { etag: '"v2"' }));
    const bytes = await fetchModel(URL_, { fetch: f.fetch, caches: c.caches });
    expect(bytes[0]).toBe(2);
    expect(f.methods()).toEqual(["HEAD", "GET"]);
    expect(c.cache.put).toHaveBeenCalledTimes(1);
    const saved = c.store.get(URL_)!;
    expect(saved.headers.get("etag")).toBe('"v2"');
    expect(new Uint8Array(await saved.clone().arrayBuffer())[0]).toBe(2);

    // The next load finds the new copy current.
    const again = fakeFetch(async () => answer(null, { etag: '"v2"' }), async () => answer(model(3)));
    expect((await fetchModel(URL_, { fetch: again.fetch, caches: c.caches }))[0]).toBe(2);
    expect(again.methods()).toEqual(["HEAD"]);
  });

  it("downloads again when only Last-Modified changed", async () => {
    const c = fakeCaches(answer(model(1), { "last-modified": "Mon, 21 Dec 2026 10:00:00 GMT", "content-length": "1000010" }));
    const f = fakeFetch(
      async () => answer(null, { "last-modified": "Tue, 22 Dec 2026 10:00:00 GMT", "content-length": "1000010" }),
      async () => answer(model(2)),
    );
    expect((await fetchModel(URL_, { fetch: f.fetch, caches: c.caches }))[0]).toBe(2);
  });

  it("treats a weak and a strong ETag with the same value as the same file", async () => {
    const c = fakeCaches(answer(model(1), { etag: '"v1"' }));
    const f = fakeFetch(async () => answer(null, { etag: 'W/"v1"' }), async () => answer(model(2)));
    expect((await fetchModel(URL_, { fetch: f.fetch, caches: c.caches }))[0]).toBe(1);
    expect(f.methods()).toEqual(["HEAD"]);
  });

  it("downloads again when the server sends no ETag or Last-Modified, even with the same size", async () => {
    // A re-tuned model has exactly the same size, so Content-Length alone cannot say the file is the same.
    // The dev server sends no validators at all: a model replaced under models/ must still arrive.
    for (const headers of [{}, { "content-length": "1000010" }] as Record<string, string>[]) {
      const c = fakeCaches(answer(model(1), headers));
      const f = fakeFetch(async () => answer(null, headers), async () => answer(model(2), headers));
      expect((await fetchModel(URL_, { fetch: f.fetch, caches: c.caches }))[0]).toBe(2);
      expect(f.methods()).toEqual(["HEAD", "GET"]);
    }
  });

  it("uses the saved copy when the network fails (airplane mode)", async () => {
    const c = fakeCaches(answer(model(1), { etag: '"v1"' }));
    const f = fakeFetch(offline, offline);
    expect((await fetchModel(URL_, { fetch: f.fetch, caches: c.caches }))[0]).toBe(1);
    expect(f.methods()).toEqual(["HEAD"]);
  });

  it("uses the saved copy when the check is too slow", async () => {
    const c = fakeCaches(answer(model(1), { etag: '"v1"' }));
    let aborted = false;
    const slow = vi.fn(async (_input: RequestInfo | URL, init: RequestInit = {}) => {
      init.signal?.addEventListener("abort", () => (aborted = true));
      return never();
    });
    const bytes = await fetchModel(URL_, { fetch: slow as unknown as typeof fetch, caches: c.caches, checkTimeoutMs: 20 });
    expect(bytes[0]).toBe(1);
    expect(aborted).toBe(true);
    expect(slow).toHaveBeenCalledTimes(1);
  });

  it("uses the saved copy when the download fails after the server said the file changed", async () => {
    const c = fakeCaches(answer(model(1), { etag: '"v1"' }));
    for (const get of [offline, async () => answer("Not found", {}, 404), async () => answer("<html></html>", { "content-type": "text/html" })]) {
      const f = fakeFetch(async () => answer(null, { etag: '"v2"' }), get);
      expect((await fetchModel(URL_, { fetch: f.fetch, caches: c.caches }))[0]).toBe(1);
    }
    expect(c.cache.put).not.toHaveBeenCalled();
  });

  it("never saves a web page or a small file, and fails when there is no saved copy", async () => {
    const page = async () => answer("<!doctype html><html></html>", { "content-type": "text/html; charset=utf-8" });
    const c = fakeCaches();
    await expect(fetchModel(URL_, { fetch: fakeFetch(page, page).fetch, caches: c.caches })).rejects.toThrow(
      "Could not load the photo model (text/html).",
    );
    const small = async () => answer(new Uint8Array(512));
    await expect(fetchModel(URL_, { fetch: fakeFetch(small, small).fetch, caches: c.caches })).rejects.toThrow(
      "Could not load the photo model (512 B).",
    );
    expect(c.cache.put).not.toHaveBeenCalled();
    expect(c.store.size).toBe(0);
  });

  it("fails with a plain sentence when there is no saved copy and the download fails", async () => {
    const missing = async () => answer("Not found", {}, 404);
    await expect(fetchModel(URL_, { fetch: fakeFetch(missing, missing).fetch, caches: fakeCaches().caches })).rejects.toThrow(
      "Could not load the photo model (404).",
    );
    await expect(fetchModel(URL_, { fetch: fakeFetch(offline, offline).fetch, caches: fakeCaches().caches })).rejects.toThrow(
      "Could not load the photo model (Failed to fetch).",
    );
  });

  it("replaces a saved copy that is not a model, such as a page saved by an older version", async () => {
    const c = fakeCaches(answer("<html></html>", { "content-type": "text/html", etag: '"v1"' }));
    const f = fakeFetch(async () => answer(null, { etag: '"v1"' }), async () => answer(model(2), { etag: '"v1"' }));
    expect((await fetchModel(URL_, { fetch: f.fetch, caches: c.caches }))[0]).toBe(2);
    expect(f.methods()).toEqual(["HEAD", "GET"]);
    expect(c.store.get(URL_)?.headers.get("content-type")).toBe("application/octet-stream");
  });

  it("downloads each time when the browser has no Cache API", async () => {
    const f = fakeFetch(async () => answer(null), async () => answer(model(2)));
    expect((await fetchModel(URL_, { fetch: f.fetch, caches: null }))[0]).toBe(2);
    expect(f.methods()).toEqual(["GET"]);
    expect(f.calls[0]!.init.cache).toBe("no-cache");
  });

  it("keeps only the headers it compares with the saved copy", async () => {
    const c = fakeCaches();
    const f = fakeFetch(
      async () => answer(null),
      async () => answer(model(2), { etag: '"v2"', "set-cookie": "a=b", "content-encoding": "gzip", "x-other": "1" }),
    );
    await fetchModel(URL_, { fetch: f.fetch, caches: c.caches });
    const saved = c.store.get(URL_)!;
    expect(saved.headers.get("etag")).toBe('"v2"');
    expect(saved.headers.get("content-type")).toBe("application/octet-stream");
    expect(saved.headers.get("content-encoding")).toBeNull();
    expect(saved.headers.get("x-other")).toBeNull();
  });
});
