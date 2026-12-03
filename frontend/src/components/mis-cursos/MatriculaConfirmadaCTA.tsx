import { Link } from "react-router-dom"
import { CheckCircle2, ChevronRight } from "lucide-react"
import { DownloadScheduleButton } from "@/components/shared/DownloadScheduleButton"
import type { MisCursosViewModel } from "@/hooks/useMisCursos"

/**
 * Regla del pico y el final: lo último que el estudiante ve de la tarea
 * define cómo la recuerda. En vez de un aviso genérico, un cierre claro:
 * qué quedó registrado y los dos siguientes pasos naturales.
 *
 * Mismo componente en escritorio (dentro del panel del horario) y en el
 * celular (sobre la semana compacta): `compact` solo apila los botones.
 */
export function MatriculaExito({ vm, compact = false }: { vm: MisCursosViewModel; compact?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center gap-3 bg-success-bg/60 ${compact ? "rounded-xl p-3" : "px-4 py-4"}`}>
      <span
        className={`flex shrink-0 items-center justify-center rounded-full bg-success text-success-foreground ${
          compact ? "size-8" : "size-10"
        }`}
      >
        <CheckCircle2 className={compact ? "size-5" : "size-6"} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Matrícula registrada</p>
        <p className="text-sm text-muted-foreground">
          {vm.resumen.cursos} {vm.resumen.cursos === 1 ? "curso" : "cursos"} · {vm.resumen.creditos} créditos en{" "}
          {vm.periodo?.nombre}. Quedaron como "Cursando".
        </p>
      </div>
      <div className={`flex items-center gap-2 ${compact ? "w-full justify-end" : ""}`}>
        <DownloadScheduleButton {...vm.descarga} compact={compact} />
        <Link
          to="/horario"
          className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Ver mi horario <ChevronRight className="size-4" />
        </Link>
      </div>
    </div>
  )
}
