import { toMinutes } from "./conflicts"

/**
 * "¿Qué me toca ahora / después?" — la pregunta que más se hace un
 * estudiante al abrir su horario o el inicio (Pareto). Función pura: recibe
 * los bloques y la fecha, así se puede probar con cualquier "ahora".
 */

/** Lo mínimo de una clase para calcular la próxima. Lo cumplen tanto
 * Seccion (Mi Horario) como CursoConProgreso.seccion (Dashboard). */
export interface ClaseSemanal {
  codigoCurso: string
  titulo: string
  dia: string
  horaInicio: string
  horaFin: string
  aula: string
}

export interface ProximaClase {
  clase: ClaseSemanal
  /** true = está en curso en este momento. */
  enCurso: boolean
  /** "Ahora", "Hoy", "Mañana" o el nombre del día. */
  cuando: string
  /** Minutos que faltan para que empiece (0 si ya está en curso). */
  minutosParaEmpezar: number
}

// getDay(): 0 = domingo … 6 = sábado.
export const DIAS_POR_INDICE = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"]
const MINUTOS_SEMANA = 7 * 24 * 60

/** Nombre del día de hoy en el mismo formato que usa Banner ("Jueves"). */
export function diaDeHoy(ahora: Date = new Date()): string {
  return DIAS_POR_INDICE[ahora.getDay()]
}

export function calcularProximaClase(clases: ClaseSemanal[], ahora: Date = new Date()): ProximaClase | null {
  if (clases.length === 0) return null
  const minutoActual = ahora.getDay() * 24 * 60 + ahora.getHours() * 60 + ahora.getMinutes()

  let mejor: { clase: ClaseSemanal; distancia: number; enCurso: boolean } | null = null
  for (const clase of clases) {
    const indiceDia = DIAS_POR_INDICE.indexOf(clase.dia)
    if (indiceDia === -1) continue
    const inicio = indiceDia * 24 * 60 + toMinutes(clase.horaInicio)
    const fin = indiceDia * 24 * 60 + toMinutes(clase.horaFin)
    const enCurso = minutoActual >= inicio && minutoActual < fin
    // Distancia hacia adelante, dando la vuelta a la semana si ya pasó.
    const distancia = enCurso ? 0 : (inicio - minutoActual + MINUTOS_SEMANA) % MINUTOS_SEMANA
    if (!mejor || distancia < mejor.distancia) mejor = { clase, distancia, enCurso }
  }
  if (!mejor) return null

  const diasHasta = Math.floor((ahora.getHours() * 60 + ahora.getMinutes() + mejor.distancia) / (24 * 60))
  const cuando = mejor.enCurso ? "Ahora" : diasHasta === 0 ? "Hoy" : diasHasta === 1 ? "Mañana" : mejor.clase.dia
  return { clase: mejor.clase, enCurso: mejor.enCurso, cuando, minutosParaEmpezar: mejor.distancia }
}

/** "en 25 min", "en 3 h", "" (si falta más de un día no se dice). */
export function textoFalta(minutos: number): string {
  if (minutos <= 0) return ""
  if (minutos < 60) return `en ${minutos} min`
  if (minutos < 24 * 60) return `en ${Math.round(minutos / 60)} h`
  return ""
}

const ORDEN_SEMANA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]

/** Ordena cursos como se leen en la semana: por su primer bloque (día y
 * hora). Los que no tienen horario van al final. Compartido por Mi
 * Horario y el Dashboard para que la lista salga en el mismo orden. */
export function ordenarPorPrimerBloque<T extends { horarios: { dia: string; horaInicio: string }[] }>(
  items: readonly T[]
): T[] {
  const clave = (x: T) =>
    x.horarios.length === 0
      ? Number.MAX_SAFE_INTEGER
      : Math.min(...x.horarios.map((h) => ORDEN_SEMANA.indexOf(h.dia) * 1440 + toMinutes(h.horaInicio)))
  return [...items].sort((a, b) => clave(a) - clave(b))
}

/** Aplana cursos con horario a la lista de bloques que usa
 * calcularProximaClase. */
export function aClasesSemanales(
  items: readonly { codigoCurso: string; titulo: string; horarios: Omit<ClaseSemanal, "codigoCurso" | "titulo">[] }[]
): ClaseSemanal[] {
  return items.flatMap((s) => s.horarios.map((h) => ({ codigoCurso: s.codigoCurso, titulo: s.titulo, ...h })))
}
