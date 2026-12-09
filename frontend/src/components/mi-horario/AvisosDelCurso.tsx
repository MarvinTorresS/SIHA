import { ClipboardCheck, MapPin, Video } from "lucide-react"
import { cuandoBloque, cuandoEvaluacion, dondeBloque, etiquetaBloque, etiquetaEvaluacion, nombreEvaluacion } from "@/lib/docencia"
import type { BloqueProfesor, CalendarioCiclo, EvaluacionPublica } from "@/types/docencia"

/**
 * Pie de la tarjeta de un curso en Mi Horario: lo que publicó su profesor.
 *
 * - Pareto: solo la PRÓXIMA evaluación (la que importa hoy); si hay más,
 *   un "+2 más" que se ven navegando las semanas de la grilla.
 * - Proximidad: la consulta del profesor va en la tarjeta de SU curso, no
 *   en la grilla (seis cursos × dos bloques llenarían la semana de cosas
 *   que no son clases).
 * - No dibuja nada si el profesor no publicó nada: sin "Sin evaluaciones"
 *   repetido en cada tarjeta (carga cognitiva).
 */
export function AvisosDelCurso({
  evaluaciones,
  bloques,
  calendario,
}: {
  /** Ya filtradas a este curso y desde la semana de hoy, en orden. */
  evaluaciones: EvaluacionPublica[]
  /** Horario publicado por el profesor de este curso. */
  bloques: BloqueProfesor[]
  calendario: CalendarioCiclo
}) {
  if (evaluaciones.length === 0 && bloques.length === 0) return null
  const [proxima, ...resto] = evaluaciones

  return (
    <div className="space-y-1.5 border-t border-border pt-2 text-xs">
      {proxima && (
        <p className="flex items-start gap-1.5">
          <ClipboardCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            <span className="font-semibold">{nombreEvaluacion(proxima)}</span>
            {proxima.titulo && <span className="text-muted-foreground"> ({etiquetaEvaluacion(proxima.tipo)})</span>}
            <span className="text-muted-foreground"> · {cuandoEvaluacion(calendario, proxima)}</span>
            {resto.length > 0 && <span className="text-muted-foreground"> · +{resto.length} más</span>}
          </span>
        </p>
      )}
      {bloques.map((b) => (
        <p key={b.id} className="flex items-start gap-1.5 text-muted-foreground">
          {b.modalidad === "virtual" ? (
            <Video className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          ) : (
            <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          )}
          <span>
            <span className="font-medium text-foreground">{etiquetaBloque(b.tipo)}</span> · {cuandoBloque(b)} ·{" "}
            {b.modalidad === "virtual" && b.enlace ? (
              // El enlace ya llega validado como http(s) por la API (ver validarBloque).
              <a href={b.enlace} target="_blank" rel="noopener noreferrer" className="font-medium text-foreground underline underline-offset-2">
                Entrar a la reunión
              </a>
            ) : (
              dondeBloque(b)
            )}
            {b.nota && <span className="block">{b.nota}</span>}
          </span>
        </p>
      ))}
    </div>
  )
}
