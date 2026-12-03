import { Link } from "react-router-dom"
import { CalendarClock, ChevronRight, ClipboardList } from "lucide-react"
import { Header } from "@/components/layout/Header"
import { ParaHacer } from "@/components/dashboard/ParaHacer"
import { AvanceResumen } from "@/components/shared/AvanceResumen"
import { CursosMatriculadosGrid } from "@/components/shared/CursosMatriculadosGrid"
import { ProximaClaseCard } from "@/components/shared/ProximaClase"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useDashboard } from "@/hooks/useDashboard"
import { ApiError } from "@/services/api"

/**
 * Dashboard — la portada. Mismos datos y reglas que antes (ahora en
 * lib/dashboard.ts + useDashboard); cambia el orden y la agrupación:
 *
 *   1. Saludo + ciclo en curso          (contexto en una línea)
 *   2. Para hacer                       (solo si hay algo pendiente)
 *   3. Tu próxima clase                 (lo más consultado — Pareto)
 *   4. Tu avance                        (UN panel; antes eran 4 tarjetas de
 *                                        números + una barra que repetía el %)
 *   5. Este ciclo                       (las mismas tarjetas que Mi Horario)
 *
 * Cada región tiene su acción a la derecha del título ("Ver malla",
 * "Ver horario"): siempre en el mismo lugar, con el mismo estilo.
 */
export function DashboardPage() {
  const { estudiante, primerNombre, progreso, resumen, tareas, isLoading, error } = useDashboard()

  return (
    <>
      <Header title="Dashboard" description={estudiante?.carrera.nombre} />
      <main className="flex-1 space-y-4 p-4 md:p-6">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>
              {import.meta.env.DEV
                ? error instanceof ApiError
                  ? `${error.status}: ${error.message}`
                  : "No se pudo conectar con la API. ¿Está corriendo en localhost:3000?"
                : "No pudimos cargar tu información. Intenta de nuevo más tarde."}
            </AlertDescription>
          </Alert>
        )}

        {isLoading && <DashboardSkeleton />}

        {progreso && resumen && (
          <>
            <div className="space-y-0.5">
              <h2 className="text-xl font-semibold tracking-tight">Hola, {primerNombre}</h2>
              <p className="text-sm text-muted-foreground">{resumen.periodoActual.nombre} en curso</p>
            </div>

            <ParaHacer tareas={tareas} />

            {resumen.clases.length > 0 && <ProximaClaseCard clases={resumen.clases} />}

            <section aria-label="Tu avance" className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <EncabezadoRegion titulo="Tu avance" accion={{ to: "/malla", label: "Ver malla" }} />
              <AvanceResumen
                porcentaje={resumen.porcentaje}
                metricas={[
                  {
                    valor: `${progreso.resumen.cursosAprobados}/${progreso.resumen.cursosTotales}`,
                    etiqueta: "cursos aprobados",
                  },
                  {
                    valor: progreso.resumen.creditosTotalesCarrera - progreso.resumen.creditosAprobados,
                    etiqueta: "créditos pendientes",
                  },
                  { valor: `${resumen.semestresCompletados}/${resumen.semestresTotales}`, etiqueta: "ciclos completos" },
                ]}
              />
            </section>

            <section aria-label="Este ciclo" className="space-y-3">
              <EncabezadoRegion
                titulo="Este ciclo"
                detalle={`${resumen.cursosCicloActual.length} ${resumen.cursosCicloActual.length === 1 ? "curso" : "cursos"} · ${resumen.creditosCicloActual} créditos`}
                accion={resumen.cursosCicloActual.length > 0 ? { to: "/horario", label: "Ver horario" } : undefined}
              />
              {resumen.cursosCicloActual.length > 0 ? (
                <CursosMatriculadosGrid cursos={resumen.cursosCicloActual} />
              ) : (
                <SinCursos periodo={resumen.periodoActual.nombre} />
              )}
            </section>

            {/* Otros ciclos abiertos (ej. verano): aparte y al final, para
                no mezclarlos con los créditos de este ciclo. */}
            {resumen.cursosOtrosCiclos.length > 0 && (
              <section aria-label="Otros ciclos" className="space-y-3">
                <EncabezadoRegion titulo="En otros ciclos" />
                <CursosMatriculadosGrid cursos={resumen.cursosOtrosCiclos} />
              </section>
            )}
          </>
        )}
      </main>
    </>
  )
}

/** Título de región + dato secundario + acción a la derecha. Igual en
 * todas las regiones del Dashboard (similitud, posición predecible). */
function EncabezadoRegion({
  titulo,
  detalle,
  accion,
}: {
  titulo: string
  detalle?: string
  accion?: { to: string; label: string }
}) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
        <h2 className="text-base font-semibold">{titulo}</h2>
        {detalle && <span className="text-sm text-muted-foreground">{detalle}</span>}
      </div>
      {accion && (
        <Link
          to={accion.to}
          className="-my-2 flex shrink-0 items-center gap-0.5 py-2 text-sm font-medium text-primary hover:underline"
        >
          {accion.label}
          <ChevronRight className="size-4" />
        </Link>
      )}
    </div>
  )
}

/** Sin matrícula: dice qué pasa y lleva al siguiente paso. */
function SinCursos({ periodo }: { periodo: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border p-8 text-center">
      <CalendarClock className="size-8 text-muted-foreground" />
      <div className="space-y-1">
        <p className="font-medium">Todavía no tenés cursos en {periodo}</p>
        <p className="text-sm text-muted-foreground">Armá tu horario y confirmá la matrícula en Mis Cursos.</p>
      </div>
      <Button asChild className="gap-1.5">
        <Link to="/mis-cursos">
          <ClipboardList className="size-4" />
          Ir a Mis Cursos
        </Link>
      </Button>
    </div>
  )
}

/** Esqueleto con la MISMA forma que la página: al cargar nada salta. */
function DashboardSkeleton() {
  return (
    <>
      <div className="space-y-2">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-32" />
      </div>
      <Skeleton className="h-14 w-full rounded-xl" />
      <Skeleton className="h-32 w-full rounded-xl" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-44 rounded-xl" />
        ))}
      </div>
    </>
  )
}
