// Errors whose message is a plain sentence a person may read. The agent keeps such a message as the finding
// of a failed step; any other error becomes the fixed "This test could not finish." sentence (words.ts).
// Only throw a PlainError with a sentence that has Telugu and Hindi entries in engine/src/i18n.

export class PlainError extends Error {
  override name = "PlainError";
}

export function isPlainError(error: unknown): error is PlainError {
  return error instanceof PlainError;
}
