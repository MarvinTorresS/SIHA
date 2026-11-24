import { Router } from "express";
import type { Request, Response } from "express";
import {
  registrar,
  login,
  obtenerPorCarnet,
  CarnetOCorreoDuplicadoError,
  CarreraNoEncontradaError,
  CredencialesInvalidasError,
  EstudianteNoEncontradoError,
} from "../services/auth.service";
import { requireAuth } from "../middleware/requireAuth";
import { validatePassword } from "../services/passwordPolicy";
import type { PasswordResetService, ServiceLogger } from "../services/passwordReset.service";

export interface AuthRouterDeps {
  /** null = restablecimiento deshabilitado (falta configuración): 503. */
  passwordReset: PasswordResetService | null;
  logger: ServiceLogger;
  onBackgroundTask?: (task: Promise<void>) => void;
}

/**
 * Factory: cada app tiene su propio router (y sus propios rate limiters),
 * así los tests no comparten contadores entre instancias.
 */
export function createAuthRouter(deps: AuthRouterDeps): Router {
  const authRouter = Router();

  /**
   * POST /api/auth/registro
   * Body: { carnet, nombre, correo, password, carreraSigla }
   */
  authRouter.post("/auth/registro", async (req: Request, res: Response) => {
    const { carnet, nombre, correo, password, carreraSigla } = req.body ?? {};

    if (!carnet || !nombre || !correo || !password || !carreraSigla) {
      res.status(400).json({
        error: "carnet, nombre, correo, password y carreraSigla son requeridos",
      });
      return;
    }
    const passwordError = validatePassword(password);
    if (passwordError) {
      res.status(400).json({ error: passwordError });
      return;
    }

    try {
      const sesion = await registrar({ carnet, nombre, correo, password, carreraSigla });
      res.status(201).json(sesion);
    } catch (err) {
      if (err instanceof CarreraNoEncontradaError) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err instanceof CarnetOCorreoDuplicadoError) {
        res.status(409).json({ error: err.message });
        return;
      }
      console.error("Error en POST /auth/registro:", err);
      res.status(500).json({ error: "Error interno del servidor" });
    }
  });

  /**
   * POST /api/auth/login
   * Body: { carnet, password }
   */
  authRouter.post("/auth/login", async (req: Request, res: Response) => {
    const { carnet, password } = req.body ?? {};

    if (!carnet || !password) {
      res.status(400).json({ error: "carnet y password son requeridos" });
      return;
    }

    try {
      const sesion = await login({ carnet, password });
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
   * Hidrata la sesión del frontend a partir del token guardado en
   * localStorage, sin que el estudiante tenga que loguearse de nuevo en
   * cada refresh de página.
   */
  authRouter.get("/auth/me", requireAuth, async (req: Request, res: Response) => {
    try {
      const estudiante = await obtenerPorCarnet(req.auth!.carnet);
      res.json({ estudiante });
    } catch (err) {
      if (err instanceof EstudianteNoEncontradoError) {
        res.status(404).json({ error: err.message });
        return;
      }
      console.error("Error en GET /auth/me:", err);
      res.status(500).json({ error: "Error interno del servidor" });
    }
  });

  return authRouter;
}
