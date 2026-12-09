import { useEffect, useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { CalendarClock, ClipboardList, Lock } from "lucide-react"
import { evaluacionesPorDia } from "@/components/docencia/evaluacionesPorDia"
import { SemanaNavegador } from "@/components/docencia/SemanaNavegador"
import { Header } from "@/components/layout/Header"
import { AvisosDelCurso } from "@/components/mi-horario/AvisosDelCurso"
import { MetricasHorario } from "@/components/mis-cursos/MetricasHorario"
import { WeekGrid } from "@/components/mis-cursos/WeekGrid"
import { DownloadScheduleButton } from "@/components/shared/DownloadScheduleButton"
import { CursosMatriculadosGrid } from "@/components/shared/CursosMatriculadosGrid"
import { PeriodoSelect } from "@/components/shared/PeriodoSelect"
import { ProximaClaseCard } from "@/components/shared/ProximaClase"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"
import { usePeriodoHorario } from "@/hooks/usePeriodoSeleccionado"
import { useSemanaCiclo } from "@/hooks/useSemanaCiclo"
import {
  cuandoEvaluacion,
  etiquetaEvaluacion,
  evaluacionesPorSemana,
  fechaCorta,
  fechasDeSemana,
  nombreEvaluacion,
  ordenarEvaluaciones,
  rangoDeSemana,
} from "@/lib/docencia"
import { conflictingNrcs } from "@/lib/schedule/conflicts"
import { aClasesSemanales, diaDeHoy, ordenarPorPrimerBloque } from "@/lib/schedule/proximaClase"
import { formatearTitulo } from "@/lib/texto"
import { ApiError } from "@/services/api"
import { miHorarioService } from "@/services/mi-horario.service"
import { useAuthStore } from "@/store/authStore"
import { useResaltadoStore } from "@/store/resaltadoStore"
import type { CalendarioCiclo, EvaluacionPublica } from "@/types/docencia"
import type { CursoMatriculadoItem } from "@/types/seccion"

const CALENDARIO_VACIO: CalendarioCiclo = { inicio: null, semanas: 16 }

/**
 * Mi Horario — consulta (solo lectura) de las secciones "cursando" del
 * ciclo elegido. Misma funcionalidad que antes; cambia la presentación:
 *
 *   1. Ciclo + descarga                (barra de herramientas)
 *   2. Tu próxima clase                (lo que más se busca — Pareto)
 *   3. Tu semana: métricas + grilla    (una sola región, igual a Mis Cursos)
 *   4. Tus cursos: profesor, aula, NRC (el detalle, a un vistazo abajo)
 *
 * La semana usa la MISMA grilla que Mis Cursos (WeekGrid): días a lo ancho
 * sin deslizar de lado en el celular, y "Hoy" marcado. Antes usaba otro
 * calendario (7 días con ancho mínimo, 7:00–22:00 fijo y bloques de alto
 * mínimo con todo el detalle adentro), así que la misma semana se veía
 * distinta según la pantalla.
 *
 * Semanas del ciclo y lo que publican los profesores (agenda): mismo
 * navegador de semanas que Mis secciones (similitud: profesor y estudiante
 * hablan de "la semana 4" igual). Las evaluaciones van en la fila de la
 * fecha de la grilla; la consulta del profesor, en la tarjeta de su curso.
 */
export function HorarioPage() {
  const estudiante = useAuthStore((s) => s.estudiante)
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const highlight = useResaltadoStore((s) => s.codigoCurso)
  const resaltar = useResaltadoStore((s) => s.resaltar)
  // El resaltado es efímero: no debe quedar "pegado" al salir de la pantalla.
  useEffect(() => () => resaltar(null), [resaltar])

  const { periodos, periodo, setPeriodo, isLoading: isLoadingPeriodos, error: errorPeriodos } =
    usePeriodoHorario(estudiante?.carnet)

  const { data, isLoading, error: errorSecciones } = useQuery({
    queryKey: ["secciones-cursando", estudiante?.carnet, periodo?.codigo],
    queryFn: () => miHorarioService.obtenerSeccionesCursando(estudiante!.carnet, periodo!.codigo),
    enabled: !!estudiante && !!periodo,
  })
  // Lo que publicaron sus profesores (evaluaciones y consulta visibles).
  const { data: agenda } = useQuery({
    queryKey: ["agenda-estudiante", estudiante?.carnet, periodo?.codigo],
    queryFn: () => miHorarioService.obtenerAgenda(estudiante!.carnet, periodo!.codigo),
    enabled: !!estudiante && !!periodo,
  })
  const error = errorSecciones ?? errorPeriodos
  const calendario = agenda?.calendario ?? CALENDARIO_VACIO
  const evaluaciones = useMemo(() => agenda?.evaluaciones ?? [], [agenda])
  const { semana, setSemana, hoy, esSemanaDeHoy } = useSemanaCiclo(calendario, periodo?.codigo)

  // Un horario confirmado también puede tener choques (ej. se matriculó
  // por fuera de SIHA): se pintan en ámbar igual que en Mis Cursos.
  const conflictsByNrc = useMemo(
    () => new Map([...(data ? conflictingNrcs(data) : [])].map((nrc) => [nrc, [{ conCurso: "", conNrc: "" }]])),
    [data]
  )

  const resumen = useMemo(
    () => ({
      cursos: data?.length ?? 0,
      creditos: data?.reduce((sum, s) => sum + Number(s.creditos), 0) ?? 0,
      choques: conflictsByNrc.size,
    }),
    [data, conflictsByNrc]
  )

  // Bloques planos para "tu próxima clase".
  const clases = useMemo(() => aClasesSemanales(data ?? []), [data])
  // Orden de las tarjetas = orden de la semana (primer bloque de cada curso).
  const seccionesOrdenadas = useMemo(() => ordenarPorPrimerBloque(data ?? []), [data])

  // "Próxima clase" y "Hoy" solo tienen sentido en el ciclo en curso.
  const esCicloEnCurso = !!periodo?.esPredeterminado && !periodo?.finalizado

  // --- Semana del ciclo ---------------------------------------------------------
  const evalsPorSemana = useMemo(() => evaluacionesPorSemana(evaluaciones), [evaluaciones])
  const fechas = fechasDeSemana(calendario, semana)
  const dayDates = fechas
    ? Object.fromEntries(Object.entries(fechas).map(([dia, f]) => [dia, fechaCorta(f)]))
    : undefined
  const cursoDe = (nrc: string) => formatearTitulo(data?.find((s) => s.nrc === nrc)?.titulo ?? nrc)
  // En el celular el chip se corta ("P…"): tocarlo muestra el detalle
  // completo (reconocer en vez de recordar), sin salir de la semana.
  const verEvaluacion = (e: EvaluacionPublica) =>
    toast(`${nombreEvaluacion(e)} · ${cursoDe(e.nrc)}`, {
      id: "evaluacion-detalle",
      description: e.titulo ? `${etiquetaEvaluacion(e.tipo)} · ${cuandoEvaluacion(calendario, e)}` : cuandoEvaluacion(calendario, e),
    })
  const dayExtras = evaluacionesPorDia(
    evaluaciones.filter((e) => e.semana === semana),
    cursoDe,
    verEvaluacion,
    "ver el detalle"
  )

  // Pie de cada tarjeta: próximas evaluaciones de ESE curso y la consulta de su profesor.
  const desdeSemana = hoy.semana ?? 1
  const avisosDe = (curso: CursoMatriculadoItem) => (
    <AvisosDelCurso
      calendario={calendario}
      evaluaciones={evaluaciones
        .filter((e) => e.nrc === curso.nrc && e.semana >= desdeSemana)
        .sort(ordenarEvaluaciones)}
      // Los de SU grupo, más los que su profesor publicó para todos sus grupos.
      bloques={(agenda?.bloquesProfesores ?? []).filter(
        (b) => b.nrc === curso.nrc || (b.nrc === null && !!curso.profesor && b.profesor === curso.profesor)
      )}
    />
  )

  return (
    <>
      <Header title="Mi Horario" description={estudiante?.carrera.nombre} />
      <main className="flex-1 space-y-4 p-4 md:p-6">
        {/* Barra de herramientas: el ciclo a la izquierda, la acción al final
            (posición serial) — misma disposición que Mis Cursos. */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <PeriodoSelect
            periodos={periodos}
            periodo={periodo}
            onChange={setPeriodo}
            isLoading={isLoadingPeriodos}
            className="w-full sm:max-w-xs"
          />
          {periodo?.finalizado && (
            <span className="flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
              <Lock className="size-3" />
              Ciclo finalizado · solo lectura
            </span>
          )}
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>
              {import.meta.env.DEV
                ? error instanceof ApiError
                  ? `${error.status}: ${error.message}`
                  : "No se pudo conectar con la API. ¿Está corriendo en localhost:3000?"
                : "No pudimos cargar tu horario. Intenta de nuevo más tarde."}
            </AlertDescription>
          </Alert>
        )}

        {(isLoading || isLoadingPeriodos) && (
          <>
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-[420px] w-full rounded-xl" />
          </>
        )}

        {/* Vacío: dice qué pasa y lleva al siguiente paso (paradoja del
            usuario activo: la ayuda está donde se mira, no en un manual). */}
        {data && data.length === 0 && (
          <section className="mx-auto mt-8 flex max-w-md flex-col items-center gap-3 rounded-xl border border-border bg-card p-8 text-center shadow-sm">
            <CalendarClock className="size-10 text-muted-foreground" />
            <div className="space-y-1">
              <p className="font-semibold">No tenés cursos matriculados en {periodo?.nombre}</p>
              <p className="text-sm text-muted-foreground">
                Cuando confirmes tu matrícula en Mis Cursos, tu semana con profesor, aula y NRC aparece aquí.
              </p>
            </div>
            <Button asChild className="mt-2 gap-1.5">
              <Link to="/mis-cursos">
                <ClipboardList className="size-4" />
                Ir a Mis Cursos
              </Link>
            </Button>
          </section>
        )}

        {data && data.length > 0 && (
          <>
            {esCicloEnCurso && <ProximaClaseCard clases={clases} />}

            {/* Región común: métricas + semana + descarga en UNA tarjeta,
                igual que el panel "Tu horario" de Mis Cursos (similitud). */}
            <section aria-label="Tu semana" className="rounded-xl border border-border bg-card shadow-sm">
              <h2 className="sr-only">Tu semana</h2>
              <div className="border-b border-border/70 px-3 pt-2 pb-3 md:px-4">
                {/* Proximidad: semana, métricas y descarga en una sola franja,
                    igual que Mis secciones. */}
                <SemanaNavegador
                  semana={semana}
                  total={calendario.semanas}
                  rango={rangoDeSemana(calendario, semana)}
                  semanaHoy={hoy.semana}
                  momento={hoy.momento}
                  evaluacionesPorSemana={evalsPorSemana}
                  onChange={setSemana}
                  acciones={
                    <>
                      <MetricasHorario resumen={resumen} size="sm" />
                      {/* Cursos y créditos ya van en las métricas de la imagen. */}
                      <DownloadScheduleButton
                        sections={data}
                        compact
                        fileName={`horario-${periodo?.codigo ?? "ciclo"}.png`}
                        title={`Mi horario · ${periodo?.nombre ?? ""}`}
                        subtitle={estudiante?.carrera.nombre ?? ""}
                      />
                    </>
                  }
                />
              </div>
              <div className="px-3 pt-3 pb-3 md:px-4">
                <WeekGrid
                  density={isDesktop ? "comfortable" : "compact"}
                  sections={data}
                  conflictsByNrc={conflictsByNrc}
                  previewNrc={null}
                  highlightCodigo={highlight}
                  today={esCicloEnCurso && esSemanaDeHoy ? diaDeHoy() : null}
                  showLegend={false}
                  dayDates={dayDates}
                  dayExtras={dayExtras}
                />
              </div>
            </section>

            <section aria-label="Tus cursos" className="space-y-3">
              <h2 className="text-base font-semibold">Tus cursos</h2>
              <CursosMatriculadosGrid cursos={seccionesOrdenadas} renderExtra={avisosDe} />
            </section>
          </>
        )}
      </main>
    </>
  )
}
