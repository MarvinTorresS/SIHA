import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { generateResetToken, hashResetToken } from "../src/services/passwordResetToken";

describe("generateResetToken", () => {
  it("token base64url de 43 caracteres (32 bytes) sin relleno", () => {
    const { token } = generateResetToken();
    expect(token).toHaveLength(43);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
  });

  it("tokenHash es el SHA-256 en hex del token y no contiene el token", () => {
    const { token, tokenHash } = generateResetToken();
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenHash).toBe(createHash("sha256").update(token).digest("hex"));
    expect(tokenHash).not.toContain(token);
  });

  it("dos tokens seguidos son distintos", () => {
    const a = generateResetToken();
    const b = generateResetToken();
    expect(a.token).not.toBe(b.token);
    expect(a.tokenHash).not.toBe(b.tokenHash);
  });
});

describe("hashResetToken", () => {
  it("es determinístico", () => {
    expect(hashResetToken("abc")).toBe(hashResetToken("abc"));
    expect(hashResetToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("tokens distintos dan hashes distintos", () => {
    expect(hashResetToken("abc")).not.toBe(hashResetToken("abd"));
  });
});
