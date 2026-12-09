import { useEffect, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { CalendarClock, Clock, Eye, Link2Off, Lock, Plus } from "lucide-react"
import { Header } from "@/components/layout/Header"
import { EditorPlanificacion, type EdicionAbierta } from "@/components/docencia/EditorPlanificacion"
import { evaluacionesPorDia } from "@/components/docencia/evaluacionesPorDia"
import { ListaBloques, ListaEvaluaciones } from "@/components/docencia/ListasPlanificacion"
import { MetricasDocencia } from "@/components/docencia/MetricasDocencia"
import { SemanaNavegador } from "@/components/docencia/SemanaNavegador"
import { VistaEstudianteSheet } from "@/components/docencia/VistaEstudianteSheet"
import { WeekGrid, type WeekGridExtra } from "@/components/mis-cursos/WeekGrid"
import { CursosMatriculadosGrid } from "@/components/shared/CursosMatriculadosGrid"
import { DownloadScheduleButton } from "@/components/shared/DownloadScheduleButton"
import { PeriodoSelect } from "@/components/shared/PeriodoSelect"
import { ProximaClaseCard } from "@/components/shared/ProximaClase"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAgendaDocencia, type Guardado } from "@/hooks/useAgendaDocencia"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"
import { usePeriodoDocencia } from "@/hooks/usePeriodoSeleccionado"
import { useSemanaCiclo } from "@/hooks/useSemanaCiclo"
import {
  DIAS,
  aTarjetaDocencia,
  bloqueNuevo,
  dondeBloque,
  etiquetaBloque,
  evaluacionNueva,
  grupoDeBloque,
  evaluacionesPorSemana,
  fechaCorta,
  fechasDeSemana,
  nombreEvaluacion,
  ordenarEvaluaciones,
  rangoDeSemana,
  resumenDocencia,
} from "@/lib/docencia"
import { conflictingNrcs } from "@/lib/schedule/conflicts"
import { aClasesSemanales, diaDeHoy, ordenarPorPrimerBloque } from "@/lib/schedule/proximaClase"
import { formatearTitulo } from "@/lib/texto"
import { ApiError } from "@/services/api"
import { docenciaService } from "@/services/docencia.service"
import { useAuthStore } from "@/store/authStore"
import { useResaltadoStore } from "@/store/resaltadoStore"
import type { BloquePersonal, CalendarioCiclo, DiaSemana, Evaluacion } from "@/types/docencia"

const CALENDARIO_VACIO: CalendarioCiclo = { inicio: null, semanas: 16 }

/**
 * Mis secciones — la semana de un profesor en el ciclo elegido, con su
 * horario propio (consulta, reuniones...) y las evaluaciones del ciclo.
 *
 * Cómo se aplicaron las leyes de UX (la versión anterior del prototipo
 * apilaba 5 tarjetas, 2 leyendas, 3 botones de agregar y un modo
 * "estudiante" que duplicaba la pantalla):
 *
 * - Pareto / carga cognitiva: lo que se usa a diario —"¿qué tengo esta
 *   semana?" y "agregar algo"— queda arriba en UNA tarjeta; el detalle
 *   (listas) baja a pestañas y solo se ve una a la vez.
 * - Región común + proximidad: semana, barra del ciclo, grilla y acciones
 *   viven en la misma tarjeta; las evaluaciones van en la fila de la
 *   FECHA, dentro de la columna de su día.
 * - Similitud: misma grilla, tarjetas y selector de ciclo que Mi Horario;
 *   lo propio se distingue por borde punteado, no por un color nuevo.
 * - Divulgación progresiva: leyenda solo con lo que hay en la semana,
 *   ayuda solo hasta el primer uso, "pasadas" plegadas, la vista del
 *   estudiante en un panel aparte.
 * - Tesler + efecto por defecto: SIHA calcula semanas y fechas desde
 *   Banner, abre en la semana de hoy y llena los formularios.
 * - Conexión uniforme: pasar por una tarjeta resalta sus bloques (igual
 *   que en Mi Horario); al guardar una evaluación, la semana salta a ella.
 * - Pico y final: cada acción cierra con un toast y "Deshacer".
 */
export function DocenciaPage() {
  const idUsuario = useAuthStore((s) => s.usuario?.idUsuario)
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const highlight = useResaltadoStore((s) => s.codigoCurso)
  const resaltar = useResaltadoStore((s) => s.resaltar)
  useEffect(() => () => resaltar(null), [resaltar])

  const { periodos, periodo, setPeriodo, isLoading: isLoadingPeriodos, error: errorPeriodos } = usePeriodoDocencia()

  const { data, isLoading, error: errorSecciones } = useQuery({
    queryKey: ["docencia", idUsuario, "secciones", periodo?.codigo],
    queryFn: () => docenciaService.obtenerSecciones(periodo!.codigo),
    enabled: !!periodo,
  })
  const { agenda, guardar, eliminar, copiarCicloAnterior, guardando, copiando } = useAgendaDocencia(periodo?.codigo)

  const error = errorSecciones ?? errorPeriodos
  const secciones = useMemo(() => data?.secciones ?? [], [data])
  const bloques = useMemo(() => agenda?.bloques ?? [], [agenda])
  const evaluaciones = useMemo(() => agenda?.evaluaciones ?? [], [agenda])
  const calendario = agenda?.calendario ?? CALENDARIO_VACIO
  const soloLectura = !!periodo?.finalizado || !!agenda?.soloLectura

  // --- Semana que se mira (misma lógica que Mi Horario) -------------------------
  const { semana, setSemana: setSemanaElegida, hoy, esSemanaDeHoy } = useSemanaCiclo(calendario, periodo?.codigo)

  // --- Paneles -------------------------------------------------------------------
  const [edicion, setEdicion] = useState<EdicionAbierta>(null)
  const [verComoEstudiante, setVerComoEstudiante] = useState(false)
  const [pestana, setPestana] = useState("secciones")

  const editarBloque = (b: BloquePersonal) => {
    const { id, ...datos } = b
    setEdicion({ kind: "bloque", id, datos })
  }
  const editarEvaluacion = (e: Evaluacion) => {
    const { id, codigoCurso: _codigo, ...datos } = e
    setEdicion({ kind: "evaluacion", id, datos })
  }
  // Hoy, si se mira la semana actual y es día lectivo (domingo no cuenta).
  const hoyDia = diaDeHoy() as DiaSemana
  const desdeDia = esSemanaDeHoy && DIAS.includes(hoyDia) ? hoyDia : null
  // "Agregar" propone hoy a las 10:00; si no aplica, el lunes.
  const diaPorDefecto: DiaSemana = desdeDia ?? "Lunes"
  // Grupo por defecto de una consulta nueva: el primero en el orden de la
  // semana (o el único, que es el caso común).
  const grupoPorDefecto = ordenarPorPrimerBloque(secciones)[0]?.nrc ?? null
  const nuevoBloque = () =>
    setEdicion({ kind: "bloque", id: null, datos: bloqueNuevo(diaPorDefecto, "10:00", grupoPorDefecto) })
  const nuevaEvaluacion = (dia?: DiaSemana) =>
    setEdicion({ kind: "evaluacion", id: null, datos: evaluacionNueva(secciones, semana, dia, desdeDia) })

  async function onGuardar(g: Guardado) {
    const ok = await guardar(g)
    // Conexión uniforme: la evaluación guardada se ve en su semana.
    if (ok && g.kind === "evaluacion") setSemanaElegida(g.datos.semana)
    return ok
  }

  // --- Derivados para la grilla y las tarjetas -----------------------------------
  const conflictsByNrc = useMemo(
    () => new Map([...conflictingNrcs(secciones)].map((nrc) => [nrc, [{ conCurso: "", conNrc: "" }]])),
    [secciones]
  )
  const resumen = useMemo(() => resumenDocencia(secciones), [secciones])
  const clases = useMemo(() => aClasesSemanales(secciones), [secciones])

  const tarjetas = useMemo(() => {
    const desde = hoy.semana ?? 1
    return ordenarPorPrimerBloque(secciones).map((s) => {
      const proxima = evaluaciones
        .filter((e) => e.nrc === s.nrc && e.semana >= desde)
        .sort(ordenarEvaluaciones)[0]
      return aTarjetaDocencia(s, proxima ? `${nombreEvaluacion(proxima)}, semana ${proxima.semana}` : null)
    })
  }, [secciones, evaluaciones, hoy.semana])

  const fechas = fechasDeSemana(calendario, semana)
  const dayDates = fechas
    ? Object.fromEntries(Object.entries(fechas).map(([dia, f]) => [dia, fechaCorta(f)]))
    : undefined

  const evalsDeLaSemana = evaluaciones.filter((e) => e.semana === semana)
  const cursoDe = (nrc: string) => formatearTitulo(secciones.find((s) => s.nrc === nrc)?.titulo ?? nrc)
  const dayExtras = evaluacionesPorDia(evalsDeLaSemana, cursoDe, soloLectura ? undefined : editarEvaluacion)

  const extraBlocks: WeekGridExtra[] = bloques.map((b) => ({
    key: `propio-${b.id}`,
    dia: b.dia,
    horaInicio: b.horaInicio,
    horaFin: b.horaFin,
    // "Consulta · Programación II": con varios grupos, de cuál es se ve en la grilla.
    titulo: b.nrc ? `${etiquetaBloque(b.tipo)} · ${cursoDe(b.nrc)}` : etiquetaBloque(b.tipo),
    tone: b.visible ? "visible" : "privado",
    ariaLabel: `${etiquetaBloque(b.tipo)}, ${grupoDeBloque(b.nrc, secciones)}, ${b.dia} de ${b.horaInicio} a ${b.horaFin}, ${dondeBloque(b)}${
      b.visible ? ", visible para estudiantes" : ", privado"
    }${soloLectura ? "" : ". Tocá para editar"}`,
    onSelect: soloLectura ? undefined : () => editarBloque(b),
  }))

  const esCicloEnCurso = !!periodo?.esPredeterminado && !periodo?.finalizado
  const nombreProfesor = data?.profesor ? formatearTitulo(data.profesor) : undefined
  const evalsPorSemana = useMemo(() => evaluacionesPorSemana(evaluaciones), [evaluaciones])

  return (
    <>
      <Header title="Mis secciones" description={nombreProfesor ?? "Docencia"} />
      <main className="flex-1 space-y-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <PeriodoSelect
            periodos={periodos}
            periodo={periodo}
            onChange={setPeriodo}
            isLoading={isLoadingPeriodos}
            className="w-full sm:max-w-xs"
          />
          {soloLectura && (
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
                : "No pudimos cargar tus secciones. Intentá de nuevo más tarde."}
            </AlertDescription>
          </Alert>
        )}

        {(isLoading || isLoadingPeriodos) && (
          <>
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-[420px] w-full rounded-xl" />
          </>
        )}

        {/* Sin vínculo: no es un error, es un paso pendiente de otra
            persona. Se dice qué falta y quién lo resuelve. */}
        {data && !data.vinculado && (
          <EstadoVacio
            icono={<Link2Off className="size-10 text-muted-foreground" />}
            titulo="Tu cuenta todavía no está vinculada con Banner"
            texto="La administración tiene que unir tu cuenta con tu nombre en Banner. En cuanto lo haga, aquí vas a ver tus secciones con horario y aula."
          />
        )}

        {data?.vinculado && secciones.length === 0 && (
          <EstadoVacio
            icono={<CalendarClock className="size-10 text-muted-foreground" />}
            titulo={`No tenés secciones asignadas en ${data.periodo.nombre}`}
            texto="Si ya te asignaron cursos, pueden aparecer cuando Banner publique la oferta de este ciclo."
          />
        )}

        {secciones.length > 0 && (
          <>
            {esCicloEnCurso && <ProximaClaseCard clases={clases} />}

            <section aria-label="Tu semana" className="rounded-xl border border-border bg-card shadow-sm">
              <div className="border-b border-border/70 px-3 pt-2 pb-3 md:px-4">
                <SemanaNavegador
                  semana={semana}
                  total={calendario.semanas}
                  rango={rangoDeSemana(calendario, semana)}
                  semanaHoy={hoy.semana}
                  momento={hoy.momento}
                  evaluacionesPorSemana={evalsPorSemana}
                  onChange={setSemanaElegida}
                  acciones={
                    <>
                      <DownloadScheduleButton
                        sections={secciones}
                        compact
                        fileName={`secciones-${periodo?.codigo ?? "ciclo"}.png`}
                        title={`Mis secciones · ${periodo?.nombre ?? ""}`}
                        subtitle={nombreProfesor ?? ""}
                      />
                      {!soloLectura && (
                        // Una sola puerta para agregar (bloque o evaluación).
                        <Button onClick={nuevoBloque}>
                          <Plus />
                          Agregar
                        </Button>
                      )}
                    </>
                  }
                />
              </div>

              <div className="px-3 pt-3 pb-2 md:px-4">
                <WeekGrid
                  density={isDesktop ? "spacious" : "compact"}
                  sections={secciones}
                  conflictsByNrc={conflictsByNrc}
                  previewNrc={null}
                  highlightCodigo={highlight}
                  today={esCicloEnCurso && esSemanaDeHoy ? diaDeHoy() : null}
                  showLegend={false}
                  extraBlocks={extraBlocks}
                  dayDates={dayDates}
                  dayExtras={dayExtras}
                  onSlotClick={soloLectura ? undefined : (dia, hora) => setEdicion({ kind: "bloque", id: null, datos: bloqueNuevo(dia as DiaSemana, hora, grupoPorDefecto) })}
                  // Ciclo con oferta preliminar: las secciones existen pero
                  // Banner aún no publica días ni horas. Se dice en la
                  // grilla misma, donde se nota el vacío.
                  emptyHint={
                    <div className="rounded-lg border border-border bg-background/95 px-4 py-3 text-center shadow-sm">
                      <Clock className="mx-auto mb-1 size-5 text-muted-foreground" aria-hidden />
                      <p className="text-sm font-medium">Horario aún no publicado</p>
                      <p className="text-xs text-muted-foreground">Banner todavía no publica días ni horas de estas secciones</p>
                    </div>
                  }
                />
                <PieDeSemana
                  hayPropiosVisibles={bloques.some((b) => b.visible)}
                  hayPropiosPrivados={bloques.some((b) => !b.visible)}
                  hayEvaluaciones={evalsDeLaSemana.length > 0}
                  mostrarAyuda={!soloLectura && bloques.length === 0}
                  sinHorario={resumen.sinHorario > 0 && resumen.sinHorario < resumen.secciones ? resumen.sinHorario : 0}
                />
              </div>
            </section>

            <Tabs value={pestana} onValueChange={setPestana} className="gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <TabsList className="max-sm:w-full">
                  <TabsTrigger value="secciones">
                    Secciones <Contador n={secciones.length} />
                  </TabsTrigger>
                  <TabsTrigger value="evaluaciones">
                    Evaluaciones <Contador n={evaluaciones.length} />
                  </TabsTrigger>
                  <TabsTrigger value="propio">
                    <span className="sm:hidden">Propio</span>
                    <span className="max-sm:hidden">Horario propio</span> <Contador n={bloques.length} />
                  </TabsTrigger>
                </TabsList>
                <Button variant="ghost" size="sm" onClick={() => setVerComoEstudiante(true)}>
                  <Eye />
                  Cómo lo ven tus estudiantes
                </Button>
              </div>

              <TabsContent value="secciones" className="space-y-3">
                <MetricasDocencia resumen={resumen} size="sm" />
                <CursosMatriculadosGrid cursos={tarjetas} mostrarProfesor={false} etiqueta="Tus secciones" />
              </TabsContent>

              <TabsContent value="evaluaciones">
                <ListaEvaluaciones
                  evaluaciones={evaluaciones}
                  secciones={secciones}
                  calendario={calendario}
                  hoy={hoy}
                  soloLectura={soloLectura}
                  onEditar={editarEvaluacion}
                  onAgregar={() => nuevaEvaluacion()}
                />
              </TabsContent>

              <TabsContent value="propio">
                <ListaBloques
                  bloques={bloques}
                  secciones={secciones}
                  cicloAnterior={agenda?.cicloAnterior ?? null}
                  soloLectura={soloLectura}
                  copiando={copiando}
                  onEditar={editarBloque}
                  onAgregar={nuevoBloque}
                  onCopiar={copiarCicloAnterior}
                />
              </TabsContent>
            </Tabs>
          </>
        )}
      </main>

      <EditorPlanificacion
        edicion={edicion}
        onClose={() => setEdicion(null)}
        onGuardar={onGuardar}
        onEliminar={eliminar}
        guardando={guardando}
        secciones={secciones}
        bloques={bloques}
        calendario={calendario}
        semana={semana}
        desdeDia={desdeDia}
      />
      <VistaEstudianteSheet
        open={verComoEstudiante}
        onOpenChange={setVerComoEstudiante}
        secciones={secciones}
        bloques={bloques}
        evaluaciones={evaluaciones}
        calendario={calendario}
        semanaDesde={hoy.semana ?? 1}
        profesor={nombreProfesor ?? ""}
      />
    </>
  )
}

/**
 * Pie de la semana. Divulgación progresiva: la leyenda nombra SOLO lo que
 * hay en esta semana (las clases se explican solas), y la ayuda de "tocá
 * una hora libre" se va en cuanto el profesor agrega su primer bloque.
 */
function PieDeSemana({
  hayPropiosVisibles,
  hayPropiosPrivados,
  hayEvaluaciones,
  mostrarAyuda,
  sinHorario,
}: {
  hayPropiosVisibles: boolean
  hayPropiosPrivados: boolean
  hayEvaluaciones: boolean
  mostrarAyuda: boolean
  sinHorario: number
}) {
  const hayLeyenda = hayPropiosVisibles || hayPropiosPrivados || hayEvaluaciones
  if (!hayLeyenda && !mostrarAyuda && sinHorario === 0) return null
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
      {hayPropiosVisibles && (
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-3.5 rounded-[3px] border border-dashed border-bloque-propio/70 bg-bloque-propio-bg" />
          Horario propio (visible)
        </span>
      )}
      {hayPropiosPrivados && (
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-3.5 rounded-[3px] border border-dashed border-muted-foreground/60 bg-muted" />
          Privado
        </span>
      )}
      {hayEvaluaciones && (
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-3.5 rounded-[3px] bg-foreground" />
          Evaluación
        </span>
      )}
      {sinHorario > 0 && (
        <span className="flex items-center gap-1.5">
          <Clock className="size-3" aria-hidden />
          {sinHorario === 1
            ? "1 sección todavía no tiene horario publicado"
            : `${sinHorario} secciones todavía no tienen horario publicado`}
        </span>
      )}
      {mostrarAyuda && <span className="ml-auto">Tocá una hora libre para agregar tu horario de consulta ahí.</span>}
    </div>
  )
}

function Contador({ n }: { n: number }) {
  return <span className="rounded-full bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground">{n}</span>
}

function EstadoVacio({ icono, titulo, texto }: { icono: React.ReactNode; titulo: string; texto: string }) {
  return (
    <section className="mx-auto mt-8 flex max-w-md flex-col items-center gap-3 rounded-xl border border-border bg-card p-8 text-center shadow-sm">
      {icono}
      <div className="space-y-1">
        <p className="font-semibold">{titulo}</p>
        <p className="text-sm text-muted-foreground">{texto}</p>
      </div>
    </section>
  )
}
