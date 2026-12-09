import { Prisma } from "@prisma/client";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { prisma } from "../db";
import { isRole, type Role } from "../auth/permissions";
import { classifyIdentification, normalizeIdentification } from "../auth/identification";

// Falla rápido al arrancar si falta la variable en vez de firmar tokens
// con "undefined" -- ver .env (JWT_SECRET agregado junto con esta feature).
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error("JWT_SECRET no está definido en las variables de entorno");
}

const SALT_ROUNDS = 10;
const TOKEN_EXPIRES_IN = "7d";

/**
 * Payload firmado en el JWT (desde V12).
 *
 * carnet/carreraSigla solo vienen si el usuario tiene perfil de
 * estudiante: las rutas /estudiantes/:carnet siguen funcionando igual
 * (requireOwnCarnet compara contra carnet), y un profesor sin perfil
 * simplemente no tiene carnet -> 403 en esas rutas.
 */
export interface JwtPayload {
  idUsuario: number;
  rol: Role;
  /** usuario.version_sesion al firmar. requireAuth la compara contra la
   * BD en cada request: cambiar el rol la incrementa y el token deja de servir. */
  sv: number;
  carnet?: string;
  carreraSigla?: string;
}

export interface UsuarioAutenticado {
  idUsuario: number;
  identificacion: string;
  nombre: string;
  correo: string;
  rol: Role;
}

export interface EstudianteAutenticado {
  carnet: string;
  nombre: string;
  correo: string;
  cicloActualId: string;
  carrera: {
    idCarrera: number;
    sigla: string;
    nombre: string;
  };
}

/** Quién es (usuario) + su perfil académico, si lo tiene. */
export interface Sesion {
  usuario: UsuarioAutenticado;
  estudiante: EstudianteAutenticado | null;
}

export interface SesionIniciada extends Sesion {
  token: string;
}

export class IdentificacionOCorreoDuplicadoError extends Error {}
export class IdentificacionInvalidaError extends Error {}
export class CarreraNoEncontradaError extends Error {}
export class CredencialesInvalidasError extends Error {}
export class UsuarioNoEncontradoError extends Error {}
/** Token bien firmado pero de una sesión revocada (rol o contraseña cambiaron). */
export class SesionRevocadaError extends Error {}

/** Lo que hay que traer de la BD para armar una sesión, definido una vez. */
export const INCLUDE_PERFIL = {
  estudiante: { include: { carrera: true } },
} satisfies Prisma.usuarioInclude;

export type UsuarioConPerfil = Prisma.usuarioGetPayload<{ include: typeof INCLUDE_PERFIL }>;

/** El CHECK de la BD ya lo garantiza; esto evita que un dato corrupto
 * llegue a un token como si fuera un rol válido. */
function rolDe(usuario: UsuarioConPerfil): Role {
  if (!isRole(usuario.rol)) {
    throw new Error(`Rol desconocido en la BD para el usuario ${usuario.id_usuario}`);
  }
  return usuario.rol;
}

function aSesion(usuario: UsuarioConPerfil): Sesion {
  const { estudiante } = usuario;
  return {
    usuario: {
      idUsuario: usuario.id_usuario,
      identificacion: usuario.identificacion,
      nombre: usuario.nombre,
      correo: usuario.correo,
      rol: rolDe(usuario),
    },
    estudiante: estudiante
      ? {
          carnet: estudiante.carnet,
          nombre: estudiante.nombre,
          correo: estudiante.correo,
          cicloActualId: estudiante.ciclo_actual_id,
          carrera: {
            idCarrera: estudiante.carrera.id_carrera,
            sigla: estudiante.carrera.sigla,
            nombre: estudiante.carrera.nombre,
          },
        }
      : null,
  };
}

/**
 * Firma el JWT de un usuario. Exportada para que las pruebas emitan tokens
 * con la MISMA regla que el login, en vez de copiar la forma del payload
 * (copiarla fue lo que rompió todas las pruebas al cambiar el token).
 */
export function firmarToken(usuario: UsuarioConPerfil): string {
  const payload: JwtPayload = {
    idUsuario: usuario.id_usuario,
    rol: rolDe(usuario),
    sv: usuario.version_sesion,
    ...(usuario.estudiante
      ? { carnet: usuario.estudiante.carnet, carreraSigla: usuario.estudiante.carrera.sigla }
      : {}),
  };
  return jwt.sign(payload, JWT_SECRET!, { expiresIn: TOKEN_EXPIRES_IN });
}

function iniciarSesion(usuario: UsuarioConPerfil): SesionIniciada {
  return { token: firmarToken(usuario), ...aSesion(usuario) };
}

/**
 * Registra a una persona nueva: SIEMPRE como estudiante (nadie elige su
 * rol; solo un superadmin lo cambia después). Crea usuario + estudiante
 * en un único create anidado, que Prisma ejecuta en una transacción: o
 * quedan los dos, o ninguno.
 *
 * Duplicados: se captura el P2002 del UNIQUE en vez de consultar antes --
 * evita la condición de carrera entre el chequeo y el INSERT.
 */
export async function registrar(datos: {
  identificacion: string;
  nombre: string;
  correo: string;
  password: string;
  carreraSigla: string;
}): Promise<SesionIniciada> {
  const identificacion = normalizeIdentification(datos.identificacion);
  const tipo = classifyIdentification(identificacion);
  if (!tipo) {
    throw new IdentificacionInvalidaError(
      "La identificación debe ser una cédula de 9 dígitos o un DIMEX de 11 o 12 dígitos"
    );
  }

  const carrera = await prisma.carrera.findUnique({
    where: { sigla: datos.carreraSigla },
  });
  if (!carrera) {
    throw new CarreraNoEncontradaError(`No existe una carrera con sigla "${datos.carreraSigla}"`);
  }

  const passwordHash = await bcrypt.hash(datos.password, SALT_ROUNDS);

  try {
    const creado = await prisma.usuario.create({
      data: {
        identificacion,
        tipo_identificacion: tipo,
        nombre: datos.nombre,
        correo: datos.correo,
        password_hash: passwordHash,
        // nombre/correo se escriben también en estudiante mientras dure la
        // etapa "expand" (V12): hay consultas que todavía los leen de ahí.
        estudiante: {
          create: {
            carnet: identificacion,
            nombre: datos.nombre,
            correo: datos.correo,
            id_carrera: carrera.id_carrera,
          },
        },
      },
      include: INCLUDE_PERFIL,
    });
    return iniciarSesion(creado);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new IdentificacionOCorreoDuplicadoError(
        "Ya existe una cuenta con esa identificación o correo"
      );
    }
    throw err;
  }
}

/**
 * Verifica identificación + contraseña. Mismo mensaje para "no existe" y
 * "contraseña incorrecta" a propósito: no darle a un atacante pistas
 * sobre qué identificaciones están registradas.
 */
export async function login(datos: {
  identificacion: string;
  password: string;
}): Promise<SesionIniciada> {
  const usuario = await prisma.usuario.findUnique({
    where: { identificacion: normalizeIdentification(datos.identificacion) },
    include: INCLUDE_PERFIL,
  });
  if (!usuario || !(await bcrypt.compare(datos.password, usuario.password_hash))) {
    throw new CredencialesInvalidasError("Identificación o contraseña incorrectas");
  }
  return iniciarSesion(usuario);
}

/**
 * Valida firma, expiración y FORMA del JWT. Un token anterior a V12
 * ({carnet, carreraSigla}, sin idUsuario ni rol) se rechaza: no se le
 * adivina un rol -- la persona vuelve a iniciar sesión una vez.
 */
export function verificarToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, JWT_SECRET!);
  if (
    typeof decoded !== "object" ||
    typeof decoded.idUsuario !== "number" ||
    !isRole(decoded.rol) ||
    typeof decoded.sv !== "number"
  ) {
    throw new Error("Token con formato anterior o inválido");
  }
  return decoded as unknown as JwtPayload;
}

/**
 * Confirma contra la BD que la sesión del token sigue vigente: la cuenta
 * existe y su version_sesion es la misma que al firmar. La firma sola no
 * alcanza -- un token firmado hace 6 días seguiría "válido" con el rol que
 * tenía entonces, aunque el superadmin ya se lo haya cambiado.
 *
 * Una consulta por primary key por request: barata, y es el precio de
 * poder revocar sesiones al instante.
 */
export async function validarSesion(payload: JwtPayload): Promise<void> {
  const usuario = await prisma.usuario.findUnique({
    where: { id_usuario: payload.idUsuario },
    select: { version_sesion: true },
  });
  if (!usuario || usuario.version_sesion !== payload.sv) {
    throw new SesionRevocadaError("La sesión ya no es válida");
  }
}

/** GET /api/auth/me: rehidrata la sesión del frontend desde el token guardado. */
export async function obtenerSesion(idUsuario: number): Promise<Sesion> {
  const usuario = await prisma.usuario.findUnique({
    where: { id_usuario: idUsuario },
    include: INCLUDE_PERFIL,
  });
  if (!usuario) {
    throw new UsuarioNoEncontradoError(`No existe el usuario ${idUsuario}`);
  }
  return aSesion(usuario);
}
