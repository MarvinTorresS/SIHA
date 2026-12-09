import type { curso, horario_bloque, seccion } from "@prisma/client";

/**
 * Forma de una sección tal como la consume el calendario del frontend
 * (tipo `Seccion` en frontend/src/types/seccion.ts). La comparten Mi
 * Horario (estudiante) y Mis secciones (profesor): mismo shape = el
 * frontend reusa la misma grilla semanal sin mapeos aparte.
 */
export interface BloqueDTO {
  dia: string;
  horaInicio: string;
  horaFin: string;
  aula: string;
}

export interface SeccionDTO {
  nrc: string;
  codigoCurso: string;
  titulo: string;
  seccion: string;
  creditos: number;
  capacidad: number;
  inscritos: number;
  disponibles: number;
  estadoOferta: string;
  profesor: string;
  horarios: BloqueDTO[];
}

/**
 * Formatea un valor Time de Prisma (llega como Date con fecha epoch
 * arbitraria, ej. 1970-01-01T13:00:00.000Z) a "HH:MM" en 24 horas.
 * Ver nota de arquitectura: "Prisma mapea Postgres TIME columns como
 * DateTime objects (not strings) -- conversion layer needed".
 */
export function formatHora(fecha: Date): string {
  const horas = fecha.getUTCHours().toString().padStart(2, "0");
  const minutos = fecha.getUTCMinutes().toString().padStart(2, "0");
  return `${horas}:${minutos}`;
}

/** Lo que el DTO necesita del curso: el de la malla, o el de Banner si no hay. */
type CursoDTO = Pick<curso, "codigo" | "nombre" | "creditos">;

/**
 * Sección de la BD → DTO. El curso se pasa aparte porque cada pantalla lo
 * saca de un lugar distinto: Mi Horario del historial del estudiante, y la
 * vista del profesor de la propia sección (que puede no estar en ninguna
 * malla: id_curso es nullable).
 */
export function toSeccionDTO(
  s: seccion & { horario_bloque: horario_bloque[]; profesor?: { nombre: string } | null },
  c: CursoDTO
): SeccionDTO {
  return {
    nrc: s.nrc,
    codigoCurso: c.codigo,
    titulo: c.nombre,
    seccion: s.numero_seccion,
    creditos: Number(c.creditos),
    capacidad: s.capacidad,
    inscritos: s.inscritos,
    disponibles: s.disponibles,
    estadoOferta: s.estado_oferta,
    profesor: s.profesor?.nombre ?? "",
    horarios: s.horario_bloque.map((b) => ({
      dia: b.dia,
      horaInicio: formatHora(b.hora_inicio),
      horaFin: formatHora(b.hora_fin),
      aula: b.aula,
    })),
  };
}
