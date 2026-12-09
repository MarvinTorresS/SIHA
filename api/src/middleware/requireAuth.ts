import type { Request, Response, NextFunction } from "express";
import { validarSesion, verificarToken, type JwtPayload } from "../services/auth.service";
import { hasPermission, type Permission } from "../auth/permissions";

// Amplía Request para que las rutas protegidas lean req.auth sin castear.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: JwtPayload;
    }
  }
}

/**
 * Exige un JWT válido en "Authorization: Bearer <token>" Y una sesión
 * vigente: la firma prueba que el token lo emitió SIHA; validarSesion
 * prueba que no se revocó después (cambio de rol o de contraseña).
 *
 * Si todo está bien, expone el payload en req.auth (idUsuario, rol y, si
 * tiene perfil de estudiante, carnet + carreraSigla) para que la ruta lo
 * use sin volver a decodificar ni confiar en el :carnet de la URL.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;

  if (!token) {
    res.status(401).json({ error: "Token de autenticación requerido" });
    return;
  }

  let payload: JwtPayload;
  try {
    payload = verificarToken(token);
    await validarSesion(payload);
  } catch {
    // Mismo mensaje para firma inválida, token vencido y sesión revocada:
    // en los tres casos el frontend hace lo mismo (volver a iniciar sesión).
    res.status(401).json({ error: "Tu sesión venció. Iniciá sesión de nuevo." });
    return;
  }

  // next() fuera del try: un error de la RUTA no debe convertirse en un 401.
  req.auth = payload;
  next();
}

/**
 * Para rutas con :carnet en la URL: exige que coincida con el carnet del
 * token, para que un estudiante autenticado no pueda leer/editar el
 * historial de otro cambiando el parámetro de la URL. Debe montarse
 * DESPUÉS de requireAuth (depende de req.auth).
 */
export function requireOwnCarnet(req: Request, res: Response, next: NextFunction): void {
  const carnetUrl = req.params.carnet;
  if (req.auth?.carnet !== carnetUrl) {
    res.status(403).json({ error: "No autorizado para acceder a este recurso" });
    return;
  }
  next();
}

/**
 * Exige que el rol del token tenga el permiso indicado (ver
 * auth/permissions.ts). Montar DESPUÉS de requireAuth:
 *
 *   router.get("/admin/usuarios", requireAuth, requirePermission("users:manage"), ...)
 *
 * Es una fábrica (devuelve un middleware) para que cada ruta declare QUÉ
 * necesita en su propia definición, legible de un vistazo.
 *
 * Ocultar un botón en el frontend es solo comodidad: la seguridad real
 * es este chequeo, en cada ruta protegida.
 */
export function requirePermission(permission: Permission) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const rol = req.auth?.rol;
    if (!rol || !hasPermission(rol, permission)) {
      res.status(403).json({ error: "No tenés permiso para esta acción" });
      return;
    }
    next();
  };
}
