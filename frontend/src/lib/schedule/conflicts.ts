import type { BloqueHorario, Seccion } from "@/types/seccion"

/**
 * Detección de choques de horario en el cliente, como funciones PURAS (sin
 * React, sin stores, sin red). Existe para dar una respuesta instantánea
 * mientras el estudiante compara secciones ("¿esta encaja?"), antes de
 * agregar nada al borrador.
 *
 * No reemplaza a POST /api/horarios/validar: el backend sigue siendo la
 * fuente de verdad del borrador real. Esto solo evalúa hipótesis
 * ("¿y si agrego la Sec 02?") sin hacer una petición por cada toque.
 */

/** Choque de una sección candidata contra otra que ya está en el horario. */
export interface SectionConflict {
  /** Curso con el que choca la candidata. */
  codigoCurso: string
  nrc: string
  dia: string
  /** Hora en la que empieza el solapamiento (para mostrar "Lun 9:00"). */
  horaInicio: string
}

/** "08:30" -> 510 (minutos desde la medianoche). */
export function toMinutes(hora: string): number {
  const [h, m] = hora.split(":").map(Number)
  return h * 60 + m
}

/**
 * Dos bloques se solapan si son el mismo día y sus intervalos se cruzan.
 * Comparación estricta: una clase que termina 10:00 y otra que empieza
 * 10:00 NO chocan (se pueden tomar seguidas).
 */
export function blocksOverlap(a: BloqueHorario, b: BloqueHorario): boolean {
  return (
    a.dia === b.dia &&
    toMinutes(a.horaInicio) < toMinutes(b.horaFin) &&
    toMinutes(b.horaInicio) < toMinutes(a.horaFin)
  )
}

/**
 * Choques de `candidate` contra las secciones de `current`.
 *
 * Ignora las secciones del MISMO curso: elegir otra sección de un curso
 * que ya está en el borrador la reemplaza, no se suma, así que nunca
 * "choca consigo mismo".
 */
export function findSectionConflicts(candidate: Seccion, current: Seccion[]): SectionConflict[] {
  const conflicts: SectionConflict[] = []
  for (const other of current) {
    if (other.codigoCurso === candidate.codigoCurso) continue
    for (const a of candidate.horarios) {
      for (const b of other.horarios) {
        if (!blocksOverlap(a, b)) continue
        const inicio = toMinutes(a.horaInicio) >= toMinutes(b.horaInicio) ? a.horaInicio : b.horaInicio
        conflicts.push({ codigoCurso: other.codigoCurso, nrc: other.nrc, dia: a.dia, horaInicio: inicio })
      }
    }
  }
  return conflicts
}

/**
 * NRCs que chocan con algún otro curso dentro de una misma lista. Lo usa
 * la exportación a PNG, que trabaja sobre una lista cerrada de secciones
 * sin pasar por el store ni por el backend.
 */
export function conflictingNrcs(sections: Seccion[]): Set<string> {
  const result = new Set<string>()
  sections.forEach((section, i) => {
    const others = sections.slice(i + 1)
    for (const conflict of findSectionConflicts(section, others)) {
      result.add(section.nrc)
      result.add(conflict.nrc)
    }
  })
  return result
}
