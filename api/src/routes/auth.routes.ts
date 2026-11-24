import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import { rateLimit } from "express-rate-limit";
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
import {
  InvalidNewPasswordError,
  InvalidOrExpiredResetTokenError,
  type PasswordResetService,
  type ServiceLogger,
} from "../services/passwordReset.service";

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

  // -------------------------------------------------------------------
  // Restablecimiento de contraseña
  // -------------------------------------------------------------------

  // Límites por IP generosos a propósito: en el campus muchos estudiantes
  // salen a internet con la MISMA IP pública (NAT de la red de la UNA), y un
  // límite estricto bloquearía a todo un laboratorio. La protección real
  // contra el abuso del correo es el límite por cuenta (3 solicitudes por
  // hora, en el servicio); esto solo frena ráfagas desde una misma IP.
  const forgotLimiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Demasiadas solicitudes. Esperá unos minutos y volvé a intentarlo." },
  });
  const resetLimiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Demasiados intentos. Esperá unos minutos y volvé a intentarlo." },
  });

  /**
   * POST /api/auth/password/forgot
   * Body: { correo }
   * Siempre 202 con el mismo mensaje, exista o no el correo. Responde ANTES
   * de buscar y enviar, para que el tiempo de respuesta tampoco lo revele.
   */
  authRouter.post("/auth/password/forgot", noStore, forgotLimiter, (req: Request, res: Response) => {
    const service = deps.passwordReset;
    if (!service) {
      res.status(503).json({ error: PASSWORD_RESET_UNAVAILABLE });
      return;
    }

    const correo = (req.body ?? {}).correo;
    if (typeof correo !== "string") {
      res.status(400).json({ error: "El correo es requerido" });
      return;
    }

    res.status(202).json({ message: FORGOT_PASSWORD_MESSAGE });

    const task = service.requestPasswordReset(correo).catch((err: unknown) => {
      deps.logger.error(`[restablecimiento] Falló una solicitud: ${describeErrorSafely(err)}`);
    });
    deps.onBackgroundTask?.(task);
  });

  /**
   * POST /api/auth/password/reset
   * Body: { token, password }
   */
  authRouter.post("/auth/password/reset", noStore, resetLimiter, async (req: Request, res: Response) => {
    const service = deps.passwordReset;
    if (!service) {
      res.status(503).json({ error: PASSWORD_RESET_UNAVAILABLE });
      return;
    }

    const { token, password } = req.body ?? {};
    try {
      await service.resetPassword(token, password);
      res.json({ message: "Tu contraseña se actualizó. Iniciá sesión con la nueva." });
    } catch (err) {
      if (err instanceof InvalidNewPasswordError || err instanceof InvalidOrExpiredResetTokenError) {
        res.status(400).json({ error: err.message });
        return;
      }
      deps.logger.error(`[restablecimiento] Falló un cambio de contraseña: ${describeErrorSafely(err)}`);
      res.status(500).json({ error: "Error interno del servidor" });
    }
  });

  return authRouter;
}

export const FORGOT_PASSWORD_MESSAGE =
  "Si el correo está registrado, te enviamos un enlace para restablecer tu contraseña.";
export const PASSWORD_RESET_UNAVAILABLE =
  "El restablecimiento de contraseña no está disponible por ahora.";

/** Ni el enlace ni el token ni las respuestas de restablecimiento se cachean. */
function noStore(_req: Request, res: Response, next: NextFunction): void {
  res.set("Cache-Control", "no-store");
  next();
}

/**
 * Solo tipo y código: los mensajes de Prisma incluyen los argumentos de la
 * consulta (el correo) y no deben llegar a los logs.
 */
function describeErrorSafely(err: unknown): string {
  const name = err instanceof Error ? err.name : typeof err;
  const code =
    typeof err === "object" && err !== null && "code" in err ? ` (código ${String(err.code)})` : "";
  return `${name}${code}`;
}
