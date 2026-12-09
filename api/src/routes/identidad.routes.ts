import { Router } from "express";
import type { Request, Response } from "express";
import type { IdentityProvider } from "../identity";
import { classifyIdentification, normalizeIdentification } from "../auth/identification";
import { createRateLimiter } from "../middleware/rateLimit";

/**
 * Fábrica del router: recibe el proveedor por parámetro (inyección de
 * dependencias). Producción le pasa GoMeta con caché; las pruebas, uno
 * falso que responde al instante y nunca sale a internet.
 */
export function createIdentidadRouter(provider: IdentityProvider): Router {
  const router = Router();

  // Público (se usa ANTES de tener cuenta), así que se limita: 20 cada
  // 5 minutos por IP, la misma cuota que GoMeta da por IP.
  const limiter = createRateLimiter({ windowMs: 5 * 60 * 1000, max: 20 });

  /**
   * GET /api/identidad/:identificacion
   *
   * Autocompleta el nombre en el registro. Responde SOLO el nombre (nunca
   * otros datos de la persona) y con no-store: es un dato personal que no
   * debe quedar en cachés intermedias.
   *
   * 200 { encontrado: true, nombre... } o { encontrado: false }
   * 400 formato inválido · 429 demasiadas consultas · 503 sin servicio externo
   *
   * "No existe la persona" NO es un 404 a propósito: la consulta funcionó y
   * su resultado es "no está". Un 404 queda reservado para "la ruta no
   * existe" (ej. un servidor con código viejo), y así el frontend nunca le
   * dice a alguien "tu cédula no existe" por un problema del servidor.
   */
  router.get("/identidad/:identificacion", limiter, async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");

    const identificacion = normalizeIdentification(String(req.params.identificacion));
    const tipo = classifyIdentification(identificacion);
    if (!tipo) {
      res.status(400).json({ error: "La identificación debe ser una cédula de 9 dígitos o un DIMEX de 11 o 12 dígitos" });
      return;
    }

    const result = await provider.lookup(identificacion);
    switch (result.status) {
      case "found":
        res.json({
          encontrado: true,
          identificacion,
          tipo,
          nombre: result.person.fullName,
          nombres: result.person.firstNames,
          apellidos: result.person.lastNames,
        });
        return;
      case "not_found":
        res.json({ encontrado: false, identificacion, tipo });
        return;
      case "unavailable":
        res.status(503).json({ error: "No pudimos consultar el registro en este momento" });
        return;
    }
  });

  return router;
}
