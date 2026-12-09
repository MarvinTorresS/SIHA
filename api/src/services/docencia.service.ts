import { prisma } from "../db";
import { listTeachingPeriods, resolveTeachingPeriod, toPeriodRef, type PeriodoHorario } from "./periodo.service";
import { toSeccionDTO, type SeccionDTO } from "./seccion-dto";

/**
 * Vista del profesor ("Mis secciones").
 *
 * Quién es "el profesor" sale SIEMPRE de la sesión (idUsuario del token)
 * y del vínculo que hizo el superadmin (profesor.id_usuario), nunca de un
 * parámetro de la URL. Así no hay forma de pedir las secciones de otro
 * cambiando un número (el error clásico IDOR).
 */

export interface SeccionesDocencia {
  /** false = la cuenta tiene rol profesor pero nadie la vinculó con Banner. */
  vinculado: boolean;
  /** Nombre del profesor en Banner (null si no está vinculado). */
  profesor: string | null;
  periodo: { codigo: string; nombre: string };
  secciones: SeccionDTO[];
}

/** id del profesor de Banner vinculado a la cuenta, o null. */
export async function idProfesorDe(idUsuario: number): Promise<{ id: number; nombre: string } | null> {
  const p = await prisma.profesor.findUnique({ where: { id_usuario: idUsuario } });
  return p ? { id: p.id_profesor, nombre: p.nombre } : null;
}

/** Ciclos del selector: activos + finalizados donde impartió. */
export async function listarPeriodosDocencia(idUsuario: number): Promise<PeriodoHorario[]> {
  const profesor = await idProfesorDe(idUsuario);
  return listTeachingPeriods(profesor?.id ?? null);
}

/**
 * Secciones que imparte en un ciclo, en el mismo formato que Mi Horario.
 * Sin vínculo responde 200 con vinculado=false (no es un error: es un
 * estado esperado que la pantalla explica), igual que "no encontrado" en
 * la consulta de identidad.
 */
export async function listarSeccionesDocencia(
  idUsuario: number,
  codigoPeriodo?: string
): Promise<SeccionesDocencia> {
  const profesor = await idProfesorDe(idUsuario);
  const periodo = await resolveTeachingPeriod(codigoPeriodo, profesor?.id ?? null);

  if (!profesor) {
    return { vinculado: false, profesor: null, periodo: toPeriodRef(periodo), secciones: [] };
  }

  const secciones = await prisma.seccion.findMany({
    where: { id_profesor: profesor.id, id_periodo: periodo.id_periodo },
    include: { curso: true, horario_bloque: true, profesor: true },
    orderBy: [{ codigo_curso_banner: "asc" }, { numero_seccion: "asc" }],
  });

  return {
    vinculado: true,
    profesor: profesor.nombre,
    periodo: toPeriodRef(periodo),
    // Una sección puede no estar en ninguna malla (id_curso null, ej. un
    // curso de servicio): entonces se usan los datos que trae Banner.
    secciones: secciones.map((s) =>
      toSeccionDTO(s, s.curso ?? { codigo: s.codigo_curso_banner, nombre: s.titulo, creditos: s.creditos })
    ),
  };
}
