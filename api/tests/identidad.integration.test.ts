import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import type { IdentityProvider, LookupResult } from "../src/identity";

/**
 * GET /api/identidad/:identificacion con la app real y un proveedor FALSO
 * inyectado: nunca sale a internet ni depende de que GoMeta esté arriba.
 */

const RESPUESTAS: Record<string, LookupResult> = {
  "999999991": {
    status: "found",
    person: { fullName: "Ana Maria Solano", firstNames: "Ana Maria", lastNames: "Solano" },
  },
  "999999992": { status: "not_found" },
  "999999993": { status: "unavailable" },
};

const proveedorFalso: IdentityProvider = {
  async lookup(id) {
    return RESPUESTAS[id] ?? { status: "not_found" };
  },
};

describe("GET /api/identidad/:identificacion", () => {
  const app = createApp({ identityProvider: proveedorFalso });

  it("devuelve solo el nombre, normalizando la identificación", async () => {
    const res = await request(app).get("/api/identidad/9-9999-9991");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      encontrado: true,
      identificacion: "999999991",
      tipo: "cedula",
      nombre: "Ana Maria Solano",
      nombres: "Ana Maria",
      apellidos: "Solano",
    });
    // Dato personal: no debe quedar en cachés intermedias.
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("200 con encontrado:false si la identificación no existe (no es un error)", async () => {
    const res = await request(app).get("/api/identidad/999999992");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ encontrado: false, identificacion: "999999992", tipo: "cedula" });
  });

  it("503 si el servicio externo no respondió", async () => {
    expect((await request(app).get("/api/identidad/999999993")).status).toBe(503);
  });

  it("400 si no es cédula ni DIMEX (no se consulta afuera)", async () => {
    expect((await request(app).get("/api/identidad/12345")).status).toBe(400);
  });

  it("429 al pasar el límite de 20 consultas", async () => {
    // App propia: el límite es por instancia y no debe chocar con las otras pruebas.
    const appLimitada = createApp({ identityProvider: proveedorFalso });
    for (let i = 0; i < 20; i++) await request(appLimitada).get("/api/identidad/999999991");
    expect((await request(appLimitada).get("/api/identidad/999999991")).status).toBe(429);
  });
});
