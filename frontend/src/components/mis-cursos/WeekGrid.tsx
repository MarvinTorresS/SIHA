import { useMemo } from "react"
import { resolverArea } from "@/lib/curso-area"
import { formatearTitulo } from "@/lib/texto"
import { assignLanes } from "@/lib/schedule/lanes"
import { toMinutes } from "@/lib/schedule/conflicts"
import { SmoothCollapse } from "@/components/shared/SmoothCollapse"
import { SMOOTH } from "@/lib/motion"
import type { ConflictoNrc } from "@/components/shared/CalendarioSemanalGrid"
import type { Seccion } from "@/types/seccion"

const WEEK_DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"] as const
const SHORT_DAY: Record<string, string> = {
  Lunes: "Lun",
  Martes: "Mar",
  Miércoles: "Mié",
  Jueves: "Jue",
  Viernes: "Vie",
  Sábado: "Sáb",
  Domingo: "Dom",
}
// Rango por defecto 7:00-21:00: se mantiene FIJO salvo que algún bloque
// se salga de él. Si el alto cambiara con cada vista previa, la lista de
// cursos de abajo saltaría cada vez que el estudiante toca una sección.
const DEFAULT_START_HOUR = 7
const DEFAULT_END_HOUR = 21

/**
 * Dos densidades de la misma grilla:
 * - "compact": celular (la semana entera en ~230px de alto, texto 9px).
 * - "comfortable": escritorio (más alto por hora y texto legible a
 *   distancia de monitor; además muestra la hora si cabe).
 * Misma lógica de carriles/choques; solo cambian las medidas.
 */
const DENSITY = {
  compact: {
    pxPerHour: 16,
    // Alto de una línea del nombre (9px * line-height 1.15 ≈ 10.4px).
    lineHeight: 10.5,
    blockText: "text-[9px]",
    dayText: "text-[10px]",
    axisText: "text-[9px]",
    axisWidth: 24,
    showTime: false,
  },
  comfortable: {
    pxPerHour: 24,
    // 11px * 1.2 ≈ 13.2px
    lineHeight: 13.5,
    blockText: "text-[11px]",
    dayText: "text-xs",
    axisText: "text-[10px]",
    axisWidth: 34,
    showTime: true,
  },
  // Vista del profesor en escritorio: la grilla es también donde se
  // AGREGA (tocar un espacio libre), así que cada hora es un blanco más
  // grande (ley de Fitts) y un bloque de 1 h alcanza para nombre + hora.
  spacious: {
    pxPerHour: 40,
    lineHeight: 14.5,
    blockText: "text-[12px]",
    dayText: "text-xs",
    axisText: "text-[11px]",
    axisWidth: 36,
    showTime: true,
  },
} as const

export type WeekDensity = keyof typeof DENSITY

/**
 * Alto por hora cuando la semana está "colapsada" (panel pegado al hacer
 * scroll). A propósito SOLO cambia la altura: la tipografía y el ancho del
 * eje se quedan como en la densidad base. Animar el tamaño de letra hace
 * que el texto se reacomode en cada cuadro de la transición (se ve
 * temblar); animar solo posiciones y altos es lo que el navegador hace
 * fluido.
 */
const COLLAPSED_PX_PER_HOUR = 11

export interface WeekGridProps {
  sections: Seccion[]
  conflictsByNrc: Map<string, ConflictoNrc[]>
  previewNrc: string | null
  density?: WeekDensity
  /** Semana a menos de la mitad de alto (ver COLLAPSED_PX_PER_HOUR). */
  collapsed?: boolean
  /** Curso señalado (hover en su tarjeta/chip, o recién agregado): sus
   * bloques se marcan con un anillo. El resto se atenúa un poco. */
  highlightCodigo?: string | null
  /** true justo después de agregar: el bloque resaltado "late" una vez. */
  pulse?: boolean
  /** Se muestra centrado SOBRE la grilla cuando no hay ningún bloque. */
  emptyHint?: React.ReactNode
  /** Leyenda "Vista previa / Choque" debajo. Por defecto true. */
  showLegend?: boolean
  /** Día de hoy ("Jueves"): su encabezado y su columna se resaltan para
   * ubicarse de un vistazo (reconocer en vez de recordar). */
  today?: string | null
  /** Bloques que no son secciones (los propios del profesor). Comparten
   * carriles con las clases: si se cruzan, se ven lado a lado. */
  extraBlocks?: WeekGridExtra[]
  /** Fecha bajo el nombre de cada día ("8 feb"). */
  dayDates?: Partial<Record<string, string>>
  /** Contenido bajo el encabezado de cada día (ej. evaluaciones de esa
   * fecha). La fila solo se dibuja si algún día trae algo. */
  dayExtras?: Partial<Record<string, React.ReactNode>>
  /** Si se pasa, cada hora libre se puede tocar para agregar algo ahí. */
  onSlotClick?: (dia: string, horaInicio: string) => void
}

/** Bloque no-sección dibujado en la grilla (ver extraBlocks). */
export interface WeekGridExtra {
  key: string
  dia: string
  horaInicio: string
  horaFin: string
  titulo: string
  /** "visible": lo ven los estudiantes (borde azul UNA); "privado": solo él. */
  tone: "visible" | "privado"
  /** Descripción completa para lectores de pantalla y el tooltip. */
  ariaLabel: string
  onSelect?: () => void
}

type PlacedItem =
  | { kind: "seccion"; section: Seccion; dia: string; start: number; end: number; horaInicio: string; horaFin: string }
  | { kind: "extra"; extra: WeekGridExtra; dia: string; start: number; end: number; horaInicio: string; horaFin: string }

/**
 * Grilla semanal pura (sin encabezado ni estado propio): días a lo ancho
 * con columnas flexibles, sin deslizar. La reusan la semana compacta del
 * celular (CompactWeekView) y el panel del horario de escritorio.
 * No lee ningún store: todo llega por props (ver useDraftSchedule).
 */
export function WeekGrid({
  sections,
  conflictsByNrc,
  previewNrc,
  density = "compact",
  collapsed = false,
  highlightCodigo = null,
  pulse = false,
  emptyHint,
  showLegend = true,
  today = null,
  extraBlocks,
  dayDates,
  dayExtras,
  onSlotClick,
}: WeekGridProps) {
  const d = DENSITY[density]
  const pxPerHour = collapsed ? COLLAPSED_PX_PER_HOUR : d.pxPerHour

  const layout = useMemo(() => {
    const blocks: PlacedItem[] = [
      ...sections.flatMap((section) =>
        section.horarios.map((h) => ({
          kind: "seccion" as const,
          section,
          dia: h.dia,
          start: toMinutes(h.horaInicio),
          end: toMinutes(h.horaFin),
          horaInicio: h.horaInicio,
          horaFin: h.horaFin,
        }))
      ),
      ...(extraBlocks ?? []).map((extra) => ({
        kind: "extra" as const,
        extra,
        dia: extra.dia,
        start: toMinutes(extra.horaInicio),
        end: toMinutes(extra.horaFin),
        horaInicio: extra.horaInicio,
        horaFin: extra.horaFin,
      })),
    ]
    // Domingo solo aparece si algún curso lo usa: casi nunca pasa, y una
    // columna vacía le quita ancho a las otras seis.
    const days: string[] = blocks.some((b) => b.dia === "Domingo") ? [...WEEK_DAYS, "Domingo"] : [...WEEK_DAYS]
    const startHour = Math.min(DEFAULT_START_HOUR, ...blocks.map((b) => Math.floor(b.start / 60)))
    const endHour = Math.max(DEFAULT_END_HOUR, ...blocks.map((b) => Math.ceil(b.end / 60)))
    const byDay = days.map((dia) => ({ dia, ...assignLanes(blocks.filter((b) => b.dia === dia)) }))
    return { days, startHour, endHour, byDay, isEmpty: blocks.length === 0 }
  }, [sections, extraBlocks])

  const { days, startHour, endHour, byDay, isEmpty } = layout
  const totalHeight = (endHour - startHour) * pxPerHour
  const hourMarks = Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i)
  const columns = `${d.axisWidth}px repeat(${days.length}, minmax(0, 1fr))`

  return (
    // Sin leyenda debajo, la etiqueta de la última hora (centrada en su
    // línea) se saldría por abajo: pb-1.5 le deja lugar.
    <div className={showLegend ? "" : "pb-1.5"}>
      {/* La altura y las posiciones se animan con la MISMA curva (SMOOTH):
          al colapsar, la semana se encoge como una sola pieza. */}
      <div className={`grid transition-[grid-template-columns] ${SMOOTH}`} style={{ gridTemplateColumns: columns }}>
        <span />
        {days.map((dia) => (
          <span key={dia} className={`pb-1 text-center font-semibold ${d.dayText}`}>
            <span
              className={
                dia === today
                  ? "rounded-full bg-foreground px-2 py-0.5 text-background"
                  : "text-muted-foreground"
              }
              aria-label={dia === today ? `${dia} (hoy)` : undefined}
            >
              {SHORT_DAY[dia]}
            </span>
            {dayDates?.[dia] && (
              <span className={`mt-0.5 block font-normal tabular-nums ${dia === today ? "text-foreground" : "text-muted-foreground"}`}>
                {dayDates[dia]}
              </span>
            )}
          </span>
        ))}
      </div>

      {/* Fila de la fecha (región común): lo que pasa ESE día y no a una
          hora fija, como una evaluación. Solo existe si algún día trae algo. */}
      {dayExtras && days.some((dia) => dayExtras[dia]) && (
        <div className="grid pb-1" style={{ gridTemplateColumns: columns }}>
          <span />
          {days.map((dia) => (
            <div key={dia} className="min-w-0 px-0.5">
              {dayExtras[dia]}
            </div>
          ))}
        </div>
      )}

      <div
        className={`relative grid transition-[height,grid-template-columns] ${SMOOTH}`}
        style={{ gridTemplateColumns: columns, height: totalHeight }}
      >
        {/* Eje de horas: etiqueta cada 2 h para no saturar. */}
        <div className="relative">
          {hourMarks
            .filter((h) => (h - startHour) % 2 === 0)
            .map((h) => (
              <span
                key={h}
                className={`absolute right-1.5 -translate-y-1/2 tabular-nums text-muted-foreground transition-[top] ${SMOOTH} ${d.axisText}`}
                style={{ top: (h - startHour) * pxPerHour }}
              >
                {h}h
              </span>
            ))}
        </div>

        {byDay.map(({ dia, placed, laneCount }) => (
          <div key={dia} className={`relative border-l border-border/60 ${dia === today ? "bg-muted/50" : ""}`}>
            {hourMarks.map((h) => (
              <div
                key={h}
                className={`absolute inset-x-0 border-t border-border/40 transition-[top] ${SMOOTH}`}
                style={{ top: (h - startHour) * pxPerHour }}
              />
            ))}

            {/* Cada hora libre es un botón: tocarla abre el formulario con
                ese día y esa hora ya puestos. tabIndex -1: con teclado se
                usa el botón "Agregar" (84 paradas de Tab serían un muro). */}
            {onSlotClick &&
              hourMarks.slice(0, -1).map((h) => {
                const hora = `${String(h).padStart(2, "0")}:00`
                return (
                  <button
                    key={`slot-${h}`}
                    type="button"
                    tabIndex={-1}
                    aria-hidden
                    onClick={() => onSlotClick(dia, hora)}
                    className="group/slot absolute inset-x-0 flex cursor-pointer items-start justify-center rounded-sm hover:bg-foreground/[0.04]"
                    style={{ top: (h - startHour) * pxPerHour, height: pxPerHour }}
                  >
                    <span className="pt-0.5 text-[10px] font-medium text-muted-foreground opacity-0 group-hover/slot:opacity-100">
                      + {hora}
                    </span>
                  </button>
                )
              })}

            {placed.map((item) => {
              if (item.kind === "extra") {
                const top = ((item.start - startHour * 60) / 60) * pxPerHour
                const height = ((item.end - item.start) / 60) * pxPerHour - 1
                const width = 100 / laneCount
                const totalLines = Math.max(1, Math.floor((height - 4) / d.lineHeight))
                const showTime = d.showTime && !collapsed && totalLines >= 2
                const e = item.extra
                const Tag = e.onSelect ? "button" : "div"
                return (
                  <Tag
                    key={e.key}
                    {...(e.onSelect ? { type: "button" as const, onClick: e.onSelect } : {})}
                    title={e.ariaLabel}
                    aria-label={e.ariaLabel}
                    className={`absolute overflow-hidden rounded-[5px] border border-dashed px-[3px] py-[2px] text-left transition-[top,height,opacity] ${SMOOTH} ${
                      e.tone === "visible"
                        ? "border-bloque-propio/70 bg-bloque-propio-bg text-bloque-propio"
                        : "border-muted-foreground/60 bg-muted text-muted-foreground"
                    } ${e.onSelect ? "cursor-pointer hover:brightness-95 focus-visible:outline-2 focus-visible:outline-ring" : ""} ${
                      highlightCodigo !== null ? "opacity-45" : ""
                    }`}
                    style={{
                      top,
                      height,
                      left: `calc(${item.lane * width}% + 1px)`,
                      width: `calc(${width}% - 2px)`,
                      zIndex: 1,
                    }}
                  >
                    <span className={`block truncate font-semibold leading-[1.15] ${d.blockText}`}>{e.titulo}</span>
                    {showTime && (
                      <span className={`block tabular-nums opacity-80 ${d.blockText}`}>
                        {e.horaInicio}–{e.horaFin}
                      </span>
                    )}
                  </Tag>
                )
              }
              const b = item
              const area = resolverArea(b.section.codigoCurso)
              const inConflict = (conflictsByNrc.get(b.section.nrc) ?? []).length > 0
              const isPreview = b.section.nrc === previewNrc
              const isHighlighted = highlightCodigo !== null && b.section.codigoCurso === highlightCodigo
              const isDimmed = highlightCodigo !== null && !isHighlighted && !isPreview
              const top = ((b.start - startHour * 60) / 60) * pxPerHour
              const height = ((b.end - b.start) / 60) * pxPerHour - 1
              const width = 100 / laneCount
              const totalLines = Math.max(1, Math.floor((height - 4) / d.lineHeight))
              // Con 3+ líneas de alto, la última muestra la hora: el
              // estudiante la lee sin tener que cruzar con el eje.
              const showTime = d.showTime && !collapsed && totalLines >= 3
              const nameLines = showTime ? totalLines - 1 : totalLines

              const colors = inConflict
                ? "border-warning bg-warning-bg text-warning"
                : isPreview
                  ? "border-foreground/70 bg-foreground/5 text-foreground"
                  : `border-current ${area.badgeClassName}`

              return (
                <div
                  key={`${b.section.nrc}-${b.horaInicio}`}
                  title={`${formatearTitulo(b.section.titulo)} · ${b.horaInicio}–${b.horaFin}`}
                  className={`absolute overflow-hidden rounded-[5px] border px-[3px] py-[2px] transition-[top,height,opacity,box-shadow] ${SMOOTH} ${colors} ${
                    isPreview ? "border-dashed" : ""
                  } ${isHighlighted ? "ring-2 ring-foreground/60 ring-offset-1 ring-offset-card" : ""} ${
                    isHighlighted && pulse ? "animate-pulse" : ""
                  } ${isDimmed ? "opacity-45" : ""}`}
                  style={{
                    top,
                    height,
                    left: `calc(${b.lane * width}% + 1px)`,
                    width: `calc(${width}% - 2px)`,
                    zIndex: isPreview || inConflict || isHighlighted ? 1 : undefined,
                  }}
                >
                  <span
                    className={`block hyphens-auto break-words font-semibold leading-[1.15] ${d.blockText}`}
                    style={{
                      display: "-webkit-box",
                      WebkitBoxOrient: "vertical",
                      WebkitLineClamp: nameLines,
                      overflow: "hidden",
                    }}
                  >
                    {formatearTitulo(b.section.titulo)}
                  </span>
                  {showTime && (
                    <span className={`block tabular-nums opacity-80 ${d.blockText}`}>
                      {b.horaInicio}–{b.horaFin}
                    </span>
                  )}
                  <span className="sr-only">
                    {`, ${b.dia} de ${b.horaInicio} a ${b.horaFin}`}
                    {isPreview ? ", vista previa" : ""}
                    {inConflict ? ", en choque" : ""}
                  </span>
                </div>
              )
            })}
          </div>
        ))}

        {isEmpty && emptyHint && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">{emptyHint}</div>
        )}
      </div>

      <SmoothCollapse open={showLegend}>
        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 px-1 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <span aria-hidden className="h-2 w-3 rounded-[2px] border border-dashed border-foreground/70" />
            Vista previa
          </span>
          <span className="flex items-center gap-1">
            <span aria-hidden className="h-2 w-3 rounded-[2px] border border-warning bg-warning-bg" />
            Choque
          </span>
        </p>
      </SmoothCollapse>
    </div>
  )
}
