import type { Request, Response, NextFunction } from "express";
import { prisma } from "../db";
import { verificarToken, type JwtPayload } from "../services/auth.service";

// Amplía Request para que las rutas protegidas lean req.auth sin castear.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: JwtPayload;
    }
  }
}

export const SESSION_EXPIRED_MESSAGE = "Sesión expirada, iniciá sesión de nuevo";

/**
 * Exige un JWT válido en "Authorization: Bearer <token>". Si es válido,
 * expone el payload decodificado en req.auth (carnet + carreraSigla) para
 * que la ruta lo use sin volver a decodificar ni confiar en el :carnet
 * de la URL.
 *
 * Además de la firma, compara el claim "sv" con estudiante.version_sesion:
 * al cambiar la contraseña la versión sube y todas las sesiones previas
 * reciben 401. Tokens sin "sv" (emitidos antes de V11) cuentan como 0, así
 * el deploy no cierra sesiones. Un error de la BD NO es 401: va al manejador
 * global como 500, para no echar a nadie por una caída momentánea.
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
  } catch {
    res.status(401).json({ error: "Token inválido o expirado" });
    return;
  }

  let estudiante: { version_sesion: number } | null;
  try {
    estudiante = await prisma.estudiante.findUnique({
      where: { carnet: payload.carnet },
      select: { version_sesion: true },
    });
  } catch (err) {
    next(err);
    return;
  }

  const tokenVersion = payload.sv ?? 0;
  if (!estudiante || tokenVersion !== estudiante.version_sesion) {
    res.status(401).json({ error: SESSION_EXPIRED_MESSAGE });
    return;
  }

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
