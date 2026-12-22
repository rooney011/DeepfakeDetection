// Service worker: lets the site open, and the photo check run, in airplane mode after one online visit
// (CLAUDE.md section 4, feature 1). web/src/lib/offline.ts registers it in production builds only, as
// /sw.js?v=<build>&files=<the pages and engine files to keep>. A new build gives a new address, so the browser
// installs this worker again: it fetches everything again and deletes the old copies.
//
// What it keeps, in the Cache API store "dfd-site-<build>":
// - The pages in `files`, fetched at install, and every /_next/static/ script, style and font they name. The
//   scripts they name in turn are fetched too, which brings in the photo worker's script before it is first used.
// - The engine files in `files` (photo model, onnxruntime-web, MediaPipe, .task files), fetched one at a time after
//   install, because they come to about 75 MB.
// - Any other same-origin GET answered with 200 as the site fetches it.
//
// What it never touches: /api/ (the model server: its checks need the network, and media must never be stored,
// CLAUDE.md rule 6), anything but GET, other sites, byte ranges, and Next.js's RSC requests (offline, Next.js then
// loads the whole page, which comes from here). It never stores media: photos are read inside the page and uploads
// are POSTs to /api/, so neither ever reaches the cache.
//
// Answers from the cache keep the headers they were fetched with, Cross-Origin-Opener-Policy and
// Cross-Origin-Embedder-Policy included, so the photo model still runs threaded offline (docs/ENGINE.md, "Headers").
//
// If `next dev` later runs on the same address, the first dev page it sees makes this worker remove itself and its
// copies (retire below), and lib/offline.ts does the same from the dev page.
"use strict";

const PREFIX = "dfd-site-";
const params = new URL(self.location.href).searchParams;
const VERSION = (params.get("v") || "0").replace(/[^0-9A-Za-z_-]/g, "").slice(0, 64) || "0";
const CACHE = PREFIX + VERSION;
/** How long a page or engine file may wait for the network before a kept copy is used instead. */
const NETWORK_WAIT_MS = 4000;
/** Upper bound on the /_next/static/ files fetched at install, in case a build names far more than expected. */
const MAX_STATIC_FILES = 600;
/** The same two headers next.config.ts sends, for the one answer made here (the offline page). */
const ISOLATION = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };

const isApi = (pathname) => pathname === "/api" || pathname.startsWith("/api/");
/** A path on this site, never the model server. */
const isKeepable = (path) => typeof path === "string" && path.startsWith("/") && !path.startsWith("//") && !isApi(path);
/** Pages have no file extension in their last part ("/m/file"); files do ("/engine-files/ort/x.wasm"). */
const isPagePath = (path) => !/\.[A-Za-z0-9]+$/.test(path.split("?")[0]);

/** The pages and engine files the site asked for, from this worker's own address. */
function listed() {
  try {
    const value = JSON.parse(params.get("files") || "[]");
    return Array.isArray(value) ? value.filter(isKeepable) : [];
  } catch {
    return [];
  }
}

/** A page is kept once, by its path: "/m/result?id=..." and "/m/result/" both use "/m/result". */
function pageKey(url) {
  const { pathname } = new URL(url, self.location.origin);
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}

/** Only a whole, same-origin answer is kept: never a part (206), an error or another site's answer. */
const keepable = (response) => Boolean(response) && response.status === 200 && response.type === "basic";

/** The same file as the kept copy, by its validators: no need to write 30 MB again. */
function unchanged(response, kept) {
  if (!kept) return false;
  const get = (r, name) => r.headers.get(name);
  if (!get(response, "etag") && !get(response, "last-modified")) return false;
  return ["etag", "last-modified", "content-length"].every((name) => get(response, name) === get(kept, name));
}

async function store(cache, key, response) {
  if (!keepable(response)) return;
  // A page answer that followed a redirect cannot be used for a navigation, so keep a plain copy with its headers.
  const plain = response.redirected
    ? new Response(await response.blob(), { status: 200, statusText: response.statusText, headers: response.headers })
    : response;
  await cache.put(key, plain);
}

// Files named in a page, a script or a style: scripts and styles, and fonts. Not static/media/*.wasm or *.mjs: the
// bundler copies onnxruntime-web's files there, but the photo worker loads them from the engine-files folder instead.
const STATIC_NAMES =
  /static\/(?:chunks|css)\/[A-Za-z0-9_\-.~%/]+?\.(?:js|css)(?![A-Za-z0-9_\-.~%/])|static\/media\/[A-Za-z0-9_\-.~%]+?\.(?:woff2?|ttf|otf)(?![A-Za-z0-9_\-.~%])/g;

function namedFiles(text) {
  const found = new Set();
  for (const match of text.matchAll(STATIC_NAMES)) found.add(`/_next/${match[0]}`);
  return found;
}

/**
 * Webpack names its lazily loaded scripts (the photo worker among them) with a small function in its runtime, not as
 * whole strings: "static/chunks/"+e+".<hash>.js", or with an id-to-hash table. Read those, so the scripts can be
 * fetched before they are first needed. If a later Next.js writes it differently, these scripts are simply kept the
 * first time the site uses them online.
 */
function chunkNamers(text) {
  const namers = [];
  let at = 0;
  while ((at = text.indexOf('"static/chunks/"+', at)) !== -1) {
    const end = text.indexOf('.js"', at);
    if (end === -1 || end - at > 20000) break;
    const part = text.slice(at, end);
    at = end;
    const single = /^"static\/chunks\/"\+[\w$]+\+"\.([0-9a-f]{6,})$/.exec(part);
    if (single) {
      namers.push({ hash: single[1] });
      continue;
    }
    const tables = [...part.matchAll(/\{([^{}]*)\}/g)].map((m) => {
      const table = new Map();
      for (const entry of m[1].matchAll(/"?([\w-]+)"?\s*:\s*"([\w.-]+)"/g)) table.set(entry[1], entry[2]);
      return table;
    });
    if (tables.length === 0) continue;
    const hashes = tables[tables.length - 1];
    const names = tables.length > 1 ? tables[0] : new Map();
    namers.push({ files: [...hashes].map(([id, hash]) => `/_next/static/chunks/${names.get(id) || id}.${hash}.js`) });
  }
  return namers;
}

/** Chunk ids a script asks webpack for: __webpack_require__.u(155) for a worker, .e(155) for an import(). */
function chunkIds(text) {
  const ids = new Set();
  for (const match of text.matchAll(/\.[ue]\((\d+)\)/g)) ids.add(match[1]);
  return ids;
}

/** Fetches every /_next/static/ file the given ones name, and the files those name, into the cache. */
async function keepStatics(cache, start) {
  const seen = new Set();
  const queue = [...start];
  const ids = new Set();
  const singles = new Set();
  while (queue.length > 0 && seen.size < MAX_STATIC_FILES) {
    const batch = queue.splice(0, 8).filter((path) => !seen.has(path));
    batch.forEach((path) => seen.add(path));
    await Promise.all(
      batch.map(async (path) => {
        try {
          let response = await cache.match(path, { ignoreVary: true });
          if (!response) {
            response = await fetch(path);
            if (!keepable(response)) return; // a guessed name that does not exist: nothing to keep
            await store(cache, path, response.clone());
          }
          if (!/\.(?:js|css)$/.test(path)) return;
          const text = await response.text();
          for (const name of namedFiles(text)) if (!seen.has(name)) queue.push(name);
          for (const id of chunkIds(text)) ids.add(id);
          for (const namer of chunkNamers(text)) {
            if (namer.hash) singles.add(namer.hash);
            else for (const name of namer.files) if (!seen.has(name)) queue.push(name);
          }
        } catch {
          // One missing file must not stop the rest; the site keeps it later if it ever uses it online.
        }
      }),
    );
    if (queue.length === 0) {
      for (const hash of singles) {
        for (const id of ids) {
          const name = `/_next/static/chunks/${id}.${hash}.js`;
          if (!seen.has(name)) queue.push(name);
        }
      }
    }
  }
}

/** At install: the pages, and the scripts, styles and fonts they use. A few MB. */
async function keepPages() {
  const cache = await caches.open(CACHE);
  const statics = new Set();
  await Promise.all(
    listed()
      .filter(isPagePath)
      .map(async (path) => {
        try {
          const response = await fetch(path, { cache: "no-cache" });
          if (!keepable(response)) return;
          for (const name of namedFiles(await response.clone().text())) statics.add(name);
          await store(cache, pageKey(path), response);
        } catch {
          // Not kept now; kept the next time it is opened online.
        }
      }),
  );
  await keepStatics(cache, statics);
}

/** At install: engine files an older version kept, so a new build never leaves the phone without them. */
async function carryOverFiles() {
  const cache = await caches.open(CACHE);
  const older = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE);
  for (const path of listed().filter((p) => !isPagePath(p))) {
    if (await cache.match(path, { ignoreVary: true })) continue;
    for (const name of older) {
      const kept = await (await caches.open(name)).match(path, { ignoreVary: true });
      if (kept) {
        await cache.put(path, kept);
        break;
      }
    }
  }
}

let fillingIn = null;
/** The engine files not kept yet, one at a time. Safe to call again: it carries on where it stopped. */
function keepFiles() {
  if (!fillingIn) {
    fillingIn = (async () => {
      const cache = await caches.open(CACHE);
      for (const path of listed().filter((p) => !isPagePath(p))) {
        if (await cache.match(path, { ignoreVary: true })) continue;
        try {
          await store(cache, path, await fetch(path, { cache: "no-cache" }));
        } catch {
          // Offline or missing: tried again on the next page load.
        }
      }
    })().finally(() => {
      fillingIn = null;
    });
  }
  return fillingIn;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all([keepPages(), carryOverFiles()])
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

// The page asks for the engine files once it is controlled (lib/offline.ts), so a phone has them after one visit.
self.addEventListener("message", (event) => {
  if (event.data === "dfd-keep-files") event.waitUntil(keepFiles());
});

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const OFFLINE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Offline</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;background:#000000;color:#f4f4f5;font:14px/1.45 system-ui,sans-serif"><p style="max-width:340px;text-align:center">This page is not on this phone yet. Open it once while online, and it will work offline after that.</p></body></html>`;

function offlinePage() {
  return new Response(OFFLINE_PAGE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", ...ISOLATION } });
}

/** A page from `next dev` (webpack, as `npm run dev` runs it): its runtime script is not named by hash, unlike a build's. */
const isDevPage = (html) => html.includes("/_next/static/chunks/webpack.js");

/**
 * `next dev` now runs on an address where a production build once installed this worker. Step aside, so code changes
 * show: without this, a dev server slower than NETWORK_WAIT_MS would keep getting the old build's pages.
 */
async function retire() {
  await self.registration.unregister();
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(PREFIX)).map((name) => caches.delete(name)));
}

/** Keeps a network answer, unless it is the same file as the kept copy. Steps aside for a `next dev` page. */
async function keepAnswer(cache, key, page, response, kept) {
  if (page && response.ok && isDevPage(await response.clone().text())) {
    await retire();
    return;
  }
  if (keepable(response) && !unchanged(response, kept)) await store(cache, key, response.clone());
}

/**
 * The browser cancels this worker's copy of a page request once the page has been answered from the cache, so a
 * slow page is fetched again on its own, to keep the copy fresh (or to notice `next dev`).
 */
async function refreshPage(cache, url, key, kept) {
  try {
    await keepAnswer(cache, key, true, await fetch(url, { cache: "no-cache", credentials: "same-origin" }), kept);
  } catch {
    // Still offline: the kept copy stays.
  }
}

/** Pages and engine files: the network first, so updates arrive; the kept copy when offline or too slow. */
async function networkFirst(event, key, page) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(key, { ignoreVary: true, ignoreSearch: page });
  let saving = Promise.resolve();
  const fromNetwork = fetch(event.request).then(async (response) => {
    if (page) {
      await keepAnswer(cache, key, true, response, kept);
      return response;
    }
    // An engine file: answer as soon as the headers are here and save the copy alongside, so a changed file (a
    // re-tuned model, 24 MB) reaches the page before the 4 s wait gives up and serves the old copy.
    if (keepable(response) && !unchanged(response, kept)) {
      saving = store(cache, key, response.clone()).catch(() => undefined);
    }
    return response;
  });
  event.waitUntil(fromNetwork.then(() => saving, () => undefined));
  if (!kept) return fromNetwork.catch(() => (page ? offlinePage() : Response.error()));
  let answered = false;
  const network = fromNetwork.then(
    (response) => {
      answered = true;
      return response.ok ? response : kept; // a server error while a copy exists: use the copy
    },
    () => {
      answered = true;
      return kept;
    },
  );
  const tooSlow = wait(NETWORK_WAIT_MS).then(() => {
    if (page && !answered) event.waitUntil(refreshPage(cache, event.request.url, key, kept));
    return kept;
  });
  return Promise.race([network, tooSlow]);
}

/** /_next/static/ files never change under the same name, so the kept copy is always right. */
async function cacheFirst(event) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(event.request, { ignoreVary: true });
  if (kept) return kept;
  const response = await fetch(event.request);
  if (keepable(response)) event.waitUntil(store(cache, event.request, response.clone()));
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || isApi(url.pathname)) return;
  if (request.headers.has("range")) return;
  if (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) return;
  if (request.mode === "navigate") {
    event.waitUntil(keepFiles().catch(() => undefined));
    event.respondWith(networkFirst(event, pageKey(url), true));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(event));
    return;
  }
  if (url.pathname.startsWith("/_next/")) return; // the dev server's own requests, images: leave them alone
  event.respondWith(networkFirst(event, url.pathname, false));
});
