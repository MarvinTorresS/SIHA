import { api } from "./api"
import { periodoQuery } from "./periodos.service"
import type { PeriodoHorario } from "@/types/periodo"
import type {
  AgendaDocencia,
  BloqueInput,
  BloquePersonal,
  Evaluacion,
  EvaluacionInput,
  SeccionesDocencia,
} from "@/types/docencia"

/**
 * Vista del profesor. Ninguna ruta lleva el id del profesor: la API sabe
 * quién es por el token, así que no hay forma de pedir lo de otro.
 */
export const docenciaService = {
  /** GET /api/docencia/periodos -- activos + finalizados donde impartió. */
  obtenerPeriodos() {
    return api.get<PeriodoHorario[]>("/docencia/periodos")
  },

  /** GET /api/docencia/secciones?periodo= -- lo que imparte en ese ciclo. */
  obtenerSecciones(periodo: string) {
    return api.get<SeccionesDocencia>(`/docencia/secciones${periodoQuery(periodo)}`)
  },

  /** GET /api/docencia/agenda?periodo= -- semanas, bloques propios y evaluaciones. */
  obtenerAgenda(periodo: string) {
    return api.get<AgendaDocencia>(`/docencia/agenda${periodoQuery(periodo)}`)
  },

  crearBloque(periodo: string, bloque: BloqueInput) {
    return api.post<BloquePersonal>(`/docencia/bloques${periodoQuery(periodo)}`, bloque)
  },

  actualizarBloque(id: number, bloque: BloqueInput) {
    return api.put<BloquePersonal>(`/docencia/bloques/${id}`, bloque)
  },

  eliminarBloque(id: number) {
    return api.delete<void>(`/docencia/bloques/${id}`)
  },

  /** POST /api/docencia/bloques/copiar?periodo= -- trae los del ciclo anterior. */
  copiarBloquesCicloAnterior(periodo: string) {
    return api.post<{ copiados: number; desde: { codigo: string; nombre: string } }>(
      `/docencia/bloques/copiar${periodoQuery(periodo)}`
    )
  },

  crearEvaluacion(periodo: string, evaluacion: EvaluacionInput) {
    return api.post<Evaluacion>(`/docencia/evaluaciones${periodoQuery(periodo)}`, evaluacion)
  },

  actualizarEvaluacion(id: number, evaluacion: EvaluacionInput) {
    return api.put<Evaluacion>(`/docencia/evaluaciones/${id}`, evaluacion)
  },

  eliminarEvaluacion(id: number) {
    return api.delete<void>(`/docencia/evaluaciones/${id}`)
  },
}
