import { api } from "./api"
import { periodoQuery } from "./periodos.service"
import type { Seccion } from "@/types/seccion"
import type { PeriodoHorario } from "@/types/periodo"
import type { AgendaEstudiante } from "@/types/docencia"

export const miHorarioService = {
  /**
   * GET /api/estudiantes/{carnet}/periodos-horario -- ciclos activos más
   * los finalizados donde el estudiante todavía tiene cursos "cursando".
   */
  obtenerPeriodos(carnet: string) {
    return api.get<PeriodoHorario[]>(`/estudiantes/${carnet}/periodos-horario`)
  },

  /**
   * GET /api/estudiantes/{carnet}/secciones-cursando?periodo= -- secciones
   * confirmadas ("cursando") del estudiante en ese período, independiente
   * de la oferta (a diferencia de estudianteService.obtenerOferta).
   */
  obtenerSeccionesCursando(carnet: string, periodo: string) {
    return api.get<Seccion[]>(
      `/estudiantes/${carnet}/secciones-cursando${periodoQuery(periodo)}`
    )
  },

  /**
   * GET /api/estudiantes/{carnet}/agenda?periodo= -- semanas del ciclo,
   * evaluaciones visibles de sus secciones y horario de consulta de sus
   * profesores (lo que el profesor marcó "visible").
   */
  obtenerAgenda(carnet: string, periodo: string) {
    return api.get<AgendaEstudiante>(`/estudiantes/${carnet}/agenda${periodoQuery(periodo)}`)
  },
}
