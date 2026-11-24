import { describe, it, expect } from "vitest";
import { readPasswordResetConfig } from "../src/config/passwordResetConfig";

const ok = { APP_BASE_URL: "https://siha.example.com" };

describe("readPasswordResetConfig: APP_BASE_URL", () => {
  it("https válido, sin barra final", () => {
    expect(readPasswordResetConfig({ APP_BASE_URL: "https://siha.example.com/" })).toEqual({
      appBaseUrl: "https://siha.example.com",
      trustProxyHops: undefined,
      problems: [],
    });
  });

  it("conserva el puerto y acepta http solo en localhost", () => {
    expect(readPasswordResetConfig({ APP_BASE_URL: "http://localhost:5173" }).appBaseUrl).toBe(
      "http://localhost:5173"
    );
  });

  const invalid: Array<[string, string | undefined, RegExp]> = [
    ["ausente", undefined, /no está definida/],
    ["vacía", "   ", /no está definida/],
    ["malformada", "no es url", /no es una URL válida/],
    ["http fuera de localhost", "http://siha.example.com", /https/],
    ["http en 127.0.0.1", "http://127.0.0.1:5173", /https/],
    ["otro esquema", "ftp://siha.example.com", /https/],
    ["con credenciales", "https://user:secreto@siha.example.com", /usuario ni contraseña/],
    ["con ruta", "https://siha.example.com/app", /solo el origen/],
    ["con query", "https://siha.example.com/?x=1", /solo el origen/],
    ["con fragmento", "https://siha.example.com/#x", /solo el origen/],
  ];
  for (const [name, value, expected] of invalid) {
    it(`rechaza: ${name}`, () => {
      const config = readPasswordResetConfig({ APP_BASE_URL: value });
      expect(config.appBaseUrl).toBeNull();
      expect(config.problems).toHaveLength(1);
      expect(config.problems[0]).toMatch(expected);
      expect(config.problems[0]).toContain("APP_BASE_URL");
    });
  }

  it("los problems no repiten el valor (ni credenciales)", () => {
    const { problems } = readPasswordResetConfig({ APP_BASE_URL: "https://user:secreto@siha.example.com" });
    expect(problems.join()).not.toContain("secreto");
    expect(problems.join()).not.toContain("siha.example.com");
  });
});

describe("readPasswordResetConfig: TRUST_PROXY", () => {
  it("ausente o vacía → no se activa, sin problems", () => {
    expect(readPasswordResetConfig(ok).trustProxyHops).toBeUndefined();
    expect(readPasswordResetConfig({ ...ok, TRUST_PROXY: "" })).toMatchObject({
      trustProxyHops: undefined,
      problems: [],
    });
  });

  it("entero ≥ 1 → cantidad de proxies", () => {
    expect(readPasswordResetConfig({ ...ok, TRUST_PROXY: "1" }).trustProxyHops).toBe(1);
    expect(readPasswordResetConfig({ ...ok, TRUST_PROXY: " 2 " }).trustProxyHops).toBe(2);
  });

  for (const value of ["true", "TRUE", "false", "0", "-1", "1.5", "loopback", "10.0.0.0/8", "1e2", "99999999999999999999"]) {
    it(`rechaza TRUST_PROXY=${value}`, () => {
      const config = readPasswordResetConfig({ ...ok, TRUST_PROXY: value });
      expect(config.trustProxyHops).toBeUndefined();
      expect(config.problems).toHaveLength(1);
      expect(config.problems[0]).toMatch(/TRUST_PROXY debe ser un entero/);
      // Un TRUST_PROXY inválido no deshabilita el restablecimiento.
      expect(config.appBaseUrl).toBe("https://siha.example.com");
    });
  }
});

describe("readPasswordResetConfig: nunca lanza", () => {
  it("con entradas raras", () => {
    const weird = [
      {},
      { APP_BASE_URL: 42 as unknown as string },
      { TRUST_PROXY: {} as unknown as string },
      { APP_BASE_URL: "https://[::1", TRUST_PROXY: "x" },
    ];
    for (const env of weird) {
      expect(() => readPasswordResetConfig(env)).not.toThrow();
    }
  });
});
