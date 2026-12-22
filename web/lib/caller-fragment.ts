/**
 * Reads `#n=<number>` from window.location.hash so the caller number from
 * Android Lane C stays strictly on the phone and is never sent to the server.
 */
export function parseCallerNumberFromHash(hash: string): string {
  const clean = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!clean) return "";
  const params = new URLSearchParams(clean);
  return params.get("n")?.trim() ?? "";
}
