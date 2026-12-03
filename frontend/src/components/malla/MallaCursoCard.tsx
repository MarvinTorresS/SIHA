import { Ellipsis, Network } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { EstadoBadge } from "@/components/shared/EstadoBadge"
import { AprobadoAction } from "@/components/malla/AprobadoAction"
import { useLongPressTooltip } from "@/hooks/useLongPressTooltip"
import { resolverArea, codigoVisible } from "@/lib/curso-area"
import { nombrePeriodoSiDistinto } from "@/lib/periodo"
import type { CursoConProgreso } from "@/types/estudiante"

interface MallaCursoCardProps {
  curso: CursoConProgreso
  /** Código del ciclo en curso: si está cursando en OTRO ciclo, se indica. */
  codigoPeriodoPredeterminado: string | undefined
  pendiente: boolean
  onToggleAprobado: (curso: CursoConProgreso) => void
  onToggleHighlight: (codigo: string) => void
  registerCardRef: (codigo: string, el: HTMLElement | null) => void
  isHighlighted: boolean
  isDimmed: boolean
  showMoreRequirementsIcon: boolean
}

/**
 * Tarjeta de un curso de la malla con progreso propio.
 *
 * Dos zonas, dos acciones, sin modos:
 *   - Cuerpo (código, nombre): tocarlo resalta prerrequisitos (como siempre).
 *   - Pie (AprobadoAction): marcar / desmarcar aprobado.
 * Antes, la misma tarjeta cambiaba de comportamiento según un "modo
 * edición" que había que activar desde el header: el estudiante tenía que
 * RECORDAR en qué modo estaba. Ahora cada acción tiene su lugar fijo.
 *
 * Jerarquía: nombre (peso alto) → acción → metadatos (código, área,
 * créditos en una sola línea chica). La insignia de estado solo aparece
 * cuando aporta (cursando / sin sección): "aprobado" ya lo dice el pie y
 * "pendiente" es el estado por defecto (carga cognitiva).
 */
export function MallaCursoCard({
  curso,
  codigoPeriodoPredeterminado,
  pendiente,
  onToggleAprobado,
  onToggleHighlight,
  registerCardRef,
  isHighlighted,
  isDimmed,
  showMoreRequirementsIcon,
}: MallaCursoCardProps) {
  const area = resolverArea(curso.codigo)
  const otroPeriodo = nombrePeriodoSiDistinto(curso.periodoCursando, codigoPeriodoPredeterminado)
  const tooltip = useLongPressTooltip(isHighlighted)
  const esSlotOptativo = curso.esOptativo && curso.cicloId !== "Opt"
  const mostrarEstado = curso.estado === "cursando" || curso.estado === "sin_seccion"

  function handleBodyClick() {
    if (tooltip.shouldSuppressClick()) return
    onToggleHighlight(curso.codigo)
  }

  return (
    <Card
      ref={(el) => registerCardRef(curso.codigo, el)}
      className={`gap-0 overflow-hidden border-t-4 py-0 transition-[opacity,box-shadow] hover:shadow-md ${area.borderClassName} ${
        isHighlighted ? `${area.badgeClassName} border-x-2 border-b-2 border-current` : ""
      } ${isDimmed ? "opacity-40" : ""}`}
    >
      <CardContent className="flex flex-1 flex-col gap-2 p-3">
        <Tooltip open={tooltip.open} onOpenChange={tooltip.onOpenChange}>
          <TooltipTrigger asChild>
            <div
              role="button"
              tabIndex={0}
              aria-pressed={isHighlighted}
              aria-label={`Ver prerrequisitos de ${curso.nombre}`}
              onClick={handleBodyClick}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault()
                  onToggleHighlight(curso.codigo)
                }
              }}
              onTouchStart={tooltip.onTouchStart}
              onTouchEnd={tooltip.onTouchEnd}
              onTouchCancel={tooltip.onTouchCancel}
              className="group -m-1 cursor-pointer space-y-1 rounded-md p-1"
            >
              {/* Metadatos en una sola línea de peso bajo. */}
              <div className="flex items-center justify-between gap-1.5 text-[11px] text-muted-foreground">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="font-mono font-medium text-foreground/80">
                    {curso.cursoRealCodigo ?? codigoVisible(curso.codigo)}
                  </span>
                  <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${area.dotClassName}`} />
                  {/* El texto del área no entra en 2 columnas de celular: ahí
                      queda el punto de color + la leyenda de áreas. */}
                  <span className="hidden truncate sm:inline">{area.label}</span>
                  {!esSlotOptativo && <span className="shrink-0">· {curso.creditos} cr</span>}
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  {showMoreRequirementsIcon && (
                    <Ellipsis className="size-3.5" aria-label="Tiene más prerrequisitos detrás" />
                  )}
                  {/* Pista visual de que tocar la tarjeta muestra los
                      prerrequisitos: aparece al pasar el mouse. */}
                  <Network className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100 max-md:hidden" />
                </span>
              </div>

              {/* 2 líneas reservadas: el pie queda alineado en toda la fila. */}
              <p className="line-clamp-2 min-h-[2lh] text-sm font-semibold leading-snug" title={curso.nombre}>
                {curso.nombre}
              </p>

              {(curso.cursoRealCodigo || otroPeriodo || mostrarEstado) && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                  {mostrarEstado && <EstadoBadge estado={curso.estado} />}
                  {curso.cursoRealCodigo && <span className="truncate">{curso.cursoRealNombre}</span>}
                  {otroPeriodo && <span>en {otroPeriodo}</span>}
                </div>
              )}
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <span className="flex items-center gap-1.5">
              <Network className="size-3.5" />
              Ver prerrequisitos
            </span>
          </TooltipContent>
        </Tooltip>

        <div className="mt-auto">
          <AprobadoAction curso={curso} pendiente={pendiente} onToggle={() => onToggleAprobado(curso)} />
        </div>
      </CardContent>
    </Card>
  )
}
