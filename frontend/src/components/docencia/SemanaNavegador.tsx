import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { MomentoCiclo } from "@/lib/docencia"

interface SemanaNavegadorProps {
  semana: number
  total: number
  /** "11 – 16 ene", o null si Banner no trae fechas. */
  rango: string | null
  /** Semana de hoy (null si hoy cae fuera del ciclo o no hay fechas). */
  semanaHoy: number | null
  momento: MomentoCiclo
  /** Cuántas evaluaciones hay en cada semana: un punto sobre su tramo. */
  evaluacionesPorSemana: Map<number, number>
  onChange: (semana: number) => void
  /** Acciones a la derecha de la misma franja (Agregar, descargar). */
  acciones?: React.ReactNode
}

/**
 * "‹ Semana 5 de 16 · 8 – 13 feb ›" + una barra fina de las semanas del ciclo.
 *
 * - Proximidad: flechas, número, fechas y barra van juntos, en una sola
 *   franja; antes eran una tarjeta aparte con leyenda propia.
 * - Reconocer en vez de recordar: la barra muestra dónde estás, qué ya
 *   pasó y qué semanas tienen evaluaciones (punto), sin leyenda: cada
 *   tramo dice lo suyo en el tooltip y al lector de pantalla.
 * - Efecto por defecto: arranca en la semana de hoy; "Hoy" solo aparece
 *   cuando te alejaste (divulgación progresiva).
 */
export function SemanaNavegador({
  semana,
  total,
  rango,
  semanaHoy,
  momento,
  evaluacionesPorSemana,
  onChange,
  acciones,
}: SemanaNavegadorProps) {
  const etiquetaRelativa =
    semanaHoy === null
      ? momento === "antes"
        ? "El ciclo aún no empieza"
        : momento === "despues"
          ? "Ciclo terminado"
          : null
      : semana === semanaHoy
        ? "Esta semana"
        : null

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onChange(semana - 1)}
          disabled={semana <= 1}
          aria-label="Semana anterior"
        >
          <ChevronLeft />
        </Button>
        <p className="min-w-[9.5rem] text-center" aria-live="polite">
          <span className="block text-sm font-semibold tabular-nums">
            Semana {semana} <span className="font-normal text-muted-foreground">de {total}</span>
          </span>
          {rango && <span className="block text-xs tabular-nums text-muted-foreground">{rango}</span>}
        </p>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onChange(semana + 1)}
          disabled={semana >= total}
          aria-label="Semana siguiente"
        >
          <ChevronRight />
        </Button>
        {etiquetaRelativa && (
          <span className="ml-1 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
            {etiquetaRelativa}
          </span>
        )}
        {semanaHoy !== null && semana !== semanaHoy && (
          <Button variant="outline" size="sm" className="ml-1" onClick={() => onChange(semanaHoy)}>
            Hoy
          </Button>
        )}
        {acciones && <div className="ml-auto flex items-center gap-2">{acciones}</div>}
      </div>

      {/* Barra de semanas: cada tramo es un botón (salto directo). */}
      <div className="flex gap-[3px]" role="group" aria-label="Semanas del ciclo">
        {Array.from({ length: total }, (_, i) => {
          const n = i + 1
          const evals = evaluacionesPorSemana.get(n) ?? 0
          const pasada = semanaHoy !== null ? n < semanaHoy : momento === "despues"
          const color =
            n === semana ? "bg-foreground" : pasada ? "bg-muted-foreground/45" : "bg-border"
          const etiqueta = [
            `Semana ${n}`,
            n === semanaHoy ? "esta semana" : null,
            evals ? `${evals} ${evals === 1 ? "evaluación" : "evaluaciones"}` : null,
          ]
            .filter(Boolean)
            .join(", ")
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(n)}
              title={etiqueta}
              aria-label={etiqueta}
              aria-current={n === semana ? "true" : undefined}
              className="group/tramo flex h-5 min-w-0 flex-1 cursor-pointer flex-col items-center justify-end gap-[3px] rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span
                aria-hidden
                className={`size-1 rounded-full ${evals ? "bg-foreground/70" : "bg-transparent"}`}
              />
              <span
                aria-hidden
                className={`block w-full rounded-full transition-colors group-hover/tramo:brightness-90 ${color} ${
                  n === semanaHoy ? "h-2" : "h-1.5"
                }`}
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}
