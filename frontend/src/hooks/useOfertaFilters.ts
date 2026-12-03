import { useMemo, useState } from "react"
import { resolverArea } from "@/lib/curso-area"
import { esOfertado, PRIORIDAD_ESTADO } from "@/lib/oferta"
import type { CursoOferta, EstadoOferta } from "@/types/oferta"

/**
 * "ofertados" = elegibles + bloqueados (valor por defecto).
 * "todos"     = incluye matriculados y aprobados.
 * Un estado concreto = solo ese estado.
 */
export type FiltroEstado = "ofertados" | "todos" | EstadoOferta

export interface OpcionEstado {
  value: FiltroEstado
  label: string
  contar: (c: Record<EstadoOferta, number>) => number
}

/**
 * Opciones del filtro de estado, en orden de importancia (efecto de
 * posición serial: lo primero y lo último se recuerdan mejor). Primero
 * "Ofertados" —lo que se viene a ver— y al final "Todos", la salida
 * general. Ya no hay pestaña "Bloqueados": esos cursos van dentro de
 * Ofertados, detrás de los que se pueden matricular y con su motivo.
 * Compartidas con el celular.
 */
export const OPCIONES_ESTADO: OpcionEstado[] = [
  { value: "ofertados", label: "Ofertados", contar: (c) => c.elegible + c.bloqueado },
  { value: "cursando", label: "Matriculados", contar: (c) => c.cursando },
  { value: "aprobado", label: "Aprobados", contar: (c) => c.aprobado },
  { value: "todos", label: "Todos", contar: (c) => c.elegible + c.cursando + c.bloqueado + c.aprobado },
]

export interface OfertaFilters {
  busqueda: string
  setBusqueda: (v: string) => void
  filtroEstado: FiltroEstado
  setFiltroEstado: (v: FiltroEstado) => void
  filtroArea: string
  setFiltroArea: (v: string) => void
  areasDisponibles: string[]
  /** Resultado final (búsqueda + área + estado), ya ordenado. */
  cursosFiltrados: CursoOferta[]
  /** Conteo por estado DESPUÉS de búsqueda + área pero ANTES del filtro de
   * estado: así las pestañas/opciones muestran cuántos hay en cada una
   * para lo que el estudiante está buscando. */
  conteoPorEstado: Record<EstadoOferta, number>
  /** Aprobados que el filtro actual está escondiendo (para el aviso
   * "N aprobados ocultos · Mostrar"). */
  aprobadosOcultos: number
}

function coincideEstado(filtro: FiltroEstado, estado: EstadoOferta): boolean {
  if (filtro === "todos") return true
  if (filtro === "ofertados") return esOfertado(estado)
  return filtro === estado
}

/**
 * Estado y cálculo de los filtros de la oferta. Separado de la página para
 * que el layout móvil y los dos de escritorio compartan exactamente la
 * misma regla (Single Responsibility: este hook solo decide QUÉ cursos se
 * ven y en qué orden; CÓMO se dibujan lo decide cada layout).
 */
export function useOfertaFilters(data: CursoOferta[] | undefined): OfertaFilters {
  const [busqueda, setBusqueda] = useState("")
  // Efecto por defecto + Pareto: lo que el estudiante viene a hacer aquí
  // casi siempre es ver qué se oferta y agregar lo que PUEDE tomar.
  // Arrancar en "Ofertados" deja fuera matriculados y aprobados sin que
  // tenga que tocar nada; el orden (PRIORIDAD_ESTADO) pone primero lo
  // elegible y después lo bloqueado. El resto queda a un clic.
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>("ofertados")
  const [filtroArea, setFiltroArea] = useState("todas")

  const areasDisponibles = useMemo(() => {
    if (!data) return []
    return Array.from(new Set(data.map((c) => resolverArea(c.codigo).label))).sort()
  }, [data])

  // Paso 1: búsqueda + área (independientes del estado).
  const cursosBuscados = useMemo(() => {
    if (!data) return []
    const q = busqueda.trim().toLowerCase()
    return data.filter((c) => {
      if (filtroArea !== "todas" && resolverArea(c.codigo).label !== filtroArea) return false
      if (q && !c.codigo.toLowerCase().includes(q) && !c.nombre.toLowerCase().includes(q)) return false
      return true
    })
  }, [data, busqueda, filtroArea])

  const conteoPorEstado = useMemo(() => {
    const conteo: Record<EstadoOferta, number> = { elegible: 0, bloqueado: 0, cursando: 0, aprobado: 0 }
    for (const c of cursosBuscados) conteo[c.estado]++
    return conteo
  }, [cursosBuscados])

  // Paso 2: estado + orden.
  const cursosFiltrados = useMemo(
    () =>
      cursosBuscados
        .filter((c) => coincideEstado(filtroEstado, c.estado))
        .sort((a, b) => {
          const porEstado = PRIORIDAD_ESTADO[a.estado] - PRIORIDAD_ESTADO[b.estado]
          return porEstado !== 0 ? porEstado : a.codigo.localeCompare(b.codigo)
        }),
    [cursosBuscados, filtroEstado]
  )

  const aprobadosOcultos = coincideEstado(filtroEstado, "aprobado") ? 0 : conteoPorEstado.aprobado

  return {
    busqueda,
    setBusqueda,
    filtroEstado,
    setFiltroEstado,
    filtroArea,
    setFiltroArea,
    areasDisponibles,
    cursosFiltrados,
    conteoPorEstado,
    aprobadosOcultos,
  }
}
