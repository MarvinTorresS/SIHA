import { OPCIONES_ESTADO, type OfertaFilters } from "@/hooks/useOfertaFilters"

/**
 * Filtro de estado como control segmentado con contador. Todas las
 * opciones a la vista con su número ("Ofertados 12 · Aprobados 20"):
 * se reconocen en vez de tener que recordar qué había dentro de un menú.
 */
export function EstadoTabs({ filtros, scrollable = false }: { filtros: OfertaFilters; scrollable?: boolean }) {
  return (
    <div
      role="tablist"
      aria-label="Filtrar por estado"
      // En el celular no hay ancho para las 4: en vez de partirlas en dos
      // filas (o esconderlas en un menú), se desliza en horizontal.
      className={`gap-0.5 rounded-lg border border-border bg-muted/60 p-0.5 ${
        scrollable ? "flex w-full flex-nowrap overflow-x-auto [scrollbar-width:none]" : "inline-flex flex-wrap"
      }`}
    >
      {OPCIONES_ESTADO.map((t) => {
        const activa = filtros.filtroEstado === t.value
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={activa}
            onClick={() => filtros.setFiltroEstado(t.value)}
            className={`flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors ${
              activa ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
            <span
              className={`min-w-5 rounded-full px-1.5 text-center text-[11px] tabular-nums ${
                activa ? "bg-foreground text-background" : "bg-background/80 text-muted-foreground"
              }`}
            >
              {t.contar(filtros.conteoPorEstado)}
            </span>
          </button>
        )
      })}
    </div>
  )
}
