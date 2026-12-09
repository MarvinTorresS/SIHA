import { ClipboardCheck } from "lucide-react"
import { etiquetaEvaluacion, nombreEvaluacion } from "@/lib/docencia"
import type { Evaluacion } from "@/types/docencia"

export type EvaluacionEnGrilla = Pick<Evaluacion, "id" | "nrc" | "tipo" | "titulo" | "dia"> & { visible?: boolean }

/**
 * Evaluación en la fila de la fecha de la grilla. Negro sólido + ícono:
 * distinto de las clases (color de área) y del horario propio (punteado),
 * sin inventar un color nuevo. La comparten profesor y estudiante.
 */
export function EvaluacionChip({
  evaluacion,
  curso,
  onClick,
  accion = "editar",
}: {
  evaluacion: EvaluacionEnGrilla
  curso: string
  onClick?: () => void
  /** Qué hace al tocarlo, para el lector de pantalla ("editar", "ver el detalle"). */
  accion?: string
}) {
  const visible = evaluacion.visible ?? true
  const etiqueta = `${etiquetaEvaluacion(evaluacion.tipo)}: ${nombreEvaluacion(evaluacion)}, ${curso}${visible ? "" : ", privada"}`
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      title={etiqueta}
      aria-label={onClick ? `${etiqueta}. Tocá para ${accion}` : etiqueta}
      className={`flex h-6 w-full min-w-0 items-center gap-1 rounded-md px-1.5 text-left text-[11px] font-semibold ${
        onClick ? "cursor-pointer" : "cursor-default"
      } ${visible ? "bg-foreground text-background" : "border border-dashed border-foreground/60 text-foreground"}`}
    >
      <ClipboardCheck className="size-3 shrink-0" aria-hidden />
      {/* Sin título, "Parcial" solo no dice de qué curso: se suma el curso. */}
      <span className="truncate">{evaluacion.titulo || `${etiquetaEvaluacion(evaluacion.tipo)} · ${curso}`}</span>
    </button>
  )
}
