import { prisma } from "../../src/db";
import { firmarToken, INCLUDE_PERFIL } from "../../src/services/auth.service";
import type { Role } from "../../src/auth/permissions";

/**
 * Fixtures de cuentas para las pruebas de integración (desde V12).
 *
 * Un solo lugar sabe cómo se crea una cuenta y cómo se emite su token.
 * Antes cada archivo de pruebas hacía su propio estudiante.create y
 * firmaba el JWT a mano: cuando la cuenta pasó a ser usuario + estudiante
 * y el token cambió de forma, se rompieron todos a la vez.
 */

export interface CuentaDePrueba {
  idUsuario: number;
  /** null si se creó sin perfil de estudiante (ej. un profesor). */
  idEstudiante: number | null;
  token: string;
}

/**
 * Crea usuario + perfil de estudiante (identificación = carnet) y
 * devuelve su token, firmado con la misma función que usa el login.
 */
export async function crearEstudianteDePrueba(datos: {
  carnet: string;
  nombre: string;
  idCarrera: number;
  rol?: Role;
  correo?: string;
}): Promise<CuentaDePrueba> {
  const correo = datos.correo ?? `${datos.carnet}@test.una.ac.cr`;
  const usuario = await prisma.usuario.create({
    data: {
      identificacion: datos.carnet,
      tipo_identificacion: "otro",
      nombre: datos.nombre,
      correo,
      password_hash: "no-aplica-en-este-test",
      rol: datos.rol ?? "estudiante",
      estudiante: {
        create: { carnet: datos.carnet, nombre: datos.nombre, correo, id_carrera: datos.idCarrera },
      },
    },
    include: INCLUDE_PERFIL,
  });
  return {
    idUsuario: usuario.id_usuario,
    idEstudiante: usuario.estudiante?.id_estudiante ?? null,
    token: firmarToken(usuario),
  };
}

/** Crea una cuenta SIN perfil de estudiante (ej. un profesor) y su token. */
export async function crearUsuarioDePrueba(datos: {
  identificacion: string;
  nombre: string;
  rol: Role;
}): Promise<CuentaDePrueba> {
  const usuario = await prisma.usuario.create({
    data: {
      identificacion: datos.identificacion,
      tipo_identificacion: "otro",
      nombre: datos.nombre,
      correo: `${datos.identificacion}@test.una.ac.cr`,
      password_hash: "no-aplica-en-este-test",
      rol: datos.rol,
    },
    include: INCLUDE_PERFIL,
  });
  return { idUsuario: usuario.id_usuario, idEstudiante: null, token: firmarToken(usuario) };
}

/**
 * Borra la cuenta; su perfil de estudiante y su historial caen en cascada
 * (fk_estudiante_usuario ON DELETE CASCADE). Idempotente (deleteMany):
 * sirve en afterAll aunque el beforeAll haya fallado a medias.
 */
export async function borrarCuentaDePrueba(identificacion: string): Promise<void> {
  await prisma.usuario.deleteMany({ where: { identificacion } });
}
