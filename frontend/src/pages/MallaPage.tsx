import { useQuery } from "@tanstack/react-query"
import { Header } from "@/components/layout/Header"
import { AsignarCursoRealSheet } from "@/components/malla/AsignarCursoRealSheet"
import { AvancePanel } from "@/components/malla/AvancePanel"
import { CicloSection } from "@/components/malla/CicloSection"
import { CursoPlanCard } from "@/components/malla/CursoPlanCard"
import { LeyendaAreas, LeyendaLineasResaltado } from "@/components/malla/MallaLeyendas"
import { MarcarCicloSheet } from "@/components/malla/MarcarCicloSheet"
import { MallaCursoCard } from "@/components/malla/MallaCursoCard"
import { PrerequisiteLinesOverlay } from "@/components/malla/PrerequisiteLinesOverlay"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { useAprobados } from "@/hooks/useAprobados"
import { useMalla } from "@/hooks/useMalla"
import { usePrerequisiteHighlight } from "@/hooks/usePrerequisiteHighlight"
import { contarPorEstado, esCicloCatalogo, progresoCiclo } from "@/lib/malla"
import { estudianteService } from "@/services/estudiante.service"
import { ApiError } from "@/services/api"
import { useAuthStore } from "@/store/authStore"
import { useCarreraStore } from "@/store/carreraStore"
import { CARRERAS } from "@/types/academico"

/** 2 columnas en celular, 3 en escritorio. Las celdas se estiran al alto
 * de la fila y la acción de cada tarjeta queda al pie (mt-auto): toda la
 * fila de "Marcar aprobado" queda alineada. */
const GRID = "grid grid-cols-2 gap-3 pb-1 lg:grid-cols-3"

/** Selector de carrera (estado en useCarreraStore, reutilizable). */
function SelectorCarrera() {
  const carreraSeleccionada = useCarreraStore((s) => s.carreraSeleccionada)
  const setCarreraSeleccionada = useCarreraStore((s) => s.setCarreraSeleccionada)

  return (
    <Select value={carreraSeleccionada} onValueChange={setCarreraSeleccionada}>
      {/* En celular ocupa su fila completa bajo el título (ver Header). */}
      <SelectTrigger className="w-full md:w-[240px]" aria-label="Seleccionar carrera">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {CARRERAS.map((carrera) => (
          <SelectItem key={carrera.sigla} value={carrera.sigla}>
            {carrera.nombre}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function ErrorCarga({ error, fallback }: { error: unknown; fallback: string }) {
  return (
    <Alert variant="destructive">
      <AlertDescription>
        {import.meta.env.DEV
          ? error instanceof ApiError
            ? `${error.status}: ${error.message}`
            : "No se pudo conectar con la API. ¿Está corriendo en localhost:3000?"
          : fallback}
      </AlertDescription>
    </Alert>
  )
}

function SkeletonCiclos() {
  return (
    <div className="space-y-3">
      {[...Array(3)].map((_, i) => (
        <div key={i} className="rounded-xl border border-border bg-card px-4 py-4">
          <Skeleton className="h-5 w-1/3" />
        </div>
      ))}
    </div>
  )
}

/**
 * Malla Curricular — contenedor.
 *
 * Cambio principal: ya NO existe el "modo edición" (botón "Marcar cursos
 * aprobados" en el header + banner + Esc/click afuera). Marcar aprobado es
 * una acción fija y visible en cada tarjeta, y "Marcar ciclo completo"
 * vive en cada ciclo. La lógica está en useAprobados y lib/malla.ts; esta
 * página solo arma la pantalla.
 */
export function MallaPage() {
  const estudiante = useAuthStore((s) => s.estudiante)
  const carreraSeleccionada = useCarreraStore((s) => s.carreraSeleccionada)

  // Resaltado de prerrequisitos: acotado a la carrera elegida (un curso
  // compartido puede tener prerrequisitos distintos según la carrera).
  const prereqHighlight = usePrerequisiteHighlight(carreraSeleccionada)

  // El progreso (estado/nota) solo existe para la carrera del estudiante;
  // otra carrera muestra el plan de estudios plano.
  const esCarreraPropia = estudiante?.carrera.sigla === carreraSeleccionada

  const { data: progreso, isLoading, error } = useQuery({
    queryKey: ["malla-progreso", estudiante?.carnet],
    queryFn: () => estudianteService.obtenerMallaProgreso(estudiante!.carnet),
    enabled: !!estudiante && esCarreraPropia,
  })
  const { data: malla, isLoading: isLoadingMalla, error: errorMalla } = useMalla(carreraSeleccionada, !esCarreraPropia)

  const aprobados = useAprobados(estudiante?.carnet, progreso)

  const todosLosCursos = progreso?.semestres.flatMap((s) => s.cursos) ?? []
  // Efecto por defecto: abiertos solo los ciclos que todavía tienen algo
  // por marcar. Los completos y los catálogos arrancan cerrados (se abren
  // con un toque): menos scroll hasta lo que importa.
  const ciclosAbiertos =
    progreso?.semestres
      .filter((s) => !esCicloCatalogo(s.cicloId) && !progresoCiclo(s).completo)
      .map((s) => s.cicloId) ?? []

  return (
    <>
      <Header
        title="Malla Curricular"
        description={esCarreraPropia && estudiante ? estudiante.carrera.nombre : malla?.programName}
        actions={<SelectorCarrera />}
      />
      <main ref={prereqHighlight.containerRef} className="relative flex-1 space-y-4 p-4 md:p-6">
        {/* ---------------- Plan de otra carrera (sin progreso) ---------------- */}
        {!esCarreraPropia && (
          <>
            <Alert>
              <AlertDescription>
                Viendo el plan de estudios de {malla?.programName ?? "esta carrera"}. No es tu progreso -- para ver tu
                avance volvé a {estudiante?.carrera.nombre}.
              </AlertDescription>
            </Alert>
            {malla && (
              <Card className="max-w-xs">
                <CardHeader>
                  <CardTitle className="text-sm">Conexiones</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <LeyendaLineasResaltado />
                </CardContent>
              </Card>
            )}
            {errorMalla && (
              <ErrorCarga error={errorMalla} fallback="No pudimos cargar el plan de estudios. Intenta de nuevo más tarde." />
            )}
            {isLoadingMalla && <SkeletonCiclos />}
            {malla && <LeyendaAreas codigos={malla.cycles.flatMap((c) => c.courses.map((co) => co.code))} />}
            {malla && (
              <Accordion type="multiple" defaultValue={malla.cycles.map((c) => c.cycleId)} className="w-full space-y-3">
                {malla.cycles.map((ciclo) => {
                  const creditosCiclo = ciclo.courses.reduce((sum, c) => sum + Number(c.credits), 0)
                  return (
                    <AccordionItem key={ciclo.cycleId} value={ciclo.cycleId} className="rounded-xl border border-border bg-card px-4">
                      <AccordionTrigger className="relative z-20 bg-card">
                        <span className="flex min-w-0 flex-1 items-center gap-2">
                          <span className="truncate font-semibold">{ciclo.cycleName}</span>
                          <span className="shrink-0 whitespace-nowrap text-xs font-normal text-muted-foreground">
                            {ciclo.courses.length} cursos · {creditosCiclo} créditos
                          </span>
                        </span>
                      </AccordionTrigger>
                      <AccordionContent>
                        <div className={GRID}>
                          {ciclo.courses.map((curso) => (
                            <CursoPlanCard
                              key={curso.code}
                              curso={curso}
                              onToggleHighlight={prereqHighlight.toggleCourse}
                              registerCardRef={prereqHighlight.registerCardRef}
                              isHighlighted={prereqHighlight.isHighlighted(curso.code)}
                              isDimmed={prereqHighlight.isDimmed(curso.code)}
                              showMoreRequirementsIcon={prereqHighlight.hasMoreRequirements(curso.code)}
                            />
                          ))}
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  )
                })}
              </Accordion>
            )}
          </>
        )}

        {/* ---------------- Tu malla (con progreso) ---------------- */}
        {esCarreraPropia && error && (
          <ErrorCarga error={error} fallback="No pudimos cargar tu avance. Intenta de nuevo más tarde." />
        )}
        {esCarreraPropia && isLoading && (
          <>
            <Skeleton className="h-36 w-full rounded-xl" />
            <SkeletonCiclos />
          </>
        )}

        {esCarreraPropia && progreso && (
          <>
            <AvancePanel
              progreso={progreso}
              conteo={contarPorEstado(todosLosCursos)}
              resaltadoActivo={!!prereqHighlight.activeCourseCode}
            />

            <LeyendaAreas codigos={todosLosCursos.map((c) => c.codigo)} />

            <Accordion type="multiple" defaultValue={ciclosAbiertos} className="w-full space-y-3">
              {progreso.semestres.map((semestre) => (
                <CicloSection
                  key={semestre.cicloId}
                  semestre={semestre}
                  onMarcarCiclo={aprobados.abrirPanelCiclo}
                  marcandoCiclo={semestre.cursos.some((c) => aprobados.estaPendiente(c.codigo))}
                >
                  <div className={GRID}>
                    {semestre.cursos.map((curso) => (
                      <MallaCursoCard
                        key={curso.idCurso}
                        curso={curso}
                        codigoPeriodoPredeterminado={progreso.periodoPredeterminado.codigo}
                        pendiente={aprobados.estaPendiente(curso.codigo)}
                        onToggleAprobado={aprobados.toggle}
                        onToggleHighlight={prereqHighlight.toggleCourse}
                        registerCardRef={prereqHighlight.registerCardRef}
                        isHighlighted={prereqHighlight.isHighlighted(curso.codigo)}
                        isDimmed={prereqHighlight.isDimmed(curso.codigo)}
                        showMoreRequirementsIcon={prereqHighlight.hasMoreRequirements(curso.codigo)}
                      />
                    ))}
                  </div>
                </CicloSection>
              ))}
            </Accordion>
          </>
        )}

        <PrerequisiteLinesOverlay active={!!prereqHighlight.activeCourseCode} lines={prereqHighlight.lines} />
      </main>

      <MarcarCicloSheet
        semestre={aprobados.cicloPanel}
        guardando={aprobados.cicloPanel?.cursos.some((c) => aprobados.estaPendiente(c.codigo)) ?? false}
        onOpenChange={(open) => {
          if (!open) aprobados.cerrarPanelCiclo()
        }}
        onConfirmar={aprobados.marcarCursos}
        onElegirSlot={aprobados.elegirCursoDeSlot}
      />

      {estudiante && (
        <AsignarCursoRealSheet
          carnet={estudiante.carnet}
          slotCodigo={aprobados.slotAbierto}
          onOpenChange={(open) => {
            if (!open) aprobados.setSlotAbierto(null)
          }}
        />
      )}
    </>
  )
}
