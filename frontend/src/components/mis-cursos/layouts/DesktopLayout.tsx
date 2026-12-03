import { CursoOfertaGrid, OfertaEstado } from "@/components/mis-cursos/CursoOfertaGrid"
import { EstadoTabs } from "@/components/mis-cursos/EstadoTabs"
import { HorarioPanel } from "@/components/mis-cursos/HorarioPanel"
import { AreaSelect, OfertaSearch } from "@/components/mis-cursos/OfertaFilters"
import { PeriodoSelect } from "@/components/shared/PeriodoSelect"
import { CompactingStickyLayout } from "@/components/shared/CompactingSticky"
import type { MisCursosViewModel } from "@/hooks/useMisCursos"

// items-start: cada tarjeta mide lo suyo. La simetría la da la estructura
// idéntica de la tarjeta cerrada (ver CursoOfertaCard), no el estirarlas:
// estirar dejaba huecos en las vecinas de una tarjeta abierta.
const GRID = "grid grid-cols-2 items-start gap-4 2xl:grid-cols-3"

/**
 * Mis Cursos en escritorio (≥ xl) — antes "opción B".
 *
 * Dos zonas, en el orden en que se piensa la tarea:
 *   1. El horario (arriba, fijo al hacer scroll): el RESULTADO siempre a
 *      la vista mientras se elige.
 *   2. El catálogo (abajo, a todo el ancho): de dónde salen los cursos.
 * Cada zona es su propia región visual; la barra de filtros va pegada al
 * catálogo que filtra (proximidad), no al horario.
 */
export function DesktopLayout({ vm }: { vm: MisCursosViewModel }) {
  return (
    <CompactingStickyLayout
      className="space-y-5"
      before={
        <PeriodoSelect
          periodos={vm.periodos}
          periodo={vm.periodo}
          onChange={vm.setPeriodo}
          isLoading={vm.isLoadingPeriodos}
          className="max-w-xs"
        />
      }
      // -mx/px: el fondo opaco cubre todo el ancho al pegarse, para que las
      // tarjetas no se vean pasar por los costados.
      stickyClassName="z-20 -mx-6 bg-background/90 px-6 pb-3 pt-2 backdrop-blur-md"
      sticky={(compacto) => <HorarioPanel vm={vm} compacto={compacto} />}
    >

      <section aria-label="Catálogo de cursos" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-2">
            <h2 className="text-base font-semibold">Cursos de {vm.periodo?.nombre ?? "este ciclo"}</h2>
            <EstadoTabs filtros={vm.filtros} />
          </div>
          <div className="flex items-center gap-2">
            <OfertaSearch filtros={vm.filtros} className="w-80" shortcut />
            <AreaSelect filtros={vm.filtros} className="w-48" />
          </div>
        </div>

        <OfertaEstado vm={vm} skeletonClassName={GRID} />
        <CursoOfertaGrid cursos={vm.filtros.cursosFiltrados} vm={vm} className={GRID} />
      </section>
    </CompactingStickyLayout>
  )
}
