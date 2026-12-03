import { useEffect, useState } from "react"
import { Clock, MapPin } from "lucide-react"
import { resolverArea, codigoVisible } from "@/lib/curso-area"
import { formatearTitulo } from "@/lib/texto"
import { calcularProximaClase, textoFalta, type ClaseSemanal } from "@/lib/schedule/proximaClase"

/**
 * "Tu próxima clase": una sola línea que responde lo que más se busca al
 * abrir el horario o el inicio (Pareto) — qué, cuándo y dónde — sin tener
 * que recorrer la semana con la vista (Tesler: el sistema hace el cálculo).
 * Mismo componente en Mi Horario y en el Dashboard (similitud).
 */
export function ProximaClaseCard({ clases, className }: { clases: ClaseSemanal[]; className?: string }) {
  // Se recalcula cada minuto: "en 25 min" no debe quedarse congelado si la
  // pestaña queda abierta.
  const [ahora, setAhora] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setAhora(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])
  const proxima = calcularProximaClase(clases, ahora)
  if (!proxima) return null
  const { clase, enCurso, cuando, minutosParaEmpezar } = proxima
  const area = resolverArea(clase.codigoCurso)
  const falta = textoFalta(minutosParaEmpezar)

  return (
    <section
      aria-label="Tu próxima clase"
      className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card px-4 py-3 shadow-sm ${
        enCurso ? "border-success/40" : "border-border"
      } ${className ?? ""}`}
    >
      <span
        className={`flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold ${
          enCurso ? "bg-success-bg text-success" : "bg-muted text-foreground"
        }`}
      >
        {enCurso && <span className="size-1.5 animate-pulse rounded-full bg-success motion-reduce:animate-none" />}
        {enCurso ? "En clase ahora" : `Próxima · ${cuando}`}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span aria-hidden className={`size-2 shrink-0 rounded-full ${area.dotClassName}`} />
        <span className="truncate font-semibold">{formatearTitulo(clase.titulo)}</span>
        <span className="hidden shrink-0 font-mono text-xs text-muted-foreground sm:inline">
          {codigoVisible(clase.codigoCurso)}
        </span>
      </span>
      <span className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <span className="flex items-center gap-1 tabular-nums">
          <Clock className="size-3.5" />
          {clase.horaInicio}–{clase.horaFin}
          {falta && <span className="text-foreground"> · {falta}</span>}
        </span>
        {clase.aula && (
          <span className="flex items-center gap-1">
            <MapPin className="size-3.5" />
            {clase.aula}
          </span>
        )}
      </span>
    </section>
  )
}
