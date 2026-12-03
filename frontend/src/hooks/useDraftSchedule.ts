import { useMemo } from "react"
import { useHorarioStore } from "@/store/horarioStore"
import type { ConflictoNrc } from "@/components/shared/CalendarioSemanalGrid"
import { findSectionConflicts, type SectionConflict } from "@/lib/schedule/conflicts"
import type { Seccion } from "@/types/seccion"

export interface DraftSchedule {
  /** Solo el borrador real (fijas "cursando" + manuales): lo que se
   * confirma, lo que cuenta créditos y lo que se exporta a PNG. */
  draftSections: Seccion[]
  /** Lo que se DIBUJA: el borrador con la vista previa aplicada. Si la
   * vista previa es otra sección de un curso que ya está en el borrador,
   * la reemplaza (muestra el resultado de "cambiar a esta"), no se suma. */
  displaySections: Seccion[]
  /** NRC de la sección en vista previa, o null si no hay ninguna (o si ya
   * es la misma sección que está en el borrador: no hay nada que previsualizar). */
  previewNrc: string | null
  /** Choques por NRC para pintar en ámbar: los del backend (borrador real)
   * más los de la vista previa, calculados en el cliente. */
  conflictsByNrc: Map<string, ConflictoNrc[]>
  /** Choques de la vista previa contra el borrador ([] si no hay vista previa). */
  previewConflicts: SectionConflict[]
}

/**
 * Une en un solo lugar el estado de "Mis Cursos" que necesitan las dos
 * vistas de semana (compacta en mobile, grande en desktop). Así ninguna
 * de las dos repite la lógica de vista previa + choques, y ambas muestran
 * exactamente lo mismo (single source of truth).
 */
export function useDraftSchedule(): DraftSchedule {
  const seccionesFijas = useHorarioStore((s) => s.seccionesFijas)
  const seccionesManuales = useHorarioStore((s) => s.seccionesManuales)
  const conflictos = useHorarioStore((s) => s.conflictos)
  const previewSection = useHorarioStore((s) => s.previewSection)

  return useMemo(() => {
    const draftSections = [...seccionesFijas.values(), ...seccionesManuales]

    const preview =
      previewSection && !draftSections.some((s) => s.nrc === previewSection.nrc)
        ? previewSection
        : null

    // Sección del mismo curso que la vista previa reemplazaría.
    const hiddenNrcs = new Set(
      preview
        ? draftSections.filter((s) => s.codigoCurso === preview.codigoCurso).map((s) => s.nrc)
        : []
    )
    const displaySections = draftSections
      .filter((s) => !hiddenNrcs.has(s.nrc))
      .concat(preview ? [preview] : [])

    const conflictsByNrc = new Map<string, ConflictoNrc[]>()
    const add = (nrc: string, conCurso: string, conNrc: string) => {
      const list = conflictsByNrc.get(nrc) ?? []
      // Dos secciones pueden chocar en varios bloques (ej. Lun y Jue): se
      // registra el par una sola vez para no repetir "vs EIF207, EIF207".
      if (list.some((c) => c.conNrc === conNrc)) return
      list.push({ conCurso, conNrc })
      conflictsByNrc.set(nrc, list)
    }
    // Conflictos del backend: en ambas direcciones (afectan a los dos
    // bloques), salvo los de una sección que la vista previa está ocultando.
    for (const c of conflictos) {
      if (hiddenNrcs.has(c.seccionA.nrc) || hiddenNrcs.has(c.seccionB.nrc)) continue
      add(c.seccionA.nrc, c.seccionB.codigoCurso, c.seccionB.nrc)
      add(c.seccionB.nrc, c.seccionA.codigoCurso, c.seccionA.nrc)
    }

    const previewConflicts = preview
      ? findSectionConflicts(preview, draftSections.filter((s) => !hiddenNrcs.has(s.nrc)))
      : []
    for (const c of previewConflicts) {
      add(preview!.nrc, c.codigoCurso, c.nrc)
      add(c.nrc, preview!.codigoCurso, preview!.nrc)
    }

    return {
      draftSections,
      displaySections,
      previewNrc: preview?.nrc ?? null,
      conflictsByNrc,
      previewConflicts,
    }
  }, [seccionesFijas, seccionesManuales, conflictos, previewSection])
}
