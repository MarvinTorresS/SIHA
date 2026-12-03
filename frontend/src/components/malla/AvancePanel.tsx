import { CheckCheck, Circle, Info } from "lucide-react"
import { AvanceResumen } from "@/components/shared/AvanceResumen"
import { porcentajeDeAvance } from "@/lib/malla"
import { EstadoBadge, ESTADOS_CURSO } from "@/components/shared/EstadoBadge"
import { SmoothCollapse } from "@/components/shared/SmoothCollapse"
import { LeyendaLineasResaltado } from "@/components/malla/MallaLeyendas"
import type { EstadoCursoProgreso, MallaProgresoResponse } from "@/types/estudiante"

interface AvancePanelProps {
  progreso: MallaProgresoResponse
  conteo: Record<EstadoCursoProgreso, number>
  /** Hay un curso con prerrequisitos resaltados: se muestra qué significa
   * cada línea (y solo entonces). */
  resaltadoActivo: boolean
}

/**
 * "Tu avance": antes eran dos tarjetas grandes (Avance + Estado de cursos,
 * con la leyenda de líneas siempre visible). Ahora es UNA región:
 * porcentaje + barra + métricas + estados en una fila de chips.
 * - Carga cognitiva / Pareto: lo que más se mira (cuánto llevo) arriba y
 *   grande; el resto en una línea.
 * - Divulgación progresiva: la leyenda de líneas aparece solo mientras hay
 *   un resaltado de prerrequisitos (antes ocupaba espacio siempre).
 * - Paradoja del usuario activo: si todavía no marcó nada, la ayuda para
 *   empezar aparece aquí mismo, y desaparece sola al primer curso.
 */
export function AvancePanel({ progreso, conteo, resaltadoActivo }: AvancePanelProps) {
  const { creditosAprobados, creditosTotalesCarrera, cursosAprobados, cursosTotales } = progreso.resumen
  const porcentaje = porcentajeDeAvance(creditosAprobados, creditosTotalesCarrera)
  const creditosPendientes = creditosTotalesCarrera - creditosAprobados
  const sinEmpezar = cursosAprobados === 0

  return (
    <section aria-label="Tu avance" className="rounded-xl border border-border bg-card p-4 shadow-sm">
      <AvanceResumen
        porcentaje={porcentaje}
        metricas={[
          { valor: creditosAprobados, etiqueta: "créditos aprobados" },
          { valor: creditosPendientes, etiqueta: "créditos pendientes" },
          { valor: `${cursosAprobados}/${cursosTotales}`, etiqueta: "cursos" },
        ]}
      />

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border/60 pt-3">
        <ul className="flex flex-wrap items-center gap-x-3 gap-y-1.5" aria-label="Cursos por estado">
          {ESTADOS_CURSO.map((estado) => (
            <li key={estado} className="flex items-center gap-1.5">
              <EstadoBadge estado={estado} />
              <span className="font-mono text-xs text-muted-foreground">{conteo[estado]}</span>
            </li>
          ))}
        </ul>
        <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
          <Info className="size-3" />
          Según lo que marcaste aquí, no el sistema oficial
        </p>
      </div>

      <SmoothCollapse open={resaltadoActivo}>
        <div className="mt-3 border-t border-border/60 pt-3">
          <LeyendaLineasResaltado />
        </div>
      </SmoothCollapse>

      <SmoothCollapse open={sinEmpezar}>
        <div className="mt-3 flex gap-2.5 rounded-lg bg-muted/60 p-3 text-sm">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-background">
            <Circle className="size-4 text-muted-foreground" />
          </span>
          <div className="space-y-0.5">
            <p className="font-medium">Empezá marcando lo que ya aprobaste</p>
            <p className="text-xs text-muted-foreground">
              Tocá <span className="font-medium text-foreground">Marcar aprobado</span> en cada curso, o{" "}
              <span className="inline-flex items-center gap-0.5 font-medium text-foreground">
                <CheckCheck className="size-3" />
                Marcar ciclo completo
              </span>{" "}
              en los ciclos que terminaste. Solo los aprobados cuentan como prerrequisito al planificar.
            </p>
          </div>
        </div>
      </SmoothCollapse>
    </section>
  )
}
