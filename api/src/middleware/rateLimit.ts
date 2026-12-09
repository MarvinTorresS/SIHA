import type { Request, Response, NextFunction } from "express";

interface RateLimitOptions {
  /** Largo de la ventana en milisegundos. */
  windowMs: number;
  /** Solicitudes permitidas por clave dentro de una ventana. */
  max: number;
  /** De quién es cada solicitud. Por defecto, la IP. */
  keyOf?: (req: Request) => string;
  /** Reloj inyectable para las pruebas. */
  now?: () => number;
}

/**
 * Limitador de ventana fija, en memoria, para rutas PÚBLICAS que se
 * pueden abusar (ej. la consulta de nombre por cédula: sin límite,
 * serviría para recorrer cédulas y además agotaría la cuota de GoMeta,
 * que es compartida por todos los usuarios).
 *
 * En memoria a propósito: SIHA corre en una sola instancia. Con varias
 * instancias, el conteo tendría que vivir en algo compartido (ej. Redis).
 *
 * Ojo con la IP detrás de un proxy: sin "trust proxy" configurado, req.ip
 * es la IP del proxy y el límite pasa a ser GLOBAL. Para esta ruta es
 * aceptable (protege la cuota de GoMeta, que también es global), pero
 * conviene confirmarlo con quien administra el servidor.
 */
export function createRateLimiter(options: RateLimitOptions) {
  const keyOf = options.keyOf ?? ((req: Request) => req.ip ?? "desconocida");
  const now = options.now ?? Date.now;
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = keyOf(req);
    const t = now();
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= t) {
      entry = { count: 0, resetAt: t + options.windowMs };
      hits.set(key, entry);
    }

    entry.count++;
    if (entry.count > options.max) {
      res.setHeader("Retry-After", Math.ceil((entry.resetAt - t) / 1000).toString());
      res.status(429).json({ error: "Demasiadas consultas. Intentá de nuevo en unos minutos." });
      return;
    }

    // Limpieza perezosa: sin esto el Map crecería con cada IP nueva.
    if (hits.size > 10_000) {
      for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
    }
    next();
  };
}
