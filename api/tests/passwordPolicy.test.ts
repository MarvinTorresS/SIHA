import { describe, it, expect } from "vitest";
import { validatePassword } from "../src/services/passwordPolicy";
import { hashPassword, verifyPassword } from "../src/services/passwordHashing";

describe("validatePassword", () => {
  it("acepta 8 caracteres ASCII", () => {
    expect(validatePassword("abcdefgh")).toBeNull();
  });

  it("rechaza lo que no es string", () => {
    for (const value of [undefined, null, 12345678, {}, ["abcdefgh"]]) {
      expect(validatePassword(value)).toMatch(/requerida/);
    }
  });

  it("rechaza menos de 8 caracteres", () => {
    expect(validatePassword("")).toMatch(/al menos 8/);
    expect(validatePassword("abcdefg")).toMatch(/al menos 8/);
  });

  it("cuenta caracteres, no unidades UTF-16: 7 emojis no alcanzan", () => {
    expect(validatePassword("😀".repeat(7))).toMatch(/al menos 8/);
    expect(validatePassword("😀".repeat(8))).toBeNull(); // 32 bytes
  });

  it("acepta exactamente 72 bytes ASCII y rechaza 73", () => {
    expect(validatePassword("a".repeat(72))).toBeNull();
    expect(validatePassword("a".repeat(73))).toMatch(/72 bytes/);
  });

  it("mide bytes con multibyte: 36 'ñ' = 72 bytes pasa, 37 = 74 no", () => {
    expect(validatePassword("ñ".repeat(36))).toBeNull();
    expect(validatePassword("ñ".repeat(37))).toMatch(/72 bytes/);
  });

  it("18 emojis = 72 bytes pasa; 19 = 76 no, aunque sean 19 caracteres", () => {
    expect(validatePassword("😀".repeat(18))).toBeNull();
    expect(validatePassword("😀".repeat(19))).toMatch(/72 bytes/);
  });
});

describe("passwordHashing", () => {
  it("hash verificable y distinto del texto plano", async () => {
    const hash = await hashPassword("una-clave-de-prueba");
    expect(hash).not.toContain("una-clave-de-prueba");
    expect(await verifyPassword("una-clave-de-prueba", hash)).toBe(true);
    expect(await verifyPassword("otra-clave", hash)).toBe(false);
  });
});
