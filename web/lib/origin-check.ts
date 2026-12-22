import type { TestResult } from "@deepfake/contract";
import { ORIGIN_THRESHOLDS } from "@deepfake/engine";
import exifr from "exifr";

const AI_DIGITAL_SOURCE_PATTERNS = [
  /trainedAlgorithmicMedia/i,
  /compositeWithTrainedAlgorithmicMedia/i,
  /algorithmicMedia/i,
];

const AI_SOFTWARE_PATTERNS = [
  /midjourney/i,
  /dall-?e/i,
  /stable\s*diffusion/i,
  /comfyui/i,
  /automatic1111/i,
  /adobe\s*firefly/i,
  /imagen/i,
  /flux/i,
  /bing\s*image\s*creator/i,
];

function extractC2paAsciiHints(bytes: Uint8Array): {
  hasC2paBox: boolean;
  hasAiAssertion: boolean;
} {
  // Scan ASCII representation of header/metadata chunks (up to first 2 MB) for JUMBF C2PA markers.
  const limit = Math.min(bytes.length, 2 * 1024 * 1024);
  const text = new TextDecoder("latin1").decode(bytes.subarray(0, limit));

  const hasC2paBox = text.includes("c2pa") && (text.includes("jumb") || text.includes("c2ma"));
  const hasAiAssertion =
    AI_DIGITAL_SOURCE_PATTERNS.some((re) => re.test(text)) ||
    /c2pa\.actions/i.test(text) && /c2pa\.created/i.test(text) && /trainedAlgorithmicMedia/i.test(text);

  return { hasC2paBox, hasAiAssertion };
}

/**
 * Inspects C2PA and EXIF/XMP/IPTC metadata.
 * A valid AI-generated label is a strong fake sign; missing data means nothing
 * and never changes likelihood.
 */
export async function runOriginCheck(input: Blob | Uint8Array): Promise<TestResult> {
  const start = performance.now();
  const bytes =
    input instanceof Uint8Array ? input : new Uint8Array(await input.arrayBuffer());

  let metadata: Record<string, unknown> | undefined;
  try {
    metadata = (await exifr.parse(bytes, {
      exif: true,
      xmp: true,
      iptc: true,
      tiff: true,
    })) as Record<string, unknown> | undefined;
  } catch {
    metadata = undefined;
  }

  const c2pa = extractC2paAsciiHints(bytes);
  const serializedMeta = metadata ? JSON.stringify(metadata) : "";

  const metaHasAiSource = AI_DIGITAL_SOURCE_PATTERNS.some((re) => re.test(serializedMeta));
  const metaHasAiSoftware = AI_SOFTWARE_PATTERNS.some((re) => re.test(serializedMeta));
  const aiLabelFound = c2pa.hasAiAssertion || metaHasAiSource || metaHasAiSoftware;

  const ms = Math.round(performance.now() - start);

  if (aiLabelFound) {
    return {
      id: "origin",
      source: "real",
      status: "done",
      probability: ORIGIN_THRESHOLDS.aiGeneratedProbability,
      sign: "strong_fake",
      finding: "File origin metadata includes an AI-generated label.",
      ms,
    };
  }

  return {
    id: "origin",
    source: "real",
    status: "done",
    probability: null,
    sign: "none",
    finding: c2pa.hasC2paBox
      ? "File origin data was checked and showed no AI-generated label."
      : "No AI origin label was found in file details.",
    ms,
  };
}
