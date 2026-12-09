import { AlertTriangle, Check, Clock, GraduationCap, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DIAS_SEMANA, formatearProfesor, resumenHoras, type Veredicto } from "@/lib/oferta"
import type { SeccionOferta } from "@/types/oferta"

/**
 * Indicador visual de días "L K M J V S": los días con clase se ven
 * llenos. Se RECONOCE de un vistazo ("lunes y jueves") en vez de tener que
 * leer y decodificar "Lun 08:00-09:50 · Jue 08:00-09:50".
 */
export function DiasIndicador({ horarios }: Pick<SeccionOferta, "horarios">) {
  const activos = new Set(horarios.map((h) => h.dia))
  return (
    <span className="flex shrink-0 gap-0.5" aria-label={`Días: ${[...activos].join(", ")}`}>
      {DIAS_SEMANA.map(({ dia, inicial }) => (
        <span
          key={dia}
          aria-hidden
          className={`flex size-[18px] items-center justify-center rounded-[4px] text-[10px] font-semibold ${
            activos.has(dia) ? "bg-foreground text-background" : "bg-muted text-muted-foreground/50"
          }`}
        >
          {inicial}
        </span>
      ))}
    </span>
  )
}

/**
 * Línea de "cuándo": días + horas, o UN solo aviso si Banner todavía no
 * publicó el horario. Antes, sin horario se decía tres veces (días vacíos,
 * "Horario aún no publicado" y la etiqueta "Sin horario"): información
 * repetida = carga cognitiva sin valor.
 */
function CuandoLinea({ horarios, aside }: Pick<SeccionOferta, "horarios"> & { aside?: React.ReactNode }) {
  return (
    <div className="flex min-h-[18px] items-center justify-between gap-2">
      {horarios.length > 0 ? (
        <span className="flex min-w-0 items-center gap-2">
          <DiasIndicador horarios={horarios} />
          <span className="truncate text-xs tabular-nums text-muted-foreground">{resumenHoras(horarios)}</span>
        </span>
      ) : (
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock className="size-3.5 shrink-0" />
          Horario aún no publicado
        </span>
      )}
      {aside}
    </div>
  )
}

/** Cuándo + profesor: el vocabulario visual de "una sección", idéntico en
 * la opción, en la sección elegida y en la matriculada (ley de similitud). */
export function SeccionInfo({
  profesor,
  horarios,
  aside,
  mostrarProfesor = true,
}: Pick<SeccionOferta, "profesor" | "horarios"> & {
  aside?: React.ReactNode
  /** false en la vista del profesor: ahí el profesor es quien mira. */
  mostrarProfesor?: boolean
}) {
  return (
    <div className="min-w-0 space-y-1">
      <CuandoLinea horarios={horarios} aside={aside} />
      {mostrarProfesor && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
          <GraduationCap className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate">{formatearProfesor(profesor)}</span>
        </p>
      )}
    </div>
  )
}

/** "Encaja" (verde, ✓) / "Choca" (ámbar, ⚠). Sin horario no se muestra:
 * ya lo dice la línea de cuándo. Ícono + color + texto: no depende solo
 * del color para entenderse. */
export function VeredictoTag({ veredicto }: { veredicto: Veredicto }) {
  if (veredicto.encaja === null) return null
  const choca = veredicto.encaja === false
  const Icono = choca ? AlertTriangle : Check
  return (
    <span
      className={`flex shrink-0 items-center gap-1 text-[11px] font-semibold ${choca ? "text-warning" : "text-success"}`}
      title={veredicto.detalle}
    >
      <Icono className="size-3" />
      {veredicto.etiqueta}
    </span>
  )
}

interface SeccionOpcionProps {
  seccion: SeccionOferta
  veredicto: Veredicto
  /** Esta opción es la que se está previsualizando en la semana. */
  enVistaPrevia: boolean
  /** Primera opción que encaja: el sistema ya la eligió como sugerencia. */
  recomendada?: boolean
  actionLabel: string
  onAction: () => void
  onPreview: () => void
  onPreviewEnd: () => void
}

/**
 * Una opción de sección dentro de la tarjeta. Tres filas fijas, siempre
 * en el mismo orden (así todas las tarjetas miden y se leen igual):
 *   1. Cuándo (días + horas)          ·  veredicto (encaja / choca)
 *   2. Profesor
 *   3. NRC · cupos  [Sugerida]        ·  botón
 *
 * Vista previa en la semana: hover con mouse, foco con teclado, o tocar la
 * fila en pantallas táctiles.
 */
export function SeccionOpcion({
  seccion,
  veredicto,
  enVistaPrevia,
  recomendada = false,
  actionLabel,
  onAction,
  onPreview,
  onPreviewEnd,
}: SeccionOpcionProps) {
  const choca = veredicto.encaja === false
  return (
    <div
      onPointerEnter={(e) => e.pointerType === "mouse" && onPreview()}
      onPointerLeave={(e) => e.pointerType === "mouse" && onPreviewEnd()}
      onClick={onPreview}
      className={`space-y-2 rounded-lg border bg-card px-2.5 py-2 transition-colors ${
        enVistaPrevia ? "border-foreground/40 shadow-sm" : "border-transparent hover:border-border"
      }`}
    >
      <SeccionInfo profesor={seccion.profesor} horarios={seccion.horarios} aside={<VeredictoTag veredicto={veredicto} />} />
      {choca && <p className="text-[11px] leading-tight text-warning">{veredicto.detalle}</p>}
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
          <span className="whitespace-nowrap">
            NRC <span className="font-mono">{seccion.nrc}</span>
          </span>
          <span className="whitespace-nowrap">
            {seccion.estadoOferta === "agotada" ? "Sin cupo" : `${seccion.disponibles} cupos`}
          </span>
          {recomendada && (
            <span className="whitespace-nowrap rounded-full bg-success-bg px-1.5 py-0.5 text-[10px] font-semibold text-success">
              Sugerida
            </span>
          )}
        </span>
        <Button
          size="sm"
          variant={choca ? "outline" : "default"}
          className="h-8 shrink-0 gap-1 px-3 text-xs max-md:h-10"
          title={veredicto.detalle}
          onFocus={onPreview}
          onBlur={onPreviewEnd}
          onClick={(e) => {
            // Que el clic del botón no dispare además la vista previa de la fila.
            e.stopPropagation()
            onAction()
          }}
        >
          <Plus className="size-3.5" />
          {actionLabel}
        </Button>
      </div>
    </div>
  )
}
