import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { isRole, type Role } from "../auth/permissions";

/**
 * Administración de cuentas (solo superadmin): buscar usuarios, cambiar
 * roles y vincular profesores del catálogo de Banner a una cuenta.
 * Las rutas (admin.routes.ts) ya exigen el permiso users:manage; aquí
 * viven las REGLAS de negocio, que valen sin importar quién llame.
 */

export interface UsuarioAdmin {
  idUsuario: number;
  identificacion: string;
  nombre: string;
  correo: string;
  rol: Role;
  /** Carrera del perfil de estudiante, si lo tiene. */
  carrera: { sigla: string; nombre: string } | null;
  /** Profesor del catálogo de Banner vinculado, si lo tiene. */
  profesor: { idProfesor: number; nombre: string } | null;
  creadoEn: string;
}

/** Totales del sistema (no dependen del filtro): alimentan los filtros del panel. */
export interface ResumenUsuarios {
  porRol: Record<Role, number>;
  /** Cuentas con rol profesor que todavía no ven sus secciones. */
  profesoresSinVincular: number;
}

export interface PaginaUsuarios {
  usuarios: UsuarioAdmin[];
  total: number;
  pagina: number;
  tamanoPagina: number;
  resumen: ResumenUsuarios;
}

export interface CambioDeRol {
  fecha: string;
  rolAnterior: string;
  rolNuevo: string;
  /** Nombre de quien hizo el cambio; null si esa cuenta ya no existe. */
  actor: string | null;
}

export interface ProfesorCatalogo {
  idProfesor: number;
  nombre: string;
  correo: string | null;
  /** Cuenta ya vinculada (un profesor solo puede tener una). */
  usuario: { idUsuario: number; nombre: string } | null;
}

export class UsuarioNoEncontradoError extends Error {}
export class CambioDeRolPropioError extends Error {}
export class ProfesorNoEncontradoError extends Error {}
export class ProfesorYaVinculadoError extends Error {}
export class UsuarioNoEsProfesorError extends Error {}

export const TAMANO_PAGINA = 20;

const INCLUDE_ADMIN = {
  estudiante: { include: { carrera: true } },
  profesor: true,
} satisfies Prisma.usuarioInclude;

type UsuarioConRelaciones = Prisma.usuarioGetPayload<{ include: typeof INCLUDE_ADMIN }>;

function aUsuarioAdmin(u: UsuarioConRelaciones): UsuarioAdmin {
  if (!isRole(u.rol)) throw new Error(`Rol desconocido en la BD para el usuario ${u.id_usuario}`);
  return {
    idUsuario: u.id_usuario,
    identificacion: u.identificacion,
    nombre: u.nombre,
    correo: u.correo,
    rol: u.rol,
    carrera: u.estudiante
      ? { sigla: u.estudiante.carrera.sigla, nombre: u.estudiante.carrera.nombre }
      : null,
    profesor: u.profesor ? { idProfesor: u.profesor.id_profesor, nombre: u.profesor.nombre } : null,
    creadoEn: u.creado_en.toISOString(),
  };
}

/**
 * Lista paginada, ordenada por nombre. `buscar` coincide (sin distinguir
 * mayúsculas) con nombre, identificación o correo.
 */
export async function listarUsuarios(filtros: {
  buscar?: string;
  rol?: Role;
  pagina?: number;
}): Promise<PaginaUsuarios> {
  const pagina = Math.max(1, filtros.pagina ?? 1);
  const texto = filtros.buscar?.trim();

  const where: Prisma.usuarioWhereInput = {
    ...(filtros.rol ? { rol: filtros.rol } : {}),
    ...(texto
      ? {
          OR: [
            { nombre: { contains: texto, mode: "insensitive" } },
            { identificacion: { contains: texto } },
            { correo: { contains: texto, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  // Una transacción: los totales y la página salen del MISMO momento.
  const [total, filas, grupos, profesoresSinVincular] = await prisma.$transaction([
    prisma.usuario.count({ where }),
    prisma.usuario.findMany({
      where,
      include: INCLUDE_ADMIN,
      orderBy: { nombre: "asc" },
      skip: (pagina - 1) * TAMANO_PAGINA,
      take: TAMANO_PAGINA,
    }),
    prisma.usuario.groupBy({ by: ["rol"], _count: { _all: true }, orderBy: { rol: "asc" } }),
    prisma.usuario.count({ where: { rol: "profesor", profesor: { is: null } } }),
  ]);

  const porRol: Record<Role, number> = { estudiante: 0, profesor: 0, superadmin: 0 };
  for (const grupo of grupos) {
    const cantidad = typeof grupo._count === "object" ? grupo._count._all ?? 0 : 0;
    if (isRole(grupo.rol)) porRol[grupo.rol] = cantidad;
  }

  return {
    usuarios: filas.map(aUsuarioAdmin),
    total,
    pagina,
    tamanoPagina: TAMANO_PAGINA,
    resumen: { porRol, profesoresSinVincular },
  };
}

/** Últimos cambios de rol de una cuenta (auditoría de V13), del más nuevo al más viejo. */
export async function listarHistorialRol(idUsuario: number): Promise<CambioDeRol[]> {
  const existe = await prisma.usuario.findUnique({ where: { id_usuario: idUsuario }, select: { id_usuario: true } });
  if (!existe) throw new UsuarioNoEncontradoError(`No existe el usuario ${idUsuario}`);

  const filas = await prisma.auditoria_rol.findMany({
    where: { id_usuario: idUsuario },
    include: { actor: { select: { nombre: true } } },
    orderBy: { creado_en: "desc" },
    take: 20,
  });
  return filas.map((f) => ({
    fecha: f.creado_en.toISOString(),
    rolAnterior: f.rol_anterior,
    rolNuevo: f.rol_nuevo,
    actor: f.actor?.nombre ?? null,
  }));
}

/**
 * Cambia el rol de una cuenta. Todo en UNA transacción: o pasan los tres
 * efectos, o ninguno.
 * 1. Rol nuevo + version_sesion + 1: los tokens de esa persona dejan de
 *    servir al instante (requireAuth compara la versión) y al volver a
 *    entrar recibe un token con su rol nuevo.
 * 2. Si deja de ser profesor, se suelta su vínculo con el catálogo: un
 *    vínculo sin rol de profesor no significa nada y confundiría después.
 * 3. Se registra en auditoria_rol quién hizo el cambio.
 *
 * Un superadmin NO puede cambiarse el rol a sí mismo: evita quedarse sin
 * administradores por un clic equivocado (siempre queda quien hace el cambio).
 * Asignar el mismo rol que ya tiene no hace nada (ni audita ni cierra sesiones).
 */
export async function cambiarRol(datos: {
  idActor: number;
  idUsuario: number;
  rolNuevo: Role;
}): Promise<UsuarioAdmin> {
  if (datos.idActor === datos.idUsuario) {
    throw new CambioDeRolPropioError("No podés cambiar tu propio rol");
  }

  return prisma.$transaction(async (tx) => {
    const actual = await tx.usuario.findUnique({ where: { id_usuario: datos.idUsuario } });
    if (!actual) throw new UsuarioNoEncontradoError(`No existe el usuario ${datos.idUsuario}`);

    if (actual.rol !== datos.rolNuevo) {
      await tx.usuario.update({
        where: { id_usuario: datos.idUsuario },
        data: { rol: datos.rolNuevo, version_sesion: { increment: 1 } },
      });
      if (datos.rolNuevo !== "profesor") {
        await tx.profesor.updateMany({
          where: { id_usuario: datos.idUsuario },
          data: { id_usuario: null },
        });
      }
      await tx.auditoria_rol.create({
        data: {
          id_usuario: datos.idUsuario,
          id_actor: datos.idActor,
          rol_anterior: actual.rol,
          rol_nuevo: datos.rolNuevo,
        },
      });
    }

    const final = await tx.usuario.findUniqueOrThrow({
      where: { id_usuario: datos.idUsuario },
      include: INCLUDE_ADMIN,
    });
    return aUsuarioAdmin(final);
  });
}

/** Profesores del catálogo de Banner (los carga el ETL), para vincular. */
export async function listarProfesores(buscar?: string): Promise<ProfesorCatalogo[]> {
  const texto = buscar?.trim();
  const filas = await prisma.profesor.findMany({
    where: texto
      ? {
          OR: [
            { nombre: { contains: texto, mode: "insensitive" } },
            { correo: { contains: texto, mode: "insensitive" } },
          ],
        }
      : {},
    include: { usuario: { select: { id_usuario: true, nombre: true } } },
    orderBy: { nombre: "asc" },
    take: TAMANO_PAGINA,
  });
  return filas.map((p) => ({
    idProfesor: p.id_profesor,
    nombre: p.nombre,
    correo: p.correo,
    usuario: p.usuario ? { idUsuario: p.usuario.id_usuario, nombre: p.usuario.nombre } : null,
  }));
}

/**
 * Vincula una cuenta con rol profesor a un profesor del catálogo, que es
 * lo que permite mostrarle "sus" secciones (seccion.id_profesor).
 * Reglas:
 * - La cuenta debe tener rol profesor (primero se cambia el rol).
 * - Un profesor del catálogo pertenece a una sola cuenta.
 * - Si la cuenta ya tenía otro profesor vinculado, se reemplaza.
 */
export async function vincularProfesor(datos: {
  idUsuario: number;
  idProfesor: number;
}): Promise<UsuarioAdmin> {
  return prisma.$transaction(async (tx) => {
    const usuario = await tx.usuario.findUnique({ where: { id_usuario: datos.idUsuario } });
    if (!usuario) throw new UsuarioNoEncontradoError(`No existe el usuario ${datos.idUsuario}`);
    if (usuario.rol !== "profesor") {
      throw new UsuarioNoEsProfesorError("Primero asigná el rol profesor a esta cuenta");
    }

    const profesor = await tx.profesor.findUnique({ where: { id_profesor: datos.idProfesor } });
    if (!profesor) throw new ProfesorNoEncontradoError(`No existe el profesor ${datos.idProfesor}`);
    if (profesor.id_usuario !== null && profesor.id_usuario !== datos.idUsuario) {
      throw new ProfesorYaVinculadoError("Ese profesor ya está vinculado a otra cuenta");
    }

    // Soltar el vínculo anterior ANTES de escribir el nuevo: el UNIQUE de
    // profesor.id_usuario no admite dos profesores en la misma cuenta.
    await tx.profesor.updateMany({
      where: { id_usuario: datos.idUsuario, NOT: { id_profesor: datos.idProfesor } },
      data: { id_usuario: null },
    });
    await tx.profesor.update({
      where: { id_profesor: datos.idProfesor },
      data: { id_usuario: datos.idUsuario },
    });

    const final = await tx.usuario.findUniqueOrThrow({
      where: { id_usuario: datos.idUsuario },
      include: INCLUDE_ADMIN,
    });
    return aUsuarioAdmin(final);
  });
}

/** Suelta el profesor vinculado a la cuenta (idempotente). */
export async function desvincularProfesor(idUsuario: number): Promise<void> {
  await prisma.profesor.updateMany({ where: { id_usuario: idUsuario }, data: { id_usuario: null } });
}
