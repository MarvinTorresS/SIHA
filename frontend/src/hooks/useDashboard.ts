import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { usePeriodoSeleccionado } from "@/hooks/usePeriodoSeleccionado"
import { construirResumenDashboard, tareasPendientes } from "@/lib/dashboard"
import { formatearTitulo } from "@/lib/texto"
import { estudianteService } from "@/services/estudiante.service"
import { useAuthStore } from "@/store/authStore"
import { useHorarioStore } from "@/store/horarioStore"

/**
 * Fachada del Dashboard (mismo patrón que useMisCursos): junta las fuentes
 * (malla-progreso, ciclos activos, borrador de Mis Cursos) y entrega un
 * modelo listo para pintar. La página no sabe de queries ni de reglas.
 */
export function useDashboard() {
  const estudiante = useAuthStore((s) => s.estudiante)
  const seccionesEnBorrador = useHorarioStore((s) => s.seccionesManuales.length)
  const { periodos } = usePeriodoSeleccionado()

  const { data: progreso, isLoading, error } = useQuery({
    queryKey: ["malla-progreso", estudiante?.carnet],
    queryFn: () => estudianteService.obtenerMallaProgreso(estudiante!.carnet),
    enabled: !!estudiante,
  })

  const resumen = useMemo(
    () => (progreso ? construirResumenDashboard(progreso, new Set(periodos.map((p) => p.codigo))) : null),
    [progreso, periodos]
  )
  const tareas = useMemo(
    () => (resumen && progreso ? tareasPendientes(resumen, progreso.resumen.cursosAprobados, seccionesEnBorrador) : []),
    [resumen, progreso, seccionesEnBorrador]
  )

  const primerNombre = estudiante ? formatearTitulo(estudiante.nombre.trim().split(/\s+/)[0] ?? "") : ""

  return { estudiante, primerNombre, progreso, resumen, tareas, isLoading, error }
}
