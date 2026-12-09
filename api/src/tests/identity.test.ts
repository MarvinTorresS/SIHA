import { describe, it, expect } from "vitest";
import express from "express";
import request from "supertest";
import { parseGoMetaResponse, toNameCase } from "../identity/gometa.provider";
import { CachedIdentityProvider } from "../identity/cached.provider";
import type { IdentityProvider, LookupResult } from "../identity/identity-provider";
import { createRateLimiter } from "../middleware/rateLimit";

// Misma forma que una respuesta real de GoMeta, con datos ficticios.
const RESPUESTA_GOMETA = {
  query: "999999991",
  nombre: "ANA MARIA DE LA O SOLANO",
  cedula: "999999991",
  results: [
    {
      cedula: "999999991",
      firstname: "ANA MARIA",
      lastname: "DE LA O SOLANO",
      guess_type: "FISICA",
    },
  ],
  resultcount: 1,
  situacion: { moroso: "NO", omiso: "NO", estado: "No inscrito" },
};

describe("parseGoMetaResponse", () => {
  it("toma solo el nombre, normalizado, y descarta lo tributario", () => {
    const r = parseGoMetaResponse(RESPUESTA_GOMETA, "999999991");
    expect(r).toEqual({
      status: "found",
      person: {
        firstNames: "Ana Maria",
        lastNames: "De la O Solano",
        fullName: "Ana Maria De la O Solano",
      },
    });
  });

  it("no acepta una fila de OTRA identificación", () => {
    expect(parseGoMetaResponse(RESPUESTA_GOMETA, "888888881").status).toBe("not_found");
  });

  it("no acepta una cédula jurídica (empresa)", () => {
    const juridica = { results: [{ ...RESPUESTA_GOMETA.results[0], guess_type: "JURIDICA" }] };
    expect(parseGoMetaResponse(juridica, "999999991").status).toBe("not_found");
  });

  it("sin resultados o con basura, es not_found (nunca lanza)", () => {
    expect(parseGoMetaResponse({ resultcount: 0, results: [] }, "999999991").status).toBe("not_found");
    expect(parseGoMetaResponse(null, "999999991").status).toBe("not_found");
  });

  it("toNameCase deja las partículas en minúscula salvo al inicio", () => {
    expect(toNameCase("MARIA DE LOS ANGELES ROJAS")).toBe("Maria de los Angeles Rojas");
    expect(toNameCase("DE LA O")).toBe("De la O");
  });
});

/** Proveedor falso que cuenta cuántas veces lo consultan. */
function proveedorFalso(resultado: LookupResult) {
  const falso = { llamadas: 0, async lookup() { falso.llamadas++; return resultado; } };
  return falso satisfies IdentityProvider & { llamadas: number };
}

const ENCONTRADO: LookupResult = {
  status: "found",
  person: { fullName: "Ana Solano", firstNames: "Ana", lastNames: "Solano" },
};

describe("CachedIdentityProvider", () => {
  it("la segunda consulta de la misma identificación no sale al proveedor", async () => {
    const inner = proveedorFalso(ENCONTRADO);
    const cache = new CachedIdentityProvider(inner);
    await cache.lookup("999999991");
    await cache.lookup("999999991");
    expect(inner.llamadas).toBe(1);
  });

  it("al vencer el TTL vuelve a consultar", async () => {
    let t = 0;
    const inner = proveedorFalso(ENCONTRADO);
    const cache = new CachedIdentityProvider(inner, { foundTtlMs: 1000, now: () => t });
    await cache.lookup("999999991");
    t = 1001;
    await cache.lookup("999999991");
    expect(inner.llamadas).toBe(2);
  });

  it("nunca guarda 'unavailable': una caída no deja la cédula sin nombre", async () => {
    const inner = proveedorFalso({ status: "unavailable" });
    const cache = new CachedIdentityProvider(inner);
    await cache.lookup("999999991");
    await cache.lookup("999999991");
    expect(inner.llamadas).toBe(2);
  });

  it("respeta el tope de entradas descartando la más vieja", async () => {
    const inner = proveedorFalso(ENCONTRADO);
    const cache = new CachedIdentityProvider(inner, { maxEntries: 2 });
    await cache.lookup("111111111");
    await cache.lookup("222222222");
    await cache.lookup("333333333"); // expulsa a 111111111
    await cache.lookup("111111111"); // ya no está: vuelve a consultar
    expect(inner.llamadas).toBe(4);
  });
});

describe("createRateLimiter", () => {
  function appConLimite(max: number, now: () => number) {
    const app = express();
    app.get("/x", createRateLimiter({ windowMs: 1000, max, now }), (_req, res) => {
      res.json({ ok: true });
    });
    return app;
  }

  it("deja pasar hasta el máximo y luego responde 429 con Retry-After", async () => {
    const app = appConLimite(2, () => 0);
    expect((await request(app).get("/x")).status).toBe(200);
    expect((await request(app).get("/x")).status).toBe(200);
    const bloqueada = await request(app).get("/x");
    expect(bloqueada.status).toBe(429);
    expect(bloqueada.headers["retry-after"]).toBe("1");
  });

  it("al terminar la ventana el conteo vuelve a cero", async () => {
    let t = 0;
    const app = appConLimite(1, () => t);
    expect((await request(app).get("/x")).status).toBe(200);
    expect((await request(app).get("/x")).status).toBe(429);
    t = 1000;
    expect((await request(app).get("/x")).status).toBe(200);
  });
});
