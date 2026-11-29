// Sealed values the server hands out and later takes back: a user's Notion connection and the
// OAuth state. AES-256-GCM with a server-only key, so the phone holds a blob it can neither read
// nor change, and the server keeps no copy of anyone's token.

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const IV_BYTES = 12;
const TAG_BYTES = 16;

export type Sealer = {
  seal: (value: unknown) => string;
  /** The sealed value, or null for a blob that is malformed, altered or sealed with another key. */
  open: <T>(blob: string) => T | null;
};

/** `keyHex` is 32 random bytes as 64 hex characters. */
export function createSealer(keyHex: string): Sealer {
  const key = Buffer.from(keyHex, "hex");
  if (key.length !== 32) throw new Error("The seal key must be 32 bytes (64 hex characters).");
  return {
    seal(value) {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
    },
    open<T>(blob: string) {
      try {
        const raw = Buffer.from(blob, "base64url");
        if (raw.length <= IV_BYTES + TAG_BYTES) return null;
        const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, IV_BYTES));
        decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
        const text = Buffer.concat([decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]);
        return JSON.parse(text.toString("utf8")) as T;
      } catch {
        return null;
      }
    },
  };
}
