import { Router } from "express";
import type { Request, Response } from "express";
import { requireAuth, requirePermission } from "../middleware/requireAuth";
import { isRole } from "../auth/permissions";
import {
  listarUsuarios,
  listarHistorialRol,
  cambiarRol,
  listarProfesores,
  vincularProfesor,
  desvincularProfesor,
  UsuarioNoEncontradoError,
  CambioDeRolPropioError,
  ProfesorNoEncontradoError,
  ProfesorYaVinculadoError,
  UsuarioNoEsProfesorError,
} from "../services/usuarios.service";

export const adminRouter = Router();

// Seguro por defecto: TODO lo que cuelgue de /admin exige sesión y el
// permiso users:manage, declarado UNA vez aquí. Una ruta de administración
// que se agregue mañana queda protegida aunque nadie se acuerde de ponerle
// el chequeo.
adminRouter.use("/admin", requireAuth, requirePermission("users:manage"));

/** Entero positivo de un parámetro de URL, o null si no lo es. */
function idDe(valor: unknown): number | null {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Traduce los errores de dominio a HTTP en un solo lugar. */
function responderError(res: Response, err: unknown, ruta: string): void {
  if (err instanceof UsuarioNoEncontradoError || err instanceof ProfesorNoEncontradoError) {
    res.status(404).json({ error: err.message });
    return;
  }
  if (
    err instanceof CambioDeRolPropioError ||
    err instanceof ProfesorYaVinculadoError ||
    err instanceof UsuarioNoEsProfesorError
  ) {
    res.status(409).json({ error: err.message });
    return;
  }
  console.error(`Error en ${ruta}`, err);
  res.status(500).json({ error: "Error interno del servidor" });
}

/**
 * GET /api/admin/usuarios?buscar=&rol=&pagina=
 * Lista paginada (20 por página) para el panel del superadmin.
 */
adminRouter.get("/admin/usuarios", async (req: Request, res: Response) => {
  const { buscar, rol, pagina } = req.query;
  if (rol !== undefined && !isRole(rol)) {
    res.status(400).json({ error: "rol debe ser estudiante, profesor o superadmin" });
    return;
  }
  try {
    res.json(
      await listarUsuarios({
        buscar: typeof buscar === "string" ? buscar : undefined,
        rol,
        pagina: idDe(pagina) ?? 1,
      })
    );
  } catch (err) {
    responderError(res, err, "GET /admin/usuarios");
  }
});

/**
 * PATCH /api/admin/usuarios/:idUsuario/rol
 * Body: { rol }. Cierra las sesiones de esa persona y queda auditado.
 */
adminRouter.patch("/admin/usuarios/:idUsuario/rol", async (req: Request, res: Response) => {
  const idUsuario = idDe(req.params.idUsuario);
  const rol = req.body?.rol;
  if (!idUsuario || !isRole(rol)) {
    res.status(400).json({ error: "idUsuario válido y rol (estudiante, profesor o superadmin) son requeridos" });
    return;
  }
  try {
    res.json(await cambiarRol({ idActor: req.auth!.idUsuario, idUsuario, rolNuevo: rol }));
  } catch (err) {
    responderError(res, err, "PATCH /admin/usuarios/:idUsuario/rol");
  }
});

/** GET /api/admin/usuarios/:idUsuario/historial -- cambios de rol (auditoría). */
adminRouter.get("/admin/usuarios/:idUsuario/historial", async (req: Request, res: Response) => {
  const idUsuario = idDe(req.params.idUsuario);
  if (!idUsuario) {
    res.status(400).json({ error: "idUsuario válido es requerido" });
    return;
  }
  try {
    res.json(await listarHistorialRol(idUsuario));
  } catch (err) {
    responderError(res, err, "GET /admin/usuarios/:idUsuario/historial");
  }
});

/** GET /api/admin/profesores?buscar= -- catálogo de Banner, para vincular. */
adminRouter.get("/admin/profesores", async (req: Request, res: Response) => {
  const { buscar } = req.query;
  try {
    res.json(await listarProfesores(typeof buscar === "string" ? buscar : undefined));
  } catch (err) {
    responderError(res, err, "GET /admin/profesores");
  }
});

/**
 * PUT /api/admin/usuarios/:idUsuario/profesor
 * Body: { idProfesor }. PUT porque es idempotente: repetirlo deja lo mismo.
 */
adminRouter.put("/admin/usuarios/:idUsuario/profesor", async (req: Request, res: Response) => {
  const idUsuario = idDe(req.params.idUsuario);
  const idProfesor = idDe(req.body?.idProfesor);
  if (!idUsuario || !idProfesor) {
    res.status(400).json({ error: "idUsuario e idProfesor válidos son requeridos" });
    return;
  }
  try {
    res.json(await vincularProfesor({ idUsuario, idProfesor }));
  } catch (err) {
    responderError(res, err, "PUT /admin/usuarios/:idUsuario/profesor");
  }
});

/** DELETE /api/admin/usuarios/:idUsuario/profesor -- idempotente. */
adminRouter.delete("/admin/usuarios/:idUsuario/profesor", async (req: Request, res: Response) => {
  const idUsuario = idDe(req.params.idUsuario);
  if (!idUsuario) {
    res.status(400).json({ error: "idUsuario válido es requerido" });
    return;
  }
  try {
    await desvincularProfesor(idUsuario);
    res.status(204).send();
  } catch (err) {
    responderError(res, err, "DELETE /admin/usuarios/:idUsuario/profesor");
  }
});
