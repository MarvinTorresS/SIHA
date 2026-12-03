import { codigoVisible } from "@/lib/curso-area"
import { findSectionConflicts } from "@/lib/schedule/conflicts"
import type { CursoOferta, EstadoOferta, SeccionOferta } from "@/types/oferta"
import type { Seccion } from "@/types/seccion"

/**
 * Funciones puras sobre la oferta de un ciclo (sin React, sin store).
 * Las usan la tarjeta, la fila de sección y los layouts sin duplicarlas,
 * y se pueden testear sin montar componentes.
 */

export const ESTADO_LABELS: Record<EstadoOferta, string> = {
  aprobado: "Aprobado",
  cursando: "Cursando",
  elegible: "Elegible",
  bloqueado: "Bloqueado",
}

// Elegible primero (lo único accionable), bloqueado después (para saber
// qué falta), cursando y aprobado al final: ya están resueltos.
export const PRIORIDAD_ESTADO: Record<EstadoOferta, number> = {
  elegible: 0,
  bloqueado: 1,
  cursando: 2,
  aprobado: 3,
}

/** Días de la semana en el orden de la grilla, con su inicial para los
 * indicadores visuales de la fila de sección ("L K M J V S"). */
export const DIAS_SEMANA = [
  { dia: "Lunes", inicial: "L" },
  { dia: "Martes", inicial: "K" },
  { dia: "Miércoles", inicial: "M" },
  { dia: "Jueves", inicial: "J" },
  { dia: "Viernes", inicial: "V" },
  { dia: "Sábado", inicial: "S" },
] as const

/** Adapta una sección de la oferta (backend) al tipo Seccion que usa
 * useHorarioStore: el store no conoce CursoOferta, solo necesita los datos
 * planos de la sección elegida. */
export function toSeccion(curso: CursoOferta, s: SeccionOferta): Seccion {
  return {
    nrc: s.nrc,
    codigoCurso: curso.codigo,
    titulo: curso.nombre,
    seccion: s.numeroSeccion,
    creditos: Number(curso.creditos),
    capacidad: s.capacidad,
    inscritos: s.inscritos,
    disponibles: s.disponibles,
    estadoOferta: s.estadoOferta,
    profesor: s.profesor ?? "Profesor por asignar",
    horarios: s.horarios,
  }
}

/** "08:00–09:50" si todos los bloques comparten horario (lo más común:
 * "L y J de 8 a 10"); si no, cada bloque con su día. */
export function resumenHoras(horarios: SeccionOferta["horarios"]): string {
  if (horarios.length === 0) return "Horario aún no publicado"
  const rangos = new Set(horarios.map((h) => `${h.horaInicio}–${h.horaFin}`))
  if (rangos.size === 1) return [...rangos][0]
  return horarios.map((h) => `${h.dia.slice(0, 3)} ${h.horaInicio}–${h.horaFin}`).join(" · ")
}

/**
 * Banner entrega el nombre en mayúsculas y como "APELLIDOS, NOMBRE"
 * ("FERNANDEZ ALVAREZ, LUIS"). En una tarjeta, todo en mayúsculas pesa
 * visualmente más que el nombre del curso, así que se pasa a "Tipo Título"
 * conservando el orden (el estudiante lo reconoce igual que en Banner).
 */
export function formatearProfesor(nombre: string | null | undefined): string {
  if (!nombre || nombre.trim() === "") return "Profesor por asignar"
  // Solo se toca si viene TODO en mayúsculas (formato Banner); un texto ya
  // escrito a mano ("Profesor por asignar") se respeta tal cual.
  if (nombre !== nombre.toLocaleUpperCase("es")) return nombre
  return nombre
    .toLocaleLowerCase("es")
    .replace(/(^|[\s,'-])(\p{L})/gu, (_m, sep: string, letra: string) => sep + letra.toLocaleUpperCase("es"))
}

export interface Veredicto {
  /** true = encaja, false = choca, null = sin horario publicado. */
  encaja: boolean | null
  /** Etiqueta corta para la fila ("Encaja", "Choca", "Sin horario"). */
  etiqueta: string
  /** Detalle legible: "Choca con Programación I el Lun 08:00". Usa el
   * NOMBRE del curso, no el código: el estudiante reconoce "Programación I"
   * al instante; "EIF200" lo obliga a recordar qué era (reconocer > recordar). */
  detalle: string
}

/** ¿La sección encaja con lo que el estudiante ya tiene en su semana?
 * Se calcula en el cliente, al instante (ver lib/schedule/conflicts.ts). */
export function calcularVeredicto(seccion: Seccion, actuales: Seccion[]): Veredicto {
  if (seccion.horarios.length === 0) {
    return { encaja: null, etiqueta: "Sin horario", detalle: "Banner aún no publica el horario" }
  }
  // Una sección no choca con otra del MISMO curso (sería la que se
  // reemplaza al "cambiar a esta").
  const otras = actuales.filter((s) => s.codigoCurso !== seccion.codigoCurso)
  const choques = findSectionConflicts(seccion, otras)
  if (choques.length === 0) return { encaja: true, etiqueta: "Encaja", detalle: "Encaja en tu semana" }
  const c = choques[0]
  const nombre = otras.find((s) => s.nrc === c.nrc)?.titulo ?? codigoVisible(c.codigoCurso)
  return {
    encaja: false,
    etiqueta: "Choca",
    detalle: `Choca con ${nombre} el ${c.dia.slice(0, 3)} ${c.horaInicio}`,
  }
}

/** Orden de las opciones: primero las que encajan, luego las sin horario,
 * al final las que chocan; dentro de cada grupo, más cupos primero. El
 * sistema hace la comparación para que el estudiante no tenga que hacerla
 * (Ley de Tesler: la complejidad la absorbe el sistema, no la persona). */
export function ordenarPorEncaje<T extends { seccion: SeccionOferta; veredicto: Veredicto }>(opciones: T[]): T[] {
  const rango = (v: Veredicto) => (v.encaja === true ? 0 : v.encaja === null ? 1 : 2)
  return [...opciones].sort(
    (a, b) => rango(a.veredicto) - rango(b.veredicto) || b.seccion.disponibles - a.seccion.disponibles
  )
}

/** "Ofertados" (filtro por defecto): todo lo que se abre este ciclo y el
 * estudiante todavía no tiene — lo que puede matricular y lo que le pide
 * requisitos. Lo bloqueado se ve con su motivo en vez de esconderse en
 * otra pestaña: así se sabe qué se oferta y qué falta para tomarlo. */
export function esOfertado(estado: EstadoOferta): boolean {
  return estado === "elegible" || estado === "bloqueado"
}
