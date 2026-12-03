import { nombrePeriodoSiDistinto } from "@/lib/periodo"
import { porcentajeDeAvance } from "@/lib/malla"
import { aClasesSemanales, ordenarPorPrimerBloque, type ClaseSemanal } from "@/lib/schedule/proximaClase"
import type { PeriodoRef } from "@/types/periodo"
import type { CursoMatriculadoItem } from "@/types/seccion"
import type { CursoConProgreso, MallaProgresoResponse } from "@/types/estudiante"

/**
 * Todo lo que el Dashboard muestra, calculado de una vez desde la respuesta
 * de malla-progreso. Función pura (sin React): la página solo pinta, y esta
 * lógica se puede probar sola. Las reglas son LAS MISMAS que tenía la
 * página antes; solo se movieron aquí.
 */
export interface ResumenDashboard {
  periodoActual: PeriodoRef
  /** Cursos del ciclo en curso, en el orden de la semana. */
  cursosCicloActual: CursoMatriculadoItem[]
  /** Matriculados en otro ciclo abierto (ej. el verano). No suman créditos. */
  cursosOtrosCiclos: CursoMatriculadoItem[]
  creditosCicloActual: number
  /** Bloques del ciclo en curso, para "Próxima clase". */
  clases: ClaseSemanal[]
  /** Ciclos ya cerrados con cursos todavía en "cursando". */
  ciclosTerminados: PeriodoRef[]
  porcentaje: number
  semestresCompletados: number
  semestresTotales: number
}

// GEN{n}_{sigla} ("Estudios Generales I/II/III/IV") es un slot genérico
// de la malla que la API autocompleta con el estado del curso real de
// generales (ej. EGA121) que lo cubre -- ver getMallaProgreso. Un slot
// en "cursando" SIEMPRE es ese autocompletado (nunca se matricula un
// NRC real contra un código GEN*, no existe en Banner), así que
// mostrarlo además del curso real sería la misma matrícula duplicada.
// "sin_seccion" sí se deja: el slot todavía no está cubierto.
const esSlotGeneralCubierto = (c: CursoConProgreso) => /^GEN\d+_/.test(c.codigo) && c.estado === "cursando"

/** CursoConProgreso → la tarjeta compartida con Mi Horario. */
function aTarjeta(c: CursoConProgreso, otroPeriodo: string | null): CursoMatriculadoItem {
  return {
    nrc: c.seccion?.nrc ?? "",
    codigoCurso: c.codigo,
    titulo: c.nombre,
    creditos: Number(c.creditos),
    horarios: c.seccion?.horarios ?? [],
    profesor: c.seccion?.profesor ?? null,
    sinSeccion: c.estado === "sin_seccion",
    nota: otroPeriodo ? `Matriculado en ${otroPeriodo}` : null,
  }
}

export function construirResumenDashboard(
  progreso: MallaProgresoResponse,
  /** Códigos de los ciclos activos (GET /periodos). Vacío = aún cargando. */
  codigosActivos: ReadonlySet<string>
): ResumenDashboard {
  const todos = progreso.semestres.flatMap((s) => s.cursos)
  const codigoPredeterminado = progreso.periodoPredeterminado.codigo

  const matriculados = todos.filter(
    (c) => (c.estado === "cursando" || c.estado === "sin_seccion") && !esSlotGeneralCubierto(c)
  )
  // Ciclos inactivos donde quedan cursos "cursando": el estudiante tiene
  // que marcar en la Malla cuáles aprobó. Sin la lista de activos todavía
  // no se puede saber, así que no se avisa nada (evita un falso aviso).
  const terminados = new Map<string, PeriodoRef>()
  if (codigosActivos.size > 0) {
    for (const c of todos) {
      if (c.estado === "cursando" && c.periodoCursando && !codigosActivos.has(c.periodoCursando.codigo)) {
        terminados.set(c.periodoCursando.codigo, c.periodoCursando)
      }
    }
  }

  // Con varios ciclos abiertos, un curso puede estar matriculado en un
  // ciclo futuro: se lista aparte, marcado con su ciclo, y no cuenta en
  // los créditos de este ciclo. Los de ciclos YA TERMINADOS no se listan
  // como "matriculados": su lugar es la tarea "marcá lo que aprobaste".
  const actuales: CursoConProgreso[] = []
  const otros: CursoMatriculadoItem[] = []
  for (const c of matriculados) {
    if (c.periodoCursando && terminados.has(c.periodoCursando.codigo)) continue
    const otro = nombrePeriodoSiDistinto(c.periodoCursando, codigoPredeterminado)
    if (otro === null) actuales.push(c)
    else otros.push(aTarjeta(c, otro))
  }
  const cursosCicloActual = ordenarPorPrimerBloque(actuales.map((c) => aTarjeta(c, null)))

  return {
    periodoActual: progreso.periodoPredeterminado,
    cursosCicloActual,
    cursosOtrosCiclos: otros,
    creditosCicloActual: cursosCicloActual.reduce((sum, c) => sum + c.creditos, 0),
    clases: aClasesSemanales(cursosCicloActual),
    ciclosTerminados: [...terminados.values()],
    porcentaje: porcentajeDeAvance(progreso.resumen.creditosAprobados, progreso.resumen.creditosTotalesCarrera),
    semestresCompletados: progreso.semestres.filter(
      (s) => s.cursos.length > 0 && s.cursos.every((c) => c.estado === "aprobado")
    ).length,
    semestresTotales: progreso.semestres.length,
  }
}

/** Una tarea pendiente del estudiante. El componente decide el ícono por
 * tipo: aquí solo hay datos. */
export type TareaPendiente =
  | { tipo: "ciclo-terminado"; id: string; periodo: PeriodoRef }
  | { tipo: "sin-aprobados"; id: string }
  | { tipo: "borrador"; id: string; secciones: number }

export function tareasPendientes(
  resumen: ResumenDashboard,
  cursosAprobados: number,
  seccionesEnBorrador: number
): TareaPendiente[] {
  const tareas: TareaPendiente[] = resumen.ciclosTerminados.map((periodo) => ({
    tipo: "ciclo-terminado",
    id: `ciclo-${periodo.codigo}`,
    periodo,
  }))
  // Paradoja del usuario activo: quien entra por primera vez no lee
  // manuales; el primer paso se le pone aquí, y desaparece solo.
  if (cursosAprobados === 0 && tareas.length === 0) tareas.push({ tipo: "sin-aprobados", id: "sin-aprobados" })
  if (seccionesEnBorrador > 0) tareas.push({ tipo: "borrador", id: "borrador", secciones: seccionesEnBorrador })
  return tareas
}
