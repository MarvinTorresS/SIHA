import { Router } from "express";
import type { Request, Response } from "express";
import { requireAuth, requirePermission } from "../middleware/requireAuth";
import { respondPeriodError } from "../middleware/periodErrors";
import { readPeriodQuery } from "../services/periodo.service";
import { listarPeriodosDocencia, listarSeccionesDocencia } from "../services/docencia.service";
import {
  CicloSoloLecturaError,
  NoEncontradoError,
  SinVinculoError,
  ValidacionError,
  actualizarBloque,
  actualizarEvaluacion,
  copiarBloquesCicloAnterior,
  crearBloque,
  crearEvaluacion,
  eliminarBloque,
  eliminarEvaluacion,
  obtenerAgenda,
} from "../services/docencia-planificacion.service";

export const docenciaRouter = Router();

// Igual que /admin: el permiso se declara UNA vez para todo el prefijo.
// Nótese que no hay :idProfesor en ninguna ruta: el profesor es quien
// inició sesión (req.auth), ver docencia.service.ts.
docenciaRouter.use("/docencia", requireAuth, requirePermission("schedule:teaching"));

/** Entero positivo de un parámetro de URL, o null si no lo es. */
function idDe(valor: unknown): number | null {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Traduce los errores de dominio a HTTP en un solo lugar (igual que admin.routes). */
function responderError(res: Response, err: unknown, ruta: string): void {
  if (respondPeriodError(err, res)) return;
  if (err instanceof ValidacionError) {
    res.status(400).json({ error: err.message });
    return;
  }
  if (err instanceof NoEncontradoError) {
    res.status(404).json({ error: err.message });
    return;
  }
  if (err instanceof SinVinculoError || err instanceof CicloSoloLecturaError) {
    res.status(409).json({ error: err.message });
    return;
  }
  console.error(`Error en ${ruta}`, err);
  res.status(500).json({ error: "Error interno del servidor" });
}

/**
 * Envuelve un handler: convierte excepciones con responderError y valida
 * el :id cuando la ruta lo tiene. Evita repetir el mismo try/catch ocho veces.
 */
function handler(ruta: string, fn: (req: Request, res: Response, id: number | null) => Promise<void>) {
  return async (req: Request, res: Response) => {
    let id: number | null = null;
    if (req.params.id !== undefined) {
      id = idDe(req.params.id);
      if (id === null) {
        res.status(400).json({ error: "El id debe ser un entero positivo" });
        return;
      }
    }
    try {
      await fn(req, res, id);
    } catch (err) {
      responderError(res, err, ruta);
    }
  };
}

/** GET /api/docencia/periodos -- ciclos del selector de Mis secciones. */
docenciaRouter.get(
  "/docencia/periodos",
  handler("GET /docencia/periodos", async (req, res) => {
    res.json(await listarPeriodosDocencia(req.auth!.idUsuario));
  })
);

/** GET /api/docencia/secciones?periodo= -- lo que imparte en ese ciclo. */
docenciaRouter.get(
  "/docencia/secciones",
  handler("GET /docencia/secciones", async (req, res) => {
    res.json(await listarSeccionesDocencia(req.auth!.idUsuario, readPeriodQuery(req.query.periodo)));
  })
);

/**
 * GET /api/docencia/agenda?periodo= -- semanas del ciclo, bloques propios,
 * evaluaciones y si hay un ciclo anterior del que copiar.
 */
docenciaRouter.get(
  "/docencia/agenda",
  handler("GET /docencia/agenda", async (req, res) => {
    res.json(await obtenerAgenda(req.auth!.idUsuario, readPeriodQuery(req.query.periodo)));
  })
);

// --- Bloques propios ---------------------------------------------------------

/** POST /api/docencia/bloques?periodo= -- nuevo bloque semanal. */
docenciaRouter.post(
  "/docencia/bloques",
  handler("POST /docencia/bloques", async (req, res) => {
    res.status(201).json(await crearBloque(req.auth!.idUsuario, readPeriodQuery(req.query.periodo), req.body));
  })
);

/**
 * POST /api/docencia/bloques/copiar?periodo= -- trae los bloques del último
 * ciclo anterior. Va ANTES de /bloques/:id para que "copiar" no se lea como id.
 */
docenciaRouter.post(
  "/docencia/bloques/copiar",
  handler("POST /docencia/bloques/copiar", async (req, res) => {
    res.json(await copiarBloquesCicloAnterior(req.auth!.idUsuario, readPeriodQuery(req.query.periodo)));
  })
);

docenciaRouter.put(
  "/docencia/bloques/:id",
  handler("PUT /docencia/bloques/:id", async (req, res, id) => {
    res.json(await actualizarBloque(req.auth!.idUsuario, id!, req.body));
  })
);

docenciaRouter.delete(
  "/docencia/bloques/:id",
  handler("DELETE /docencia/bloques/:id", async (req, res, id) => {
    await eliminarBloque(req.auth!.idUsuario, id!);
    res.status(204).end();
  })
);

// --- Evaluaciones ------------------------------------------------------------

/** POST /api/docencia/evaluaciones?periodo= -- body con el nrc de la sección. */
docenciaRouter.post(
  "/docencia/evaluaciones",
  handler("POST /docencia/evaluaciones", async (req, res) => {
    res.status(201).json(await crearEvaluacion(req.auth!.idUsuario, readPeriodQuery(req.query.periodo), req.body));
  })
);

docenciaRouter.put(
  "/docencia/evaluaciones/:id",
  handler("PUT /docencia/evaluaciones/:id", async (req, res, id) => {
    res.json(await actualizarEvaluacion(req.auth!.idUsuario, id!, req.body));
  })
);

docenciaRouter.delete(
  "/docencia/evaluaciones/:id",
  handler("DELETE /docencia/evaluaciones/:id", async (req, res, id) => {
    await eliminarEvaluacion(req.auth!.idUsuario, id!);
    res.status(204).end();
  })
);
