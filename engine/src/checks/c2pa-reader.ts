// The real label reader for the origin test (checks/origin.ts): the Content Authenticity Initiative's own C2PA
// library, @contentauth/c2pa-web (MIT), which runs c2pa-rs as WASM in a web worker. Browser only.
//
// Offline and private by design: the WASM and the trust list come from the site's own engine-files folder (assets.ts),
// which the service worker keeps, and the settings below turn off every network call the library could make
// (no OCSP, no remote manifest). The file never leaves the phone. The library is loaded only for a file whose bytes
// hold a C2PA manifest store (hasC2paStore), so the many files with no label cost one scan of their bytes.

import { Context, Reader, createC2pa, type C2pa, type Settings } from "@contentauth/c2pa-web";
import { type LabelReader, type OriginLabel, hasC2paStore, labelFromStore } from "./origin";

export interface C2paReaderOptions {
  /** The library's WASM as the site serves it (EngineFileBase.c2paWasmUrl). */
  wasmUrl: string;
  /** The trust list snapshot as the site serves it (EngineFileBase.c2paTrustUrl), from checks/c2pa-trust-list.pem. */
  trustListUrl: string;
}

/**
 * The library's settings: trust checking on, with our trust list as the only anchors, and no network.
 * c2pa-rs ships no anchors of its own, so a signer not on our list is reported "untrusted".
 */
export function c2paSettings(trustAnchorsPem: string): Settings {
  return {
    verify: {
      verifyTrust: true,
      verifyAfterReading: true,
      ocspFetch: false,
      remoteManifestFetch: false,
    },
    trust: { trustAnchors: trustAnchorsPem },
  };
}

async function fetchTrustList(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load the trust list (${response.status}).`);
  const text = await response.text();
  if (!text.includes("-----BEGIN CERTIFICATE-----")) throw new Error("The trust list has no certificates.");
  return text;
}

/**
 * A LabelReader backed by the C2PA library. Nothing loads until the first file that carries a label; after that the
 * worker is kept for the next check. If loading fails, the next labelled file tries again.
 */
export function c2paLabelReader(options: C2paReaderOptions): LabelReader {
  let ready: Promise<{ c2pa: C2pa; context: Context }> | null = null;
  let loaded = false;
  const load = () => {
    if (!ready) {
      ready = Promise.all([createC2pa({ wasmSrc: options.wasmUrl }), fetchTrustList(options.trustListUrl)]).then(
        ([c2pa, anchors]) => ({ c2pa, context: new Context(c2paSettings(anchors)) }),
      );
      ready.then(() => (loaded = true), () => (ready = null));
    }
    return ready;
  };

  const read: LabelReader = async (file, signal): Promise<OriginLabel> => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!hasC2paStore(bytes)) return { status: "none" };
    signal?.throwIfAborted();
    const { c2pa, context } = await load();
    signal?.throwIfAborted();
    const reader = await Reader.fromBlob(c2pa, file.type || undefined, file, context);
    if (!reader) return { status: "none" };
    try {
      return labelFromStore(await reader.manifestStore());
    } finally {
      await reader.free().catch(() => undefined);
    }
  };
  // Loads the library ahead of the timed test, only for a file that carries a label (LabelReader.prepare).
  read.prepare = async (file, onLoading) => {
    try {
      if (loaded || !hasC2paStore(new Uint8Array(await file.arrayBuffer()))) return;
      onLoading?.();
      await load();
    } catch {
      // The test itself reports a label that could not be read.
    }
  };
  return read;
}
