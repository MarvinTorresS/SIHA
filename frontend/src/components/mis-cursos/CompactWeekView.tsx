import { useState } from "react"
import { ChevronDown } from "lucide-react"
import { WeekGrid, type WeekGridProps } from "@/components/mis-cursos/WeekGrid"
import { SmoothCollapse } from "@/components/shared/SmoothCollapse"

interface CompactWeekViewProps extends WeekGridProps {
  /** Resumen junto al título (en Mis Cursos: <MetricasHorario size="sm" />). */
  summary: React.ReactNode
  /** Acciones a la derecha (ej. descargar PNG). */
  actions?: React.ReactNode
}

/**
 * Semana COMPACTA del celular: encabezado plegable ("Tu horario" + resumen
 * + acciones) sobre la grilla compartida WeekGrid, todo dentro de una
 * misma tarjeta (región común), igual que el panel de escritorio.
 */
export function CompactWeekView({ summary, actions, ...gridProps }: CompactWeekViewProps) {
  const [expanded, setExpanded] = useState(true)

  return (
    <section aria-label="Tu horario" className="rounded-xl border border-border bg-card p-2 shadow-sm">
      <div className="flex items-center gap-2 px-1 pb-1">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label={expanded ? "Ocultar la semana" : "Mostrar la semana"}
          className="flex min-h-9 shrink-0 items-center gap-1.5 text-left"
        >
          <ChevronDown className={`size-4 shrink-0 transition-transform ${expanded ? "" : "-rotate-90"}`} />
          <span className="text-sm font-semibold">Tu horario</span>
        </button>
        <div className="flex-1" />
        {actions}
      </div>
      {/* Las métricas en su propia fila: en 360px no caben junto al título
          sin cortarse, y cortadas no sirven. Visibles aun con la semana
          plegada (lo esencial nunca se esconde). */}
      <div className="px-1 pb-2">{summary}</div>

      <SmoothCollapse open={expanded}>
        <WeekGrid {...gridProps} />
      </SmoothCollapse>
    </section>
  )
}
