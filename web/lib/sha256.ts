/**
 * Computes the lowercase hex SHA-256 hash of a Blob or Uint8Array using Web Crypto.
 */
export async function computeSha256(input: Blob | Uint8Array): Promise<string> {
  const buffer =
    input instanceof Uint8Array
      ? input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength)
      : await input.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer as ArrayBuffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
