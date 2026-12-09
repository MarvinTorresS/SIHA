import { Router } from "express";
import type { Request, Response } from "express";
import {
  registrar,
  login,
  obtenerSesion,
  IdentificacionOCorreoDuplicadoError,
  IdentificacionInvalidaError,
  CarreraNoEncontradaError,
  CredencialesInvalidasError,
  UsuarioNoEncontradoError,
} from "../services/auth.service";
import { requireAuth } from "../middleware/requireAuth";

export const authRouter = Router();

/**
 * Identificación del body. Acepta "carnet" (nombre anterior a V12) solo
 * durante la transición: frontend y backend se despliegan por separado, y
 * un frontend viejo contra un backend nuevo no debe dejar a nadie afuera.
 * TODO(contract V13): quitar el respaldo a "carnet".
 */
function identificacionDe(body: Record<string, unknown> | undefined): string | null {
  const valor = body?.identificacion ?? body?.carnet;
  return typeof valor === "string" && valor.trim() !== "" ? valor : null;
}

/**
 * POST /api/auth/registro
 * Body: { identificacion, nombre, correo, password, carreraSigla }
 * Crea la cuenta con rol estudiante (el rol solo lo cambia un superadmin).
 */
authRouter.post("/auth/registro", async (req: Request, res: Response) => {
  const identificacion = identificacionDe(req.body);
  const { nombre, correo, password, carreraSigla } = req.body ?? {};

  if (!identificacion || !nombre || !correo || !password || !carreraSigla) {
    res.status(400).json({
      error: "identificacion, nombre, correo, password y carreraSigla son requeridos",
    });
    return;
  }
  if (typeof password !== "string" || password.length < 8) {
    res.status(400).json({ error: "La contraseña debe tener al menos 8 caracteres" });
    return;
  }

  try {
    const sesion = await registrar({ identificacion, nombre, correo, password, carreraSigla });
    res.status(201).json(sesion);
  } catch (err) {
    if (err instanceof IdentificacionInvalidaError || err instanceof CarreraNoEncontradaError) {
      res.status(400).json({ error: err.message });
      return;
    }
    if (err instanceof IdentificacionOCorreoDuplicadoError) {
      res.status(409).json({ error: err.message });
      return;
    }
    console.error("Error en POST /auth/registro:", err);
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

/**
 * POST /api/auth/login
 * Body: { identificacion, password }
 */
authRouter.post("/auth/login", async (req: Request, res: Response) => {
  const identificacion = identificacionDe(req.body);
  const { password } = req.body ?? {};

  if (!identificacion || !password) {
    res.status(400).json({ error: "identificacion y password son requeridos" });
    return;
  }

  try {
    const sesion = await login({ identificacion, password });
    res.json(sesion);
  } catch (err) {
    if (err instanceof CredencialesInvalidasError) {
      res.status(401).json({ error: err.message });
      return;
    }
    console.error("Error en POST /auth/login:", err);
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

/**
 * GET /api/auth/me
 * Rehidrata la sesión del frontend ({ usuario, estudiante }) a partir del
 * token guardado, sin volver a iniciar sesión en cada recarga.
 */
authRouter.get("/auth/me", requireAuth, async (req: Request, res: Response) => {
  try {
    res.json(await obtenerSesion(req.auth!.idUsuario));
  } catch (err) {
    if (err instanceof UsuarioNoEncontradoError) {
      res.status(404).json({ error: err.message });
      return;
    }
    console.error("Error en GET /auth/me:", err);
    res.status(500).json({ error: "Error interno del servidor" });
  }
});
