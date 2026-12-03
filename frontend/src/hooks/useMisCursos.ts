import { useEffect, useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useAuthStore } from "@/store/authStore"
import { useHorarioStore } from "@/store/horarioStore"
import { estudianteService } from "@/services/estudiante.service"
import { usePeriodoSeleccionado } from "@/hooks/usePeriodoSeleccionado"
import { useDraftSchedule, type DraftSchedule } from "@/hooks/useDraftSchedule"
import { useOfertaFilters, type OfertaFilters } from "@/hooks/useOfertaFilters"
import type { CursoOferta } from "@/types/oferta"
import type { Periodo } from "@/types/periodo"
import type { Seccion } from "@/types/seccion"

/**
 * Todo lo que una tarjeta de curso necesita del "contexto" de la página,
 * agrupado en un solo objeto para no pasar 5 props sueltas por cada capa
 * (página → layout → grilla → tarjeta).
 */
export interface CursoCardContext {
  onQuitarConfirmado: (codigo: string) => void
  /** Código del curso que se está quitando ahora mismo (o null). */
  codigoQuitando: string | null
  limiteGeneralesAlcanzado: boolean
  limiteOptativasAlcanzado: boolean
  periodoSeleccionado: string
}

export interface ResumenSemana {
  cursos: number
  creditos: number
  choques: number
}

export interface DescargaHorario {
  sections: Seccion[]
  fileName: string
  title: string
  subtitle: string
}

/** Lo que un layout (móvil, opción A u opción B) recibe para dibujarse.
 * Es un "view model": datos ya calculados + acciones, sin lógica nueva. */
export interface MisCursosViewModel {
  carreraNombre: string
  periodo: Periodo | undefined
  periodos: ReturnType<typeof usePeriodoSeleccionado>["periodos"]
  setPeriodo: (codigo: string) => void
  isLoadingPeriodos: boolean
  oferta: {
    data: CursoOferta[] | undefined
    isLoading: boolean
    error: unknown
  }
  filtros: OfertaFilters
  cardContext: CursoCardContext
  draft: DraftSchedule
  resumen: ResumenSemana
  descarga: DescargaHorario
  matricula: {
    /** Cantidad de secciones del borrador que todavía no se confirmaron. */
    pendientes: number
    puedeConfirmar: boolean
    confirmando: boolean
    confirmar: () => void
    errorConfirmar: unknown
    errorQuitar: unknown
    /** true justo después de confirmar en ESTE ciclo y mientras no se
     * arme un borrador nuevo: los layouts muestran el CTA "Ver mi horario". */
    recienConfirmada: boolean
  }
}

/**
 * Fachada (patrón Facade) de la pantalla Mis Cursos: junta período,
 * oferta, borrador, filtros y mutaciones en un solo punto. La página queda
 * como "contenedor" (llama a este hook y elige el layout) y cada layout
 * como componente "presentacional" que solo dibuja el view model.
 *
 * Es la misma lógica que antes vivía directo en MisCursosPage.tsx, movida
 * sin cambiar comportamiento (salvo el filtro por defecto, ver
 * useOfertaFilters).
 */
export function useMisCursos(): MisCursosViewModel {
  const estudiante = useAuthStore((s) => s.estudiante)
  const queryClient = useQueryClient()

  const setPeriodoHorario = useHorarioStore((s) => s.setPeriodo)
  const cargarSeccionesFijas = useHorarioStore((s) => s.cargarSeccionesFijas)
  const seccionesManuales = useHorarioStore((s) => s.seccionesManuales)
  const limpiarSeccionesManuales = useHorarioStore((s) => s.limpiarSeccionesManuales)
  const setPreviewSection = useHorarioStore((s) => s.setPreviewSection)
  const conflictos = useHorarioStore((s) => s.conflictos)
  const draft = useDraftSchedule()

  // La vista previa es efímera: al salir de Mis Cursos no debe quedar
  // "pegada" para la próxima visita.
  useEffect(() => () => setPreviewSection(null), [setPreviewSection])

  const {
    periodos,
    periodo,
    setPeriodo,
    isLoading: isLoadingPeriodos,
    error: errorPeriodos,
  } = usePeriodoSeleccionado()
  const codigoPeriodo = periodo?.codigo

  // Primero el período, después las fijas: el store de horario descarta
  // el borrador/fijas del ciclo anterior antes de cargar los del nuevo.
  // Este efecto va ANTES del de las fijas a propósito (mismo commit de
  // React = se ejecutan en orden de declaración).
  useEffect(() => {
    if (codigoPeriodo) setPeriodoHorario(codigoPeriodo)
  }, [codigoPeriodo, setPeriodoHorario])

  const { data, isLoading, error } = useQuery({
    queryKey: ["oferta-ciclo", estudiante?.carnet, codigoPeriodo],
    queryFn: () => estudianteService.obtenerOferta(estudiante!.carnet, codigoPeriodo!),
    enabled: !!estudiante && !!codigoPeriodo,
  })

  // Los cursos "cursando" DE ESTE PERÍODO se cargan como secciones fijas
  // del horario (no son una elección editable). Un curso cursando en otro
  // ciclo aparece en la lista, pero su sección no entra a este calendario.
  useEffect(() => {
    if (!data || !codigoPeriodo) return
    const nrcsCursando = data
      .filter((c) => c.estado === "cursando" && c.seccionActual && c.periodoCursando?.codigo === codigoPeriodo)
      .map((c) => c.seccionActual!.nrc)
    cargarSeccionesFijas(nrcsCursando)
    // cargarSeccionesFijas es estable (Zustand); solo debe repetirse
    // cuando cambian los datos de la oferta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  // Prefijo sin período: matricular o quitar un curso cambia su estado
  // ("Cursando") en la oferta de TODOS los ciclos, no solo en este.
  const invalidarOferta = () =>
    queryClient.invalidateQueries({ queryKey: ["oferta-ciclo", estudiante?.carnet] })

  // Guarda el período en que se confirmó (no un boolean): al cambiar de
  // ciclo el CTA no debe quedar mostrándose para un ciclo sin matrícula.
  const [matriculaConfirmadaEn, setMatriculaConfirmadaEn] = useState<string | null>(null)

  const confirmarMutation = useMutation({
    mutationFn: ({ nrcs, periodo }: { nrcs: string[]; periodo: string }) =>
      estudianteService.confirmarMatricula(estudiante!.carnet, nrcs, periodo),
    onSuccess: (_r, { periodo }) => {
      // El borrador ya quedó en la BD como "cursando": se limpia el local
      // para que no se cuente dos veces cuando el refetch lo traiga.
      limpiarSeccionesManuales()
      invalidarOferta()
      setMatriculaConfirmadaEn(periodo)
    },
  })

  const quitarMutation = useMutation({
    mutationFn: (codigoCurso: string) => estudianteService.quitarDelHistorial(estudiante!.carnet, codigoCurso),
    onSuccess: invalidarOferta,
  })

  // Topes de Generales (4) y Optativas (dinámico por carrera): confirmados
  // en BD + los que ya están en el borrador local. Es solo UX: el backend
  // vuelve a validar en confirmarMatricula.
  const limites = useMemo(() => {
    if (!data) return { generales: false, optativas: false }
    const enBorrador = new Set(seccionesManuales.map((s) => s.codigoCurso))
    const contar = (esDelGrupo: (c: CursoOferta) => boolean) =>
      data.filter((c) => esDelGrupo(c) && (c.estado === "aprobado" || c.estado === "cursando" || enBorrador.has(c.codigo)))
        .length
    const maximoOptativas = data.find((c) => c.esOptativa)?.maximoOptativas ?? Infinity
    return {
      generales: contar((c) => c.esGeneral) >= 4,
      optativas: contar((c) => c.esOptativa) >= maximoOptativas,
    }
  }, [data, seccionesManuales])

  const filtros = useOfertaFilters(data)

  // Resumen del borrador REAL (sin la vista previa): es lo que se confirmaría.
  const creditos = draft.draftSections.reduce((t, s) => t + s.creditos, 0)
  const resumen: ResumenSemana = {
    cursos: draft.draftSections.length,
    creditos,
    choques: conflictos.length,
  }

  return {
    carreraNombre: estudiante?.carrera.nombre ?? "",
    periodo,
    periodos,
    setPeriodo,
    isLoadingPeriodos,
    oferta: { data, isLoading: isLoading || isLoadingPeriodos, error: error ?? errorPeriodos },
    filtros,
    cardContext: {
      onQuitarConfirmado: (codigo) => quitarMutation.mutate(codigo),
      codigoQuitando: quitarMutation.isPending ? (quitarMutation.variables ?? null) : null,
      limiteGeneralesAlcanzado: limites.generales,
      limiteOptativasAlcanzado: limites.optativas,
      periodoSeleccionado: codigoPeriodo ?? "",
    },
    draft,
    resumen,
    descarga: {
      sections: draft.draftSections,
      fileName: `horario-${codigoPeriodo ?? "borrador"}.png`,
      title: `Mi horario · ${periodo?.nombre ?? ""}`,
      // Solo la carrera: cursos, créditos y horas ya van en las tarjetas de
      // métricas de la imagen (repetirlos aquí sería ruido).
      subtitle: estudiante?.carrera.nombre ?? "",
    },
    matricula: {
      pendientes: seccionesManuales.length,
      puedeConfirmar: !!codigoPeriodo && seccionesManuales.length > 0 && !confirmarMutation.isPending,
      confirmando: confirmarMutation.isPending,
      confirmar: () => {
        if (!codigoPeriodo || seccionesManuales.length === 0) return
        confirmarMutation.mutate({ nrcs: seccionesManuales.map((s) => s.nrc), periodo: codigoPeriodo })
      },
      errorConfirmar: confirmarMutation.isError ? confirmarMutation.error : null,
      errorQuitar: quitarMutation.isError ? quitarMutation.error : null,
      recienConfirmada: matriculaConfirmadaEn === codigoPeriodo && seccionesManuales.length === 0,
    },
  }
}
