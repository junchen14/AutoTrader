import { describe, expect, it } from "vitest";
import { decryptString, encryptString, lastChars } from "./encryption";

describe("encryption", () => {
  it("round-trips a plaintext value", () => {
    const original = "PKxxxxxxxxxxxxx-secret-1234567890";
    const encrypted = encryptString(original);
    expect(encrypted).not.toBe(original);
    expect(encrypted.split(".")).toHaveLength(3);
    const decrypted = decryptString(encrypted);
    expect(decrypted).toBe(original);
  });

  it("produces a different ciphertext per encryption (random IV)", () => {
    const a = encryptString("hello");
    const b = encryptString("hello");
    expect(a).not.toBe(b);
    expect(decryptString(a)).toBe("hello");
    expect(decryptString(b)).toBe("hello");
  });

  it("rejects malformed payloads", () => {
    expect(() => decryptString("not-a-valid-payload")).toThrow();
  });

  it("lastChars returns last N characters or empty string", () => {
    expect(lastChars("ABCDEFGH", 4)).toBe("EFGH");
    expect(lastChars("AB", 4)).toBe("AB");
    expect(lastChars("")).toBe("");
  });
});
