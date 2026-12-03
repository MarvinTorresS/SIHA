import { Ellipsis, Network } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useLongPressTooltip } from "@/hooks/useLongPressTooltip"
import { resolverArea, codigoVisible } from "@/lib/curso-area"
import type { MallaCurso } from "@/types/malla"

/**
 * Tarjeta del plan de estudios plano (sin progreso): se usa cuando la
 * carrera elegida en el selector no es la del estudiante, así que no hay
 * historial del que sacar estado. Movida desde MallaPage.tsx sin cambios.
 */
interface CursoPlanCardProps {
  curso: MallaCurso
  onToggleHighlight: (codigo: string) => void
  registerCardRef: (codigo: string, el: HTMLElement | null) => void
  isHighlighted: boolean
  isDimmed: boolean
  showMoreRequirementsIcon: boolean
}

export function CursoPlanCard({
  curso,
  onToggleHighlight,
  registerCardRef,
  isHighlighted,
  isDimmed,
  showMoreRequirementsIcon,
}: CursoPlanCardProps) {
  const area = resolverArea(curso.code)
  const tooltip = useLongPressTooltip(isHighlighted)

  return (
    <Tooltip open={tooltip.open} onOpenChange={tooltip.onOpenChange}>
      <TooltipTrigger asChild>
        <Card
          ref={(el) => registerCardRef(curso.code, el)}
          role="button"
          tabIndex={0}
          onClick={() => {
            if (tooltip.shouldSuppressClick()) return
            onToggleHighlight(curso.code)
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault()
              onToggleHighlight(curso.code)
            }
          }}
          onTouchStart={tooltip.onTouchStart}
          onTouchEnd={tooltip.onTouchEnd}
          onTouchCancel={tooltip.onTouchCancel}
          className={`cursor-pointer border-t-4 transition-[opacity,box-shadow] ${area.borderClassName} ${
            isHighlighted
              ? `${area.badgeClassName} border-x-2 border-b-2 border-current`
              : ""
          } ${isDimmed ? "opacity-40" : ""}`}
        >
          <CardContent className="p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Badge variant="outline" className="text-xs font-mono">
                {codigoVisible(curso.code)}
              </Badge>
              {/* Mismo criterio que CursoCard (progreso propio) más
                  arriba: texto oculto <sm, el borde superior de 4px +
                  la leyenda compensan. */}
              <Badge
                className={`hidden text-xs border-transparent sm:inline-flex ${area.badgeClassName}`}
              >
                {area.label}
              </Badge>
              {showMoreRequirementsIcon && (
                <Ellipsis
                  className="size-3.5 shrink-0 text-muted-foreground"
                  aria-label="Tiene más prerrequisitos detrás"
                />
              )}
            </div>

            <p className="text-sm font-semibold leading-tight">{curso.name}</p>

            <div className="text-xs text-muted-foreground pt-1 border-t border-border/60">
              {curso.credits} créditos
            </div>
          </CardContent>
        </Card>
      </TooltipTrigger>
      <TooltipContent>
        <span className="flex items-center gap-1.5">
          <Network className="size-3.5" />
          Ver prerrequisitos
        </span>
      </TooltipContent>
    </Tooltip>
  )
}
