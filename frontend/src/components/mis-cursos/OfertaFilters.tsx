import { useEffect, useRef } from "react"
import { Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { EstadoTabs } from "@/components/mis-cursos/EstadoTabs"
import type { OfertaFilters as OfertaFiltersState } from "@/hooks/useOfertaFilters"

/**
 * Buscador del catálogo. En escritorio, la tecla "/" lo enfoca desde
 * cualquier parte (convención de GitHub, YouTube, Slack): encontrar un
 * curso cuesta un gesto, no un viaje con el mouse.
 */
export function OfertaSearch({
  filtros,
  className,
  shortcut = false,
}: {
  filtros: OfertaFiltersState
  className?: string
  shortcut?: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!shortcut) return
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const escribiendo = target?.closest("input, textarea, select, [contenteditable='true']")
      if (e.key === "/" && !escribiendo && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [shortcut])

  return (
    <div className={`relative ${className ?? ""}`}>
      <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={inputRef}
        value={filtros.busqueda}
        onChange={(e) => filtros.setBusqueda(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && filtros.setBusqueda("")}
        placeholder="Buscar curso por nombre o código"
        className="pl-8 pr-9"
        aria-label="Buscar curso"
      />
      {filtros.busqueda ? (
        <button
          type="button"
          aria-label="Limpiar búsqueda"
          onClick={() => filtros.setBusqueda("")}
          className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-muted"
        >
          <X className="size-3.5" />
        </button>
      ) : (
        shortcut && (
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-border bg-muted px-1.5 font-mono text-[10px] text-muted-foreground">
            /
          </kbd>
        )
      )}
    </div>
  )
}

/** Selector de área (compartido). */
export function AreaSelect({ filtros, className }: { filtros: OfertaFiltersState; className?: string }) {
  return (
    <Select value={filtros.filtroArea} onValueChange={filtros.setFiltroArea}>
      <SelectTrigger className={className} aria-label="Filtrar por área">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="todas">Todas las áreas</SelectItem>
        {filtros.areasDisponibles.map((area) => (
          <SelectItem key={area} value={area}>
            {area}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/**
 * Filtros del celular: buscador + área en una fila y, debajo, las MISMAS
 * pestañas de estado que en escritorio (deslizables). Antes eran dos
 * <Select>: había que abrir un menú para recordar qué opciones había;
 * ahora se ven todas con su contador (reconocer en vez de recordar).
 */
export function OfertaFilters({ filtros }: { filtros: OfertaFiltersState }) {
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <OfertaSearch filtros={filtros} className="min-w-0 flex-1" />
        <AreaSelect filtros={filtros} className="w-36 shrink-0" />
      </div>
      <EstadoTabs filtros={filtros} scrollable />
    </div>
  )
}
