/** Forma real de un bloque dentro de horarios[] en GET /api/horarios/secciones/:codigo */
export interface BloqueHorario {
  dia: string
  horaInicio: string
  horaFin: string
  aula: string
}

/** Forma real de cada elemento de GET /api/horarios/secciones/{codigo} */
export interface Seccion {
  nrc: string
  codigoCurso: string
  titulo: string
  seccion: string
  creditos: number
  capacidad: number
  inscritos: number
  disponibles: number
  /** "activa" | "agotada" -- si Banner dejó de listar este NRC en la
   * última corrida del ETL, queda en "agotada" pero no se borra. */
  estadoOferta: string
  profesor: string
  horarios: BloqueHorario[]
}

/** Lo mínimo de un curso matriculado para su tarjeta
 * (CursosMatriculadosGrid). Lo cumple Seccion (Mi Horario) y lo arma el
 * Dashboard desde CursoConProgreso. */
export interface CursoMatriculadoItem extends Pick<Seccion, "nrc" | "codigoCurso" | "titulo" | "creditos" | "horarios"> {
  profesor: string | null
  /** Línea extra opcional ("Matriculado en Ciclo III 2026"). */
  nota?: string | null
  /** Matriculado pero sin sección asignada todavía (Dashboard). */
  sinSeccion?: boolean
}
