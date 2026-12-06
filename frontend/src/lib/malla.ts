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
 * - "abrir-selector": slot vacío → Sheet "¿cuál curso aprobaste?".
 * - "aprobar-real": slot ocupado por un curso que se está CURSANDO (lo
 *   llenó la matrícula) → se aprueba ese curso real.
 * - "desasignar-slot": slot ocupado por un curso ya APROBADO → se
 *   desvincula por id_slot_malla (DELETE /historial/:codigo no
 *   encontraría la fila).
 * - "toggle": cualquier otro curso (incluye slots legacy marcados directo).
 *
 * Ojo con la trampa que causó el bug de "matriculé y salió aprobado":
 * "el slot tiene curso real" (ocupado) y "está aprobado" son DOS
 * preguntas distintas. Antes se usaba la primera como si fuera la
 * segunda; se cumplían juntas solo porque el único camino para llenar un
 * slot era el Sheet, que siempre guarda "aprobado". La matrícula abrió un
 * segundo camino (ocupado + cursando) y la suposición se rompió.
 */
export type AccionAprobado = "toggle" | "abrir-selector" | "aprobar-real" | "desasignar-slot"

export function accionAprobado(curso: CursoConProgreso): AccionAprobado {
  if (!esSlotConSelector(curso)) return "toggle"
  if (curso.cursoRealCodigo === null) {
    // Slot legacy con fila propia (marcado directo): se comporta como un
    // curso normal. Sin fila: hay que elegir cuál curso lo llena.
    return curso.estado === "aprobado" || curso.estado === "cursando" ? "toggle" : "abrir-selector"
  }
  return curso.estado === "aprobado" ? "desasignar-slot" : "aprobar-real"
}

/** Código sobre el que actúa la API al aprobar: el curso real que llena
 * el slot (ej. EGA118), no el placeholder (GEN1_ADM). */
export function codigoParaAprobar(curso: CursoConProgreso): string {
  return accionAprobado(curso) === "aprobar-real" ? curso.cursoRealCodigo! : curso.codigo
}

/** Al quitar un "aprobado": si el curso conserva su matrícula (sección),
 * vuelve a "cursando" en vez de borrarse -- "ya no está aprobado" de algo
 * que estoy llevando significa "lo sigo cursando", no "dalo de baja". */
export function desmarcarVuelveACursando(curso: CursoConProgreso): boolean {
  return curso.estado === "aprobado" && curso.seccion !== null
}

/** Se puede aprobar de un toque (sin elegir curso): lo que cuenta "Marcar
 * los N que faltan". Incluye generales/optativas que se están cursando. */
export function esMarcableDirecto(curso: CursoConProgreso): boolean {
  if (curso.estado === "aprobado") return false
  const accion = accionAprobado(curso)
  return accion === "toggle" || accion === "aprobar-real"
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
  /** Los slots vacíos mismos: "Marcar ciclo completo" abre el selector con ellos. */
  slotsVacios: CursoConProgreso[]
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
    marcables: catalogo ? [] : pendientes.filter(esMarcableDirecto),
    requierenSelector: catalogo ? 0 : conSelector.length,
    nombresSelector: catalogo ? [] : conSelector.map((c) => c.nombre),
    slotsVacios: catalogo ? [] : conSelector,
  }
}

/**
 * Agrupa slots vacíos por tipo (GEN / OPT), en ese orden: el selector
 * muestra UN catálogo a la vez (Generales u Optativas), así que un ciclo
 * con espacios de ambos tipos se resuelve en dos pasos. Devuelve códigos.
 */
export function agruparSlotsPorTipo(slots: CursoConProgreso[]): string[][] {
  const generales = slots.filter((s) => /^GEN\d+_/.test(s.codigo)).map((s) => s.codigo)
  const optativas = slots.filter((s) => !/^GEN\d+_/.test(s.codigo)).map((s) => s.codigo)
  return [generales, optativas].filter((grupo) => grupo.length > 0)
}
