import { resolverArea } from "@/lib/curso-area"

/**
 * Leyendas de la Malla, movidas desde MallaPage.tsx sin cambios de
 * comportamiento (las usan la vista propia y el plan de otra carrera).
 */

/** Qué significa cada línea al resaltar prerrequisitos. */
export function LeyendaLineasResaltado() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <span className="flex items-center gap-2">
        <svg width="24" height="10" className="shrink-0" aria-hidden="true">
          <line x1="0" y1="5" x2="24" y2="5" strokeWidth={2} className="stroke-prereq-link" />
        </svg>
        <span className="text-xs text-muted-foreground">Prerrequisito</span>
      </span>
      <span className="flex items-center gap-2">
        <svg width="24" height="10" className="shrink-0" aria-hidden="true">
          <line x1="0" y1="5" x2="24" y2="5" strokeWidth={2} strokeDasharray="4 3" className="stroke-prereq-link" />
        </svg>
        <span className="text-xs text-muted-foreground">Correquisito</span>
      </span>
    </div>
  )
}

/**
 * Leyenda de colores por área, solo < sm: ahí cada tarjeta muestra el
 * punto de color pero no el nombre del área (no entra en 2 columnas).
 * dotClassName es un literal de curso-area.ts: Tailwind solo genera clases
 * que aparecen tal cual en el código fuente.
 */
export function LeyendaAreas({ codigos }: { codigos: string[] }) {
  const areas = new Map<string, string>()
  for (const codigo of codigos) {
    const area = resolverArea(codigo)
    if (!areas.has(area.label)) areas.set(area.label, area.dotClassName)
  }
  if (areas.size === 0) return null

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-border bg-card px-3 py-2 sm:hidden">
      <span className="text-xs font-medium text-muted-foreground">Área:</span>
      {Array.from(areas).map(([label, dotClassName]) => (
        <span key={label} className="flex items-center gap-1.5">
          <span className={`size-2.5 shrink-0 rounded-full ${dotClassName}`} aria-hidden="true" />
          <span className="text-xs text-muted-foreground">{label}</span>
        </span>
      ))}
    </div>
  )
}
