import type { CursoConProgreso, EstadoCursoProgreso, SemestreProgreso } from "@/types/estudiante"

/**
 * Reglas puras de la Malla (sin React, sin store). Antes vivían repartidas
 * dentro de CursoCard en MallaPage.tsx; juntas aquí las usan la tarjeta,
 * la sección de ciclo y el hook de aprobados, y se pueden testear solas.
 */

/** Porcentaje de la carrera según créditos (0 si la malla no trae total).
 * Lo usan la Malla y el Dashboard: un solo cálculo, el mismo número. */
export function porcentajeDeAvance(creditosAprobados: number, creditosTotales: number): number {
  return creditosTotales > 0 ? Math.round((creditosAprobados / creditosTotales) * 100) : 0
}

/** Catálogos (no son ciclos reales): "General" lista TODAS las Estudios
 * Generales y "Opt" todas las electivas. Ni cuentan en el avance ni tiene
 * sentido "marcarlos completos": se marca solo lo que se aprobó. */
export function esCicloCatalogo(cicloId: string): boolean {
  return cicloId === "General" || cicloId === "Opt"
}

/** Slot genérico GEN{n}/OPT{n} dentro de un ciclo real: en vez de un
 * check directo, hay que elegir CUÁL curso real lo cubre (Sheet). */
export function esSlotConSelector(curso: CursoConProgreso): boolean {
  const esSlotOptativo = curso.esOptativo && curso.cicloId !== "Opt"
  return /^GEN\d+_/.test(curso.codigo) || esSlotOptativo
}

/**
 * Qué pasa al tocar "Marcar aprobado" en este curso. Único punto de
 * decisión (antes repetido en el check, el click de card y el modo edición):
 * - "abrir-selector": slot sin resolver → Sheet "¿cuál curso aprobaste?".
 * - "desasignar-slot": slot resuelto con curso real → se desvincula por
 *   id_slot_malla (DELETE /historial/:codigo no encontraría la fila).
 * - "toggle": cualquier otro curso (incluye slots legacy ya aprobados).
 */
export type AccionAprobado = "toggle" | "abrir-selector" | "desasignar-slot"

export function accionAprobado(curso: CursoConProgreso): AccionAprobado {
  if (!esSlotConSelector(curso)) return "toggle"
  const resuelto = curso.cursoRealCodigo !== null || curso.estado === "aprobado" || curso.estado === "cursando"
  if (!resuelto) return "abrir-selector"
  if (curso.cursoRealCodigo !== null) return "desasignar-slot"
  return "toggle"
}

/** Conteo por estado SIN los catálogos (mismo criterio que el backend en
 * resumen.cursosTotales: contarlos duplicaría la misma matrícula). */
export function contarPorEstado(cursos: CursoConProgreso[]): Record<EstadoCursoProgreso, number> {
  const conteo: Record<EstadoCursoProgreso, number> = { aprobado: 0, cursando: 0, pendiente: 0, sin_seccion: 0 }
  for (const curso of cursos) {
    if (esCicloCatalogo(curso.cicloId)) continue
    conteo[curso.estado]++
  }
  return conteo
}

export interface ProgresoCiclo {
  aprobados: number
  total: number
  /** Todos aprobados (nunca true en un catálogo). */
  completo: boolean
  /** Cursos que "Marcar ciclo completo" puede marcar de un solo golpe. */
  marcables: CursoConProgreso[]
  /** Slots sin resolver: necesitan que el estudiante elija el curso real. */
  requierenSelector: number
  /** Nombres de esos slots (ej. "Estudios Generales II"), para mensajes. */
  nombresSelector: string[]
}

export function progresoCiclo(semestre: SemestreProgreso): ProgresoCiclo {
  const catalogo = esCicloCatalogo(semestre.cicloId)
  const pendientes = semestre.cursos.filter((c) => c.estado !== "aprobado")
  const aprobados = semestre.cursos.length - pendientes.length
  const conSelector = pendientes.filter((c) => accionAprobado(c) === "abrir-selector")
  return {
    aprobados,
    total: semestre.cursos.length,
    completo: !catalogo && semestre.cursos.length > 0 && pendientes.length === 0,
    marcables: catalogo ? [] : pendientes.filter((c) => accionAprobado(c) === "toggle"),
    requierenSelector: catalogo ? 0 : conSelector.length,
    nombresSelector: catalogo ? [] : conSelector.map((c) => c.nombre),
  }
}
