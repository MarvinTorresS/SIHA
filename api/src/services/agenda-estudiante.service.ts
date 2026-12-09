import { prisma } from "../db";
import { calendarioDelPeriodo } from "./calendario-ciclo.service";
import { DIAS_SEMANA, aMinutos, type CalendarioCiclo } from "./docencia-reglas";
import { EstudianteNoEncontradoError } from "./estudiante.service";
import { resolveSchedulePeriod } from "./periodo.service";
import { formatHora } from "./seccion-dto";

/**
 * Lo que los profesores publicaron para un estudiante en un ciclo: las
 * evaluaciones de SUS secciones y el horario propio (consulta...) de SUS
 * profesores. Es la otra mitad de la planificación docente: lo que el
 * profesor marca "visible" termina aquí, en Mi Horario.
 *
 * Privacidad: lo privado se filtra EN LA CONSULTA (visible = true). Nunca
 * viaja al navegador, así que no hay forma de verlo abriendo las DevTools.
 * Y el DTO no incluye la columna `visible`: para el estudiante todo lo que
 * recibe es, por definición, público.
 */

export interface EvaluacionPublicaDTO {
  id: number;
  nrc: string;
  codigoCurso: string;
  tipo: string;
  semana: number;
  dia: string;
  titulo: string;
}

export interface BloqueProfesorDTO {
  id: number;
  /** Grupo del bloque; null = todos los grupos de ese profesor. */
  nrc: string | null;
  /** Mismo texto que SeccionDTO.profesor: así el frontend los une a su curso. */
  profesor: string;
  tipo: string;
  dia: string;
  horaInicio: string;
  horaFin: string;
  modalidad: string;
  lugar: string;
  enlace: string;
  nota: string;
}

export interface AgendaEstudiante {
  calendario: CalendarioCiclo;
  evaluaciones: EvaluacionPublicaDTO[];
  bloquesProfesores: BloqueProfesorDTO[];
}

const indiceDia = (dia: string) => (DIAS_SEMANA as readonly string[]).indexOf(dia);

export async function obtenerAgendaEstudiante(carnet: string, codigoPeriodo?: string): Promise<AgendaEstudiante> {
  const estudiante = await prisma.estudiante.findUnique({ where: { carnet } });
  if (!estudiante) {
    throw new EstudianteNoEncontradoError(`No existe un estudiante con carnet ${carnet}`);
  }
  // Mismas reglas de período que Mi Horario (getSeccionesCursando): la
  // agenda siempre corresponde a la semana que el estudiante está mirando.
  const periodo = await resolveSchedulePeriod(codigoPeriodo, estudiante.id_estudiante);

  // Las secciones que lleva en ese ciclo: de aquí sale TODO lo demás.
  const matriculas = await prisma.historial_curso.findMany({
    where: {
      id_estudiante: estudiante.id_estudiante,
      estado: "cursando",
      id_periodo: periodo.id_periodo,
      id_seccion: { not: null },
    },
    select: { seccion: { select: { id_seccion: true, id_profesor: true } } },
  });
  const idsSeccion = matriculas.flatMap((m) => (m.seccion ? [m.seccion.id_seccion] : []));
  const idsProfesor = [
    ...new Set(matriculas.flatMap((m) => (m.seccion?.id_profesor != null ? [m.seccion.id_profesor] : []))),
  ];

  const [calendario, evaluaciones, bloques] = await Promise.all([
    calendarioDelPeriodo(periodo.id_periodo, idsSeccion.length > 0 ? { id_seccion: { in: idsSeccion } } : null),
    prisma.evaluacion.findMany({
      where: { id_seccion: { in: idsSeccion }, visible: true },
      include: { seccion: { select: { nrc: true, codigo_curso_banner: true } } },
    }),
    // Los de SU grupo, más los que el profesor marcó para todos sus grupos.
    prisma.bloque_personal.findMany({
      where: {
        id_periodo: periodo.id_periodo,
        visible: true,
        OR: [
          { id_seccion: { in: idsSeccion } },
          { id_seccion: null, id_profesor: { in: idsProfesor } },
        ],
      },
      include: { profesor: { select: { nombre: true } }, seccion: { select: { nrc: true } } },
    }),
  ]);

  return {
    calendario,
    evaluaciones: evaluaciones
      .map((e) => ({
        id: e.id_evaluacion,
        nrc: e.seccion.nrc,
        codigoCurso: e.seccion.codigo_curso_banner,
        tipo: e.tipo,
        semana: e.semana,
        dia: e.dia,
        titulo: e.titulo,
      }))
      .sort((a, b) => a.semana - b.semana || indiceDia(a.dia) - indiceDia(b.dia)),
    bloquesProfesores: bloques
      .map((b) => ({
        id: b.id_bloque,
        nrc: b.seccion?.nrc ?? null,
        profesor: b.profesor.nombre,
        tipo: b.tipo,
        dia: b.dia,
        horaInicio: formatHora(b.hora_inicio),
        horaFin: formatHora(b.hora_fin),
        modalidad: b.modalidad,
        lugar: b.lugar,
        enlace: b.enlace,
        nota: b.nota,
      }))
      .sort((a, b) => indiceDia(a.dia) - indiceDia(b.dia) || aMinutos(a.horaInicio) - aMinutos(b.horaInicio)),
  };
}
