import { CalendarioSemanalGrid } from "@/components/shared/CalendarioSemanalGrid"
import { useDraftSchedule } from "@/hooks/useDraftSchedule"

/**
 * Wrapper de Mis Cursos (desktop, ≥xl) sobre el grid compartido. Toda la
 * lógica de borrador + vista previa + choques vive en useDraftSchedule,
 * la misma que usa la semana compacta de mobile: este componente solo
 * pasa el resultado ya resuelto a CalendarioSemanalGrid (que no conoce
 * el store, ver ese archivo).
 */
export function CalendarioSemanal() {
  const { displaySections, conflictsByNrc, previewNrc } = useDraftSchedule()

  return (
    <CalendarioSemanalGrid
      secciones={displaySections}
      conflictoPorNrc={conflictsByNrc}
      previewNrc={previewNrc}
    />
  )
}
