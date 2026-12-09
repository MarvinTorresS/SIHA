import { toMinutes } from "@/lib/schedule/conflicts"
import { formatearTitulo } from "@/lib/texto"
import type {
  BloqueInput,
  BloquePersonal,
  CalendarioCiclo,
  DiaSemana,
  Evaluacion,
  EvaluacionInput,
  TipoBloque,
  TipoEvaluacion,
} from "@/types/docencia"
import type { CursoMatriculadoItem, Seccion } from "@/types/seccion"

/**
 * Reglas puras de "Mis secciones" (sin React): se pueden probar solas y
 * la página solo las llama.
 */

// ---------------------------------------------------------------------------
// Resumen y tarjetas de secciones
// ---------------------------------------------------------------------------

export interface ResumenDocencia {
  secciones: number
  /** Suma de inscritos según la última corrida del ETL (dato de Banner). */
  inscritos: number
  /** Horas de clase por semana, con un decimal (ej. 7.5). */
  horasSemana: number
  /** Secciones sin bloques: Banner todavía no publicó su horario. */
  sinHorario: number
}

export function resumenDocencia(secciones: Seccion[]): ResumenDocencia {
  const minutos = secciones
    .flatMap((s) => s.horarios)
    .reduce((total, b) => total + (toMinutes(b.horaFin) - toMinutes(b.horaInicio)), 0)
  return {
    secciones: secciones.length,
    inscritos: secciones.reduce((total, s) => total + s.inscritos, 0),
    horasSemana: Math.round((minutos / 60) * 10) / 10,
    sinHorario: secciones.filter((s) => s.horarios.length === 0).length,
  }
}

/**
 * Sección → tarjeta de la lista. Para el profesor lo útil no es "con
 * quién" (es él) sino el grupo y cuántos estudiantes tiene: va en `nota`.
 * Si se le pasa la próxima evaluación de la sección, se suma a la nota:
 * la tarjeta responde "¿qué se viene en este curso?" sin ir a otra pestaña.
 */
export function aTarjetaDocencia(s: Seccion, proxima?: string | null): CursoMatriculadoItem {
  const grupo = s.seccion ? `Grupo ${s.seccion}` : null
  const cupo = s.capacidad > 0 ? `${s.inscritos} de ${s.capacidad} inscritos` : `${s.inscritos} inscritos`
  return {
    nrc: s.nrc,
    codigoCurso: s.codigoCurso,
    titulo: s.titulo,
    creditos: s.creditos,
    horarios: s.horarios,
    profesor: null,
    nota: [grupo, cupo, proxima ? `Próxima: ${proxima}` : null].filter(Boolean).join(" · "),
  }
}

// ---------------------------------------------------------------------------
// Catálogos (etiquetas en un solo lugar: formulario, grilla y listas)
// ---------------------------------------------------------------------------

export const DIAS: DiaSemana[] = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"]
export const DIA_CORTO: Record<DiaSemana, string> = {
  Lunes: "Lun",
  Martes: "Mar",
  Miércoles: "Mié",
  Jueves: "Jue",
  Viernes: "Vie",
  Sábado: "Sáb",
}

/**
 * Tipos de bloque propio. `visible` es el valor POR DEFECTO del interruptor
 * "Visible para tus estudiantes" (efecto por defecto): una consulta existe
 * para que los estudiantes la vean; una reunión de área, no.
 */
export const TIPOS_BLOQUE: { id: TipoBloque; label: string; visible: boolean }[] = [
  { id: "consulta", label: "Consulta", visible: true },
  { id: "reunion", label: "Reunión", visible: false },
  { id: "investigacion", label: "Investigación", visible: false },
  { id: "extension", label: "Extensión", visible: false },
  { id: "otro", label: "Otro", visible: false },
]

export const TIPOS_EVALUACION: { id: TipoEvaluacion; label: string }[] = [
  { id: "quiz", label: "Quiz" },
  { id: "parcial", label: "Parcial" },
  { id: "final", label: "Final" },
  { id: "entrega", label: "Entrega" },
  { id: "exposicion", label: "Exposición" },
  { id: "otro", label: "Otra" },
]

export const etiquetaBloque = (tipo: TipoBloque) => TIPOS_BLOQUE.find((t) => t.id === tipo)?.label ?? "Otro"
export const etiquetaEvaluacion = (tipo: TipoEvaluacion) =>
  TIPOS_EVALUACION.find((t) => t.id === tipo)?.label ?? "Evaluación"

/** Horas del selector Desde/Hasta: cada 30 min entre 06:00 y 22:00 (igual que la API). */
export const HORAS_SELECT: string[] = Array.from({ length: (22 - 6) * 2 + 1 }, (_, i) => {
  const minutos = 6 * 60 + i * 30
  return `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`
})

const aHora = (minutos: number) =>
  `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`

// ---------------------------------------------------------------------------
// Semanas del ciclo
// ---------------------------------------------------------------------------

const DIA_MS = 24 * 60 * 60 * 1000

/** "2027-01-11" -> Date a medianoche UTC (las fechas de Banner no tienen hora). */
const fechaUTC = (iso: string) => new Date(`${iso}T00:00:00Z`)

/** Hoy como fecha calendario (sin hora), en la zona del navegador. */
const hoyUTC = (ahora: Date) => Date.UTC(ahora.getFullYear(), ahora.getMonth(), ahora.getDate())

export type MomentoCiclo = "sin-fechas" | "antes" | "durante" | "despues"

/**
 * ¿En qué semana del ciclo estamos hoy? `semana` es null si Banner no
 * trae fechas o si hoy cae fuera del ciclo.
 */
export function semanaDeHoy(cal: CalendarioCiclo, ahora: Date = new Date()): { semana: number | null; momento: MomentoCiclo } {
  if (!cal.inicio) return { semana: null, momento: "sin-fechas" }
  const dias = Math.floor((hoyUTC(ahora) - fechaUTC(cal.inicio).getTime()) / DIA_MS)
  if (dias < 0) return { semana: null, momento: "antes" }
  const semana = Math.floor(dias / 7) + 1
  if (semana > cal.semanas) return { semana: null, momento: "despues" }
  return { semana, momento: "durante" }
}

/**
 * Semana que se muestra al abrir la pantalla (efecto por defecto): la de
 * hoy durante el ciclo; la primera antes de que empiece; la última cuando
 * ya terminó. Nadie tiene que buscar "dónde estoy".
 */
export function semanaInicial(cal: CalendarioCiclo, ahora: Date = new Date()): number {
  const { semana, momento } = semanaDeHoy(cal, ahora)
  if (semana !== null) return semana
  return momento === "despues" ? cal.semanas : 1
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"]

/** Date (UTC) -> "8 feb". */
export const fechaCorta = (d: Date) => `${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`

/** Fecha de cada día de una semana del ciclo, o null si no hay calendario. */
export function fechasDeSemana(cal: CalendarioCiclo, semana: number): Record<DiaSemana, Date> | null {
  if (!cal.inicio) return null
  const lunes = fechaUTC(cal.inicio).getTime() + (semana - 1) * 7 * DIA_MS
  return Object.fromEntries(DIAS.map((dia, i) => [dia, new Date(lunes + i * DIA_MS)])) as Record<DiaSemana, Date>
}

/** "11 – 16 ene" / "29 mar – 3 abr" para el encabezado de la semana. */
export function rangoDeSemana(cal: CalendarioCiclo, semana: number): string | null {
  const f = fechasDeSemana(cal, semana)
  if (!f) return null
  const a = f.Lunes
  const b = f.Sábado
  return a.getUTCMonth() === b.getUTCMonth()
    ? `${a.getUTCDate()} – ${fechaCorta(b)}`
    : `${fechaCorta(a)} – ${fechaCorta(b)}`
}

/** "Semana 4 · mié 3 feb" (o "Semana 4 · miércoles" sin calendario). */
export function cuandoEvaluacion(cal: CalendarioCiclo, e: Pick<Evaluacion, "semana" | "dia">): string {
  const f = fechasDeSemana(cal, e.semana)
  const dia = f ? `${DIA_CORTO[e.dia].toLowerCase()} ${fechaCorta(f[e.dia])}` : e.dia.toLowerCase()
  return `Semana ${e.semana} · ${dia}`
}

// ---------------------------------------------------------------------------
// Evaluaciones
// ---------------------------------------------------------------------------

/** Nombre visible: el título si lo tiene; si no, el tipo ("Parcial"). */
export const nombreEvaluacion = (e: Pick<Evaluacion, "titulo" | "tipo">) => e.titulo || etiquetaEvaluacion(e.tipo)

const indiceDia = (dia: string) => DIAS.indexOf(dia as DiaSemana)

export const ordenarEvaluaciones = (a: Pick<Evaluacion, "semana" | "dia">, b: Pick<Evaluacion, "semana" | "dia">) =>
  a.semana - b.semana || indiceDia(a.dia) - indiceDia(b.dia)

/** Cuántas evaluaciones hay en cada semana (para los puntos de la barra). */
export function evaluacionesPorSemana(evaluaciones: Pick<Evaluacion, "semana">[]): Map<number, number> {
  const m = new Map<number, number>()
  for (const e of evaluaciones) m.set(e.semana, (m.get(e.semana) ?? 0) + 1)
  return m
}

/**
 * Divide en próximas y pasadas respecto a la semana de hoy. Sin "hoy"
 * (ciclo futuro o sin fechas) todas son próximas; con el ciclo terminado,
 * todas pasadas.
 */
export function separarEvaluaciones(
  evaluaciones: Evaluacion[],
  hoy: { semana: number | null; momento: MomentoCiclo }
): { proximas: Evaluacion[]; pasadas: Evaluacion[] } {
  const orden = [...evaluaciones].sort(ordenarEvaluaciones)
  if (hoy.momento === "despues") return { proximas: [], pasadas: orden }
  if (hoy.semana === null) return { proximas: orden, pasadas: [] }
  return {
    proximas: orden.filter((e) => e.semana >= hoy.semana!),
    pasadas: orden.filter((e) => e.semana < hoy.semana!),
  }
}

// ---------------------------------------------------------------------------
// Bloques propios
// ---------------------------------------------------------------------------

export function horasDeBloques(bloques: Pick<BloquePersonal, "horaInicio" | "horaFin">[]): number {
  const minutos = bloques.reduce((t, b) => t + toMinutes(b.horaFin) - toMinutes(b.horaInicio), 0)
  return Math.round((minutos / 60) * 10) / 10
}

export const ordenarBloques = (a: BloquePersonal, b: BloquePersonal) =>
  indiceDia(a.dia) - indiceDia(b.dia) || toMinutes(a.horaInicio) - toMinutes(b.horaInicio)

/** "Miércoles 10:00–12:00" */
export const cuandoBloque = (b: Pick<BloquePersonal, "dia" | "horaInicio" | "horaFin">) => `${b.dia} ${b.horaInicio}–${b.horaFin}`

/** "Oficina 21" / "Virtual" / "Lugar sin definir". */
export const dondeBloque = (b: Pick<BloquePersonal, "modalidad" | "lugar">) =>
  b.modalidad === "virtual" ? "Virtual" : b.lugar || "Lugar sin definir"

const seCruzan = (dia: string, ini: string, fin: string, otroDia: string, otroIni: string, otroFin: string) =>
  dia === otroDia && toMinutes(ini) < toMinutes(otroFin) && toMinutes(otroIni) < toMinutes(fin)

/**
 * Con qué choca un bloque: clases (Banner) y otros bloques propios. Es un
 * AVISO, no un bloqueo: puede ser a propósito (consulta en el laboratorio
 * después de clase).
 */
export function choquesDeBloque(
  b: Pick<BloquePersonal, "dia" | "horaInicio" | "horaFin"> & { id?: number },
  secciones: Seccion[],
  propios: BloquePersonal[]
): string[] {
  const clases = secciones.flatMap((s) =>
    s.horarios
      .filter((h) => seCruzan(b.dia, b.horaInicio, b.horaFin, h.dia, h.horaInicio, h.horaFin))
      .map((h) => `${formatearTitulo(s.titulo)} (${h.horaInicio}–${h.horaFin})`)
  )
  const otros = propios
    .filter((p) => p.id !== b.id && seCruzan(b.dia, b.horaInicio, b.horaFin, p.dia, p.horaInicio, p.horaFin))
    .map((p) => `tu ${etiquetaBloque(p.tipo).toLowerCase()} (${p.horaInicio}–${p.horaFin})`)
  return [...clases, ...otros]
}

// ---------------------------------------------------------------------------
// Valores por defecto de los formularios (Tesler + efecto por defecto: el
// profesor abre el formulario y ya está casi listo para guardar)
// ---------------------------------------------------------------------------

/**
 * Bloque nuevo: consulta visible de 1 h, el día/hora tocados en la grilla,
 * para el grupo indicado (la consulta es de UN grupo; ver V15).
 */
export function bloqueNuevo(dia: DiaSemana = "Martes", horaInicio = "10:00", nrc: string | null = null): BloqueInput {
  const fin = Math.min(toMinutes(horaInicio) + 60, 22 * 60)
  return {
    nrc,
    tipo: "consulta",
    dia,
    horaInicio,
    horaFin: aHora(fin),
    modalidad: "presencial",
    lugar: "",
    enlace: "",
    nota: "",
    visible: true,
  }
}

/**
 * Lo que se manda a la API: un bloque privado no es de ningún grupo (el
 * selector de grupo ni se muestra). Si el profesor lo vuelve a hacer
 * visible, elige el grupo otra vez.
 */
export const normalizarBloque = (b: BloqueInput): BloqueInput => (b.visible ? b : { ...b, nrc: null })

/** "Programación II · Grupo 96", o "Todos tus grupos" si el bloque no tiene grupo. */
export function grupoDeBloque(nrc: string | null, secciones: Seccion[]): string {
  if (nrc === null) return "Todos tus grupos"
  const s = secciones.find((x) => x.nrc === nrc)
  return s ? `${formatearTitulo(s.titulo)} · Grupo ${s.seccion}` : `NRC ${nrc}`
}

/**
 * Primer día de la semana en que la sección tiene clase (o lunes). Con
 * `desde` (ej. hoy, si se mira la semana actual) prefiere un día que
 * todavía no pasó: proponer el lunes cuando ya es martes no sirve.
 */
export function primerDiaDeClase(s: Seccion | undefined, desde: DiaSemana | null = null): DiaSemana {
  const dias = (s?.horarios ?? [])
    .map((h) => h.dia)
    .filter((d): d is DiaSemana => DIAS.includes(d as DiaSemana))
    .sort((a, b) => indiceDia(a) - indiceDia(b))
  const minimo = desde ? indiceDia(desde) : 0
  return dias.find((d) => indiceDia(d) >= minimo) ?? dias[0] ?? "Lunes"
}

/**
 * Evaluación nueva: quiz visible, en la semana que se está mirando, de la
 * primera sección, el día que esa sección tiene clase (que es cuando se
 * suele evaluar).
 */
export function evaluacionNueva(
  secciones: Seccion[],
  semana: number,
  dia?: DiaSemana,
  desde: DiaSemana | null = null
): EvaluacionInput {
  const seccion = dia ? (secciones.find((s) => s.horarios.some((h) => h.dia === dia)) ?? secciones[0]) : secciones[0]
  return {
    nrc: seccion?.nrc ?? "",
    tipo: "quiz",
    semana,
    dia: dia ?? primerDiaDeClase(seccion, desde),
    titulo: "",
    visible: true,
  }
}
