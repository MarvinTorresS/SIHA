import { MousePointerClick } from "lucide-react"
import { CompactWeekView } from "@/components/mis-cursos/CompactWeekView"
import { ConfirmarMatriculaButton } from "@/components/mis-cursos/ConfirmarMatriculaButton"
import { CursoOfertaGrid, OfertaEstado } from "@/components/mis-cursos/CursoOfertaGrid"
import { MatriculaExito } from "@/components/mis-cursos/MatriculaConfirmadaCTA"
import { MetricasHorario } from "@/components/mis-cursos/MetricasHorario"
import { OfertaFilters } from "@/components/mis-cursos/OfertaFilters"
import { DownloadScheduleButton } from "@/components/shared/DownloadScheduleButton"
import { PeriodoSelect } from "@/components/shared/PeriodoSelect"
import { useResaltadoStore } from "@/store/resaltadoStore"
import { CompactingStickyLayout } from "@/components/shared/CompactingSticky"
import type { MisCursosViewModel } from "@/hooks/useMisCursos"

/**
 * < xl (celular/tablet). Misma estructura mental que el escritorio, en
 * vertical:
 *   1. Ciclo
 *   2. Tu horario (fijo bajo el header, plegable)  ← el resultado
 *   3. Filtros + catálogo                          ← de dónde salen los cursos
 *   4. Barra "Confirmar" al pie                    ← el paso final
 * Usa los MISMOS componentes que el escritorio (métricas, pestañas,
 * tarjeta, cierre de matrícula): lo aprendido en una vista sirve en la otra.
 */
export function MobileLayout({ vm }: { vm: MisCursosViewModel }) {
  const highlight = useResaltadoStore((s) => s.codigoCurso)
  const pulse = useResaltadoStore((s) => s.recienAgregado)
  const hayPendientes = vm.matricula.pendientes > 0

  return (
    // pb extra solo si la barra inferior está visible, para que no tape la
    // última tarjeta.
    <CompactingStickyLayout
      className={`space-y-3 ${hayPendientes ? "pb-20" : ""}`}
      before={
        <PeriodoSelect
          periodos={vm.periodos}
          periodo={vm.periodo}
          onChange={vm.setPeriodo}
          isLoading={vm.isLoadingPeriodos}
        />
      }
      // Igual que en escritorio: al recorrer el catálogo, la semana pegada
      // arriba se colapsa y deja más pantalla para las tarjetas.
      // -mx-4/px-4: el fondo opaco cubre todo el ancho al pegarse.
      stickyClassName="z-20 -mx-4 bg-background px-4 pb-2 pt-1"
      sticky={(stuck) =>
        vm.matricula.recienConfirmada ? (
          <MatriculaExito vm={vm} compact />
        ) : (
          <CompactWeekView
            sections={vm.draft.displaySections}
            conflictsByNrc={vm.draft.conflictsByNrc}
            previewNrc={vm.draft.previewNrc}
            collapsed={stuck}
            showLegend={!stuck}
            highlightCodigo={highlight}
            pulse={pulse}
            summary={<MetricasHorario resumen={vm.resumen} size="sm" />}
            actions={<DownloadScheduleButton compact {...vm.descarga} />}
            emptyHint={
              // Ayuda donde se mira y solo mientras hace falta.
              <p className="flex items-center gap-1.5 rounded-md border border-border bg-background/95 px-2.5 py-1.5 text-xs text-muted-foreground shadow-sm">
                <MousePointerClick className="size-3.5" />
                Tocá una sección para verla aquí
              </p>
            }
          />
        )
      }
    >
      <OfertaFilters filtros={vm.filtros} />
      <OfertaEstado vm={vm} />
      <CursoOfertaGrid cursos={vm.filtros.cursosFiltrados} vm={vm} className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2" />

      {hayPendientes && <BarraConfirmar vm={vm} />}
    </CompactingStickyLayout>
  )
}

/**
 * Barra fija al pie, justo encima de la navegación inferior:
 * - Posición serial: confirmar es el ÚLTIMO paso, y queda al final.
 * - Zona del pulgar: se alcanza sin estirar la mano (antes vivía arriba,
 *   en el header, el punto más difícil de tocar con una mano).
 * - Divulgación progresiva: solo aparece cuando hay algo que confirmar.
 */
function BarraConfirmar({ vm }: { vm: MisCursosViewModel }) {
  return (
    <div
      // 4rem = alto de BottomNav (solo < md); en tablet no hay BottomNav y
      // el sidebar ocupa w-64 a la izquierda.
      className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-border bg-background/95 px-4 py-2.5 backdrop-blur-md md:bottom-0 md:left-64"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">
            {vm.matricula.pendientes} {vm.matricula.pendientes === 1 ? "curso" : "cursos"}
          </span>{" "}
          sin confirmar · {vm.resumen.creditos} cr
        </p>
        <ConfirmarMatriculaButton vm={vm} size="default" className="shrink-0" />
      </div>
    </div>
  )
}
