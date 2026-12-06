import { CheckCircle2, Circle, ListChecks, Loader2 } from "lucide-react"
import { accionAprobado } from "@/lib/malla"
import type { CursoConProgreso } from "@/types/estudiante"

interface AprobadoActionProps {
  curso: CursoConProgreso
  pendiente: boolean
  onToggle: () => void
}

/**
 * La acción de "marcar aprobado", visible y siempre en el MISMO lugar: el
 * pie de cada tarjeta, como una franja de ancho completo.
 *
 * Por qué así:
 * - Reconocer en vez de recordar: dice lo que hace ("Marcar aprobado") en
 *   vez de un circulito que había que descubrir o un modo que había que
 *   recordar activar.
 * - Región común + proximidad: la franja tiene su propio fondo y vive
 *   separada del cuerpo de la tarjeta (que resalta prerrequisitos). Ya no
 *   compiten por el mismo espacio → no hay clics equivocados.
 * - Conexión uniforme: aprobado usa el mismo verde que la insignia
 *   "Aprobado", el progreso del ciclo y "En tu horario" de Mis Cursos.
 * - Ley de Fitts: franja ancha y alta (40px en celular) = blanco fácil.
 *
 * El verde depende SOLO de curso.estado === "aprobado" (una sola fuente
 * de verdad). La acción decide qué pasa al tocar, nunca cómo se pinta:
 * un slot ocupado por un curso que se está cursando dice "Marcar aprobado".
 */
export function AprobadoAction({ curso, pendiente, onToggle }: AprobadoActionProps) {
  const aprobado = curso.estado === "aprobado"
  const accion = accionAprobado(curso)

  const contenido = pendiente ? (
    <>
      <Loader2 className="size-4 animate-spin" />
      Guardando…
    </>
  ) : accion === "abrir-selector" ? (
    <>
      <ListChecks className="size-4 shrink-0" />
      {/* En 2 columnas de celular el texto largo se partía en 2 líneas. */}
      <span className="sm:hidden">Elegir curso</span>
      <span className="hidden sm:inline">Elegir cuál aprobé</span>
    </>
  ) : aprobado ? (
    <>
      <CheckCircle2 className="size-4 shrink-0" />
      <span className="truncate">Aprobado{curso.nota ? ` · ${curso.nota}` : ""}</span>
    </>
  ) : (
    <>
      <Circle className="size-4 shrink-0" />
      <span className="sm:hidden">Lo aprobé</span>
      <span className="hidden sm:inline">Marcar aprobado</span>
    </>
  )

  const estilo = pendiente
    ? "bg-muted/60 text-muted-foreground"
    : accion === "abrir-selector"
      ? "border border-dashed border-border text-foreground hover:bg-muted/60"
      : aprobado
        ? "bg-success-bg text-success hover:bg-success-bg/70"
        : "bg-muted/60 text-foreground hover:bg-muted"

  return (
    <button
      type="button"
      disabled={pendiente}
      aria-pressed={accion === "abrir-selector" ? undefined : aprobado}
      aria-label={
        accion === "abrir-selector"
          ? `Elegir qué curso aprobaste para ${curso.nombre}`
          : aprobado
            ? `${curso.nombre} está aprobado. Tocar para desmarcar`
            : `Marcar ${curso.nombre} como aprobado`
      }
      title={aprobado ? "Tocar para desmarcar" : undefined}
      onClick={(e) => {
        // El cuerpo de la tarjeta resalta prerrequisitos: este clic no debe
        // llegar hasta allá.
        e.stopPropagation()
        onToggle()
      }}
      className={`flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-xs font-semibold transition-colors max-md:h-10 disabled:cursor-wait ${estilo}`}
    >
      {contenido}
    </button>
  )
}
