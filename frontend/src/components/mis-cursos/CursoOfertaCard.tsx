import { useEffect, useMemo, useState } from "react"
import { CheckCircle2, ChevronDown, Lock, X } from "lucide-react"
import { toast } from "sonner"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { EstadoOfertaBadge } from "@/components/shared/EstadoOfertaBadge"
import { SeccionInfo, SeccionOpcion } from "@/components/mis-cursos/SeccionOpcion"
import { resolverArea, codigoVisible } from "@/lib/curso-area"
import { calcularVeredicto, ordenarPorEncaje, toSeccion } from "@/lib/oferta"
import { useHorarioStore } from "@/store/horarioStore"
import { useResaltadoStore } from "@/store/resaltadoStore"
import type { CursoCardContext } from "@/hooks/useMisCursos"
import type { CursoOferta, SeccionOferta } from "@/types/oferta"

/** Divulgación progresiva + efecto por defecto: se muestra SOLO la
 * sección sugerida (la mejor según el sistema) y el resto tras "Ver N
 * más". Así todas las tarjetas miden lo mismo por defecto, tengan 1 o 5
 * secciones, y solo crece la que el estudiante decide abrir. */
const MAX_OPCIONES_VISIBLES = 1

interface CursoOfertaCardProps {
  curso: CursoOferta
  context: CursoCardContext
}

/**
 * Tarjeta de un curso de la oferta.
 *
 * Jerarquía visual (de más a menos peso): nombre del curso → secciones
 * (días, horas, profesor) → acción → metadatos (código, área, créditos).
 * Las secciones viven en una REGIÓN COMÚN (fondo gris) para que se lean
 * como un grupo distinto del encabezado.
 */
export function CursoOfertaCard({ curso, context }: CursoOfertaCardProps) {
  const area = resolverArea(curso.codigo)

  const seccionElegida = useHorarioStore((s) => s.seccionesManuales.find((sec) => sec.codigoCurso === curso.codigo))
  const agregarSeccionManual = useHorarioStore((s) => s.agregarSeccionManual)
  const reemplazarSeccionManual = useHorarioStore((s) => s.reemplazarSeccionManual)
  const removerSeccionManual = useHorarioStore((s) => s.removerSeccionManual)
  const previewSection = useHorarioStore((s) => s.previewSection)
  const setPreviewSection = useHorarioStore((s) => s.setPreviewSection)
  const seccionesFijas = useHorarioStore((s) => s.seccionesFijas)
  const seccionesManuales = useHorarioStore((s) => s.seccionesManuales)
  const seccionesActuales = useMemo(
    () => [...seccionesFijas.values(), ...seccionesManuales],
    [seccionesFijas, seccionesManuales]
  )
  const resaltar = useResaltadoStore((s) => s.resaltar)
  const marcarAgregado = useResaltadoStore((s) => s.marcarAgregado)

  const [mostrarTodas, setMostrarTodas] = useState(false)
  const [cambiando, setCambiando] = useState(false)

  const topeGenerales = curso.esGeneral && !seccionElegida && context.limiteGeneralesAlcanzado
  const topeOptativas = curso.esOptativa && !seccionElegida && context.limiteOptativasAlcanzado
  const cursandoEnOtroPeriodo =
    curso.estado === "cursando" &&
    curso.periodoCursando !== null &&
    curso.periodoCursando.codigo !== context.periodoSeleccionado
  const enHorario = !!seccionElegida || (curso.estado === "cursando" && !cursandoEnOtroPeriodo)

  // Si la tarjeta desaparece (filtro, búsqueda, cambio de ciclo) con una
  // vista previa o un resaltado suyo activo, se limpian.
  useEffect(() => {
    const codigo = curso.codigo
    return () => {
      const horario = useHorarioStore.getState()
      if (horario.previewSection?.codigoCurso === codigo) horario.setPreviewSection(null)
      const resaltado = useResaltadoStore.getState()
      if (resaltado.codigoCurso === codigo) resaltado.resaltar(null)
    }
  }, [curso.codigo])

  // Opciones ya evaluadas y ordenadas (encajan primero). Se calcula una
  // vez por render en vez de llamar calcularVeredicto en cada lugar.
  const opciones = useMemo(
    () =>
      ordenarPorEncaje(
        curso.secciones
          .filter((s) => s.nrc !== seccionElegida?.nrc)
          .map((seccion) => ({ seccion, veredicto: calcularVeredicto(toSeccion(curso, seccion), seccionesActuales) }))
      ),
    [curso, seccionElegida?.nrc, seccionesActuales]
  )

  function previsualizar(s: SeccionOferta) {
    setPreviewSection(s.nrc === seccionElegida?.nrc ? null : toSeccion(curso, s))
  }
  function terminarVistaPrevia() {
    // Solo limpia si la vista previa activa es de ESTE curso.
    if (useHorarioStore.getState().previewSection?.codigoCurso === curso.codigo) setPreviewSection(null)
  }

  function elegir(s: SeccionOferta) {
    const nueva = toSeccion(curso, s)
    const anterior = seccionElegida
    if (anterior) reemplazarSeccionManual(anterior.nrc, nueva)
    else agregarSeccionManual(nueva)
    setCambiando(false)
    marcarAgregado(curso.codigo)
    // Confirmación + salida fácil: el momento de agregar es el "pico" de
    // la tarea, y "Deshacer" quita el miedo a equivocarse.
    toast.success(anterior ? `Cambiaste a la sección ${s.nrc}` : `${curso.nombre} está en tu horario`, {
      action: {
        label: "Deshacer",
        onClick: () => (anterior ? reemplazarSeccionManual(nueva.nrc, anterior) : removerSeccionManual(nueva.nrc)),
      },
    })
  }

  const quitando = context.codigoQuitando === curso.codigo
  const mostrarOpciones =
    curso.estado === "elegible" && !topeGenerales && !topeOptativas && (!seccionElegida || cambiando)
  const visibles = mostrarTodas ? opciones : opciones.slice(0, MAX_OPCIONES_VISIBLES)
  const ocultas = opciones.length - visibles.length

  return (
    <Card
      onPointerEnter={(e) => e.pointerType === "mouse" && enHorario && resaltar(curso.codigo)}
      onPointerLeave={(e) => e.pointerType === "mouse" && enHorario && resaltar(null)}
      // La simetría NO viene de estirar las tarjetas al alto de la fila (eso
      // dejaba huecos vacíos en las vecinas de una tarjeta abierta), sino de
      // que su estructura por defecto es idéntica: título de 2 líneas
      // reservadas + 1 sección + 1 línea de pie. El grid usa items-start.
      className={`gap-0 overflow-hidden border-t-4 py-0 transition-shadow hover:shadow-md ${area.borderClassName} ${
        curso.estado === "bloqueado" ? "opacity-70" : ""
      }`}
    >
      <CardContent className="flex flex-1 flex-col gap-3 p-3.5">
        {/* --- Encabezado: metadatos arriba (peso bajo), nombre debajo (peso alto) --- */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="font-mono font-medium text-foreground/80">{codigoVisible(curso.codigo)}</span>
              <span aria-hidden>·</span>
              <span className="flex items-center gap-1 truncate">
                <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${area.dotClassName}`} />
                {area.label}
              </span>
              <span aria-hidden>·</span>
              <span className="shrink-0">{curso.creditos} cr</span>
            </span>
            {/* Elegible es el caso normal: repetir la insignia en cada
                tarjeta es ruido. Solo se marca lo distinto (Bloqueado,
                Cursando, Aprobado), así resalta entre los Ofertados. */}
            {curso.estado !== "elegible" && <EstadoOfertaBadge estado={curso.estado} />}
          </div>
          {/* Siempre reserva 2 líneas: así el contenido de debajo arranca a
              la misma altura en todas las tarjetas de la fila. */}
          <h3 className="line-clamp-2 min-h-[2lh] text-[15px] font-semibold leading-snug" title={curso.nombre}>
            {curso.nombre}
          </h3>
        </div>

        {/* --- Bloqueado: qué falta, con NOMBRES (reconocer > recordar) --- */}
        {curso.estado === "bloqueado" && (curso.prerrequisitosFaltantes.length > 0 || curso.motivoBloqueo) && (
          <div className="flex gap-2 rounded-lg bg-muted/60 px-2.5 py-2 text-xs text-muted-foreground">
            <Lock className="mt-0.5 size-3.5 shrink-0" />
            <div className="space-y-0.5">
              {curso.prerrequisitosFaltantes.length > 0 && (
                <p>
                  Requiere aprobar:{" "}
                  <span className="font-medium text-foreground">
                    {/* "(en curso)": está cursando y no cuenta como aprobado;
                        el estudiante debe marcarlo en la Malla al aprobarlo. */}
                    {curso.prerrequisitosFaltantes
                      .map((p) => `${p.name || codigoVisible(p.code)}${p.enCurso ? " (en curso)" : ""}`)
                      .join(", ")}
                  </span>
                </p>
              )}
              {curso.motivoBloqueo && <p>{curso.motivoBloqueo}</p>}
            </div>
          </div>
        )}

        {curso.corequisitos.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Correquisito: {curso.corequisitos.map((c) => c.name || codigoVisible(c.code)).join(", ")}
          </p>
        )}

        {/* --- Zona de acción: siempre al pie de la tarjeta --- */}
        <div className="space-y-2">
        {/* --- Matriculado --- */}
        {cursandoEnOtroPeriodo && (
          <p className="text-xs text-muted-foreground">Matriculado en {curso.periodoCursando!.nombre}</p>
        )}
        {curso.estado === "cursando" && curso.seccionActual && !cursandoEnOtroPeriodo && (
          <div className="space-y-2 rounded-lg bg-muted/60 p-2.5">
            <SeccionInfo profesor={curso.seccionActual.profesor} horarios={curso.seccionActual.horarios} />
            <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span>
                Matriculado · NRC <span className="font-mono">{curso.seccionActual.nrc}</span>
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2 text-xs"
                disabled={quitando}
                onClick={() => context.onQuitarConfirmado(curso.codigo)}
              >
                <X className="size-3" />
                {quitando ? "Quitando..." : "Dar de baja"}
              </Button>
            </div>
          </div>
        )}

        {/* --- Elegible --- */}
        {curso.estado === "elegible" && (
          <>
            {seccionElegida && (
              <div className="space-y-2 rounded-lg border border-success/30 bg-success-bg/50 p-2.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-success">
                  <CheckCircle2 className="size-3.5" />
                  En tu horario
                </p>
                <SeccionInfo profesor={seccionElegida.profesor} horarios={seccionElegida.horarios} />
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-muted-foreground">
                    NRC <span className="font-mono">{seccionElegida.nrc}</span>
                  </span>
                  <span className="flex gap-1">
                    {curso.secciones.length > 1 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 gap-1 px-2 text-xs"
                        aria-expanded={cambiando}
                        onClick={() => setCambiando((v) => !v)}
                      >
                        <ChevronDown className={`size-3 transition-transform ${cambiando ? "rotate-180" : ""}`} />
                        Cambiar
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1 px-2 text-xs"
                      onClick={() => removerSeccionManual(seccionElegida.nrc)}
                    >
                      <X className="size-3" />
                      Quitar
                    </Button>
                  </span>
                </div>
              </div>
            )}

            {!seccionElegida && (topeGenerales || topeOptativas) && (
              <p className="rounded-lg border border-dashed border-border px-2.5 py-2 text-center text-xs text-muted-foreground">
                {topeGenerales
                  ? "Ya completaste tus 4 Estudios Generales"
                  : `Ya completaste tus ${curso.maximoOptativas} optativas`}
              </p>
            )}

            {curso.secciones.length === 0 && (
              <p className="text-xs text-muted-foreground">Sin secciones ofertadas en este ciclo</p>
            )}

            {mostrarOpciones && opciones.length > 0 && (
              // Región común: todas las opciones comparten un fondo, así se
              // leen como "las alternativas de este curso".
              <div className="space-y-1 rounded-lg bg-muted/50 p-1">
                {visibles.map(({ seccion, veredicto }, i) => (
                  <SeccionOpcion
                    key={seccion.nrc}
                    seccion={seccion}
                    veredicto={veredicto}
                    enVistaPrevia={
                      previewSection?.codigoCurso === curso.codigo && previewSection.nrc === seccion.nrc
                    }
                    // Efecto por defecto: la primera que encaja ya viene
                    // marcada como sugerida (solo si hay alternativas).
                    recomendada={i === 0 && opciones.length > 1 && veredicto.encaja === true}
                    actionLabel={seccionElegida ? "Cambiar" : curso.secciones.length === 1 ? "Agregar sección" : "Agregar"}
                    onAction={() => elegir(seccion)}
                    onPreview={() => previsualizar(seccion)}
                    onPreviewEnd={terminarVistaPrevia}
                  />
                ))}
                <PieOpciones
                  total={opciones.length}
                  ocultas={ocultas}
                  expandido={mostrarTodas}
                  esCambio={!!seccionElegida}
                  onToggle={() => setMostrarTodas((v) => !v)}
                />
              </div>
            )}
          </>
        )}
        </div>
      </CardContent>
    </Card>
  )
}

/**
 * Última línea de la región de secciones. SIEMPRE ocupa la misma altura
 * (h-7), haya o no más secciones: es lo que hace que una tarjeta de 1
 * sección y una de 3 midan igual cuando están cerradas.
 */
function PieOpciones({
  total,
  ocultas,
  expandido,
  esCambio,
  onToggle,
}: {
  total: number
  ocultas: number
  expandido: boolean
  esCambio: boolean
  onToggle: () => void
}) {
  if (total === 1) {
    return (
      <p className="flex h-7 items-center px-2 text-[11px] text-muted-foreground">
        {esCambio ? "Es la única otra sección" : "Única sección ofertada"}
      </p>
    )
  }
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expandido}
      className="flex h-7 w-full items-center gap-1 rounded-md px-2 text-left text-xs font-medium text-primary hover:bg-background"
    >
      <ChevronDown className={`size-3.5 transition-transform ${expandido ? "rotate-180" : ""}`} />
      {expandido ? "Ver solo la sugerida" : `Ver ${ocultas} ${ocultas === 1 ? "sección más" : "secciones más"}`}
    </button>
  )
}
