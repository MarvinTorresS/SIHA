import type { PeriodoRef } from "./periodo"
import type { Seccion } from "./seccion"

/** Respuesta de GET /api/docencia/secciones (ver api/src/services/docencia.service.ts). */
export interface SeccionesDocencia {
  /** false = rol profesor, pero la cuenta todavía no está vinculada con Banner. */
  vinculado: boolean
  /** Nombre del profesor en Banner; null si no está vinculado. */
  profesor: string | null
  periodo: PeriodoRef
  /** Mismo formato que Mi Horario: la grilla semanal se reusa tal cual. */
  secciones: Seccion[]
}

// ---------------------------------------------------------------------------
// Planificación docente (V14): bloques propios y evaluaciones.
// Ver api/src/services/docencia-planificacion.service.ts
// ---------------------------------------------------------------------------

export type DiaSemana = "Lunes" | "Martes" | "Miércoles" | "Jueves" | "Viernes" | "Sábado"
export type TipoBloque = "consulta" | "reunion" | "investigacion" | "extension" | "otro"
export type TipoEvaluacion = "quiz" | "parcial" | "final" | "entrega" | "exposicion" | "otro"
export type Modalidad = "presencial" | "virtual"

/** Bloque semanal propio: se repite todas las semanas del ciclo. */
export interface BloquePersonal {
  id: number
  /** Grupo (NRC) al que pertenece; null = todos los grupos del profesor. */
  nrc: string | null
  tipo: TipoBloque
  dia: DiaSemana
  horaInicio: string
  horaFin: string
  modalidad: Modalidad
  lugar: string
  enlace: string
  nota: string
  visible: boolean
}

/** Evaluación de una sección en una semana del ciclo. */
export interface Evaluacion {
  id: number
  nrc: string
  codigoCurso: string
  tipo: TipoEvaluacion
  semana: number
  dia: DiaSemana
  titulo: string
  visible: boolean
}

export interface CalendarioCiclo {
  /** Lunes de la semana 1 ("YYYY-MM-DD"); null si Banner no trae fechas. */
  inicio: string | null
  semanas: number
}

/** Respuesta de GET /api/docencia/agenda. */
export interface AgendaDocencia {
  vinculado: boolean
  soloLectura: boolean
  calendario: CalendarioCiclo
  bloques: BloquePersonal[]
  evaluaciones: Evaluacion[]
  cicloAnterior: { codigo: string; nombre: string; bloques: number } | null
}

/** Cuerpo de POST/PUT de un bloque (lo que el formulario edita). */
export type BloqueInput = Omit<BloquePersonal, "id">
/** Cuerpo de POST/PUT de una evaluación. */
export type EvaluacionInput = Omit<Evaluacion, "id" | "codigoCurso">

// ---------------------------------------------------------------------------
// Lado del estudiante: lo que sus profesores publicaron (GET
// /api/estudiantes/:carnet/agenda). Sin campo `visible`: el estudiante
// solo recibe lo público, filtrado en el servidor.
// ---------------------------------------------------------------------------

export type EvaluacionPublica = Omit<Evaluacion, "visible">

export interface BloqueProfesor extends Omit<BloquePersonal, "visible"> {
  /** Mismo texto que Seccion.profesor: así se une a la tarjeta de su curso. */
  profesor: string
}

export interface AgendaEstudiante {
  calendario: CalendarioCiclo
  evaluaciones: EvaluacionPublica[]
  bloquesProfesores: BloqueProfesor[]
}
