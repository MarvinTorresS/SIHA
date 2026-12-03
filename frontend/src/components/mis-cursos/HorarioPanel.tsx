import { useMemo, useState } from "react"
import { ChevronDown, Maximize2, Minimize2, MousePointerClick, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ConfirmarMatriculaButton } from "@/components/mis-cursos/ConfirmarMatriculaButton"
import { MatriculaExito } from "@/components/mis-cursos/MatriculaConfirmadaCTA"
import { MetricasHorario } from "@/components/mis-cursos/MetricasHorario"
import { WeekGrid } from "@/components/mis-cursos/WeekGrid"
import { SmoothCollapse } from "@/components/shared/SmoothCollapse"
import { SMOOTH } from "@/lib/motion"
import { DownloadScheduleButton } from "@/components/shared/DownloadScheduleButton"
import { resolverArea } from "@/lib/curso-area"
import { useHorarioStore } from "@/store/horarioStore"
import { useResaltadoStore } from "@/store/resaltadoStore"
import type { MisCursosViewModel } from "@/hooks/useMisCursos"

/**
 * Panel del horario de escritorio: TODO lo del horario vive dentro de una
 * misma tarjeta (región común): métricas, cursos elegidos, la semana y la
 * acción final. Así el estudiante entiende sin leer que "esto es mi
 * horario y aquí se confirma".
 *
 * Orden de izquierda a derecha en el encabezado (posición serial):
 * título → métricas → descargar → CONFIRMAR al final, donde termina la
 * lectura y donde se busca "el siguiente paso".
 *
 * `compacto` = el panel ya quedó pegado bajo el header (el estudiante está
 * recorriendo el catálogo). Ahí pasa a modo "mini": misma semana, menos de
 * la mitad de alto, sin chips ni leyenda. El resultado sigue a la vista
 * (vista previa, choques) y el catálogo recupera el espacio. Un botón
 * permite ampliarla a mano sin volver arriba.
 */
export function HorarioPanel({ vm, compacto = false }: { vm: MisCursosViewModel; compacto?: boolean }) {
  const [abierto, setAbierto] = useState(true)
  const [ampliado, setAmpliado] = useState(false)
  const highlight = useResaltadoStore((s) => s.codigoCurso)
  const pulse = useResaltadoStore((s) => s.recienAgregado)
  const { recienConfirmada } = vm.matricula

  // Ampliar a mano es temporal: al volver arriba, todo vuelve a lo normal.
  // (Patrón "ajustar estado durante el render" de React, sin useEffect.)
  const [compactoPrevio, setCompactoPrevio] = useState(compacto)
  if (compacto !== compactoPrevio) {
    setCompactoPrevio(compacto)
    if (!compacto) setAmpliado(false)
  }
  const mini = compacto && !ampliado

  return (
    <section
      aria-label="Tu horario"
      className={`overflow-hidden rounded-xl border bg-card shadow-sm ${
        recienConfirmada ? "border-success/40" : "border-border"
      }`}
    >
      {recienConfirmada ? (
        <MatriculaExito vm={vm} />
      ) : (
        <Encabezado
          vm={vm}
          abierto={abierto}
          onToggle={() => setAbierto((v) => !v)}
          mini={mini}
          compacto={compacto}
          onToggleAmpliar={() => setAmpliado((v) => !v)}
        />
      )}

      {/* Nada se monta/desmonta de golpe: plegar la semana, pasar a mini o
          ampliar se animan con SmoothCollapse y la misma curva (SMOOTH). */}
      <SmoothCollapse open={abierto || recienConfirmada}>
        <div className={`px-4 transition-[padding] ${SMOOTH} ${mini ? "pb-2" : "pb-3"}`}>
          <SmoothCollapse open={!mini}>
            <CursosElegidos vm={vm} />
          </SmoothCollapse>
          <WeekGrid
            density="comfortable"
            collapsed={mini}
            showLegend={!mini}
            sections={vm.draft.displaySections}
            conflictsByNrc={vm.draft.conflictsByNrc}
            previewNrc={vm.draft.previewNrc}
            highlightCodigo={highlight}
            pulse={pulse}
            emptyHint={
              // Paradoja del usuario activo: nadie lee instrucciones antes
              // de empezar, así que la ayuda aparece JUSTO donde se mira,
              // y solo mientras hace falta (desaparece con el 1er curso).
              <div className="rounded-lg border border-border bg-background/95 px-4 py-3 text-center shadow-sm">
                <MousePointerClick className="mx-auto mb-1 size-5 text-muted-foreground" />
                <p className="text-sm font-medium">Tu semana está vacía</p>
                <p className="text-xs text-muted-foreground">Pasá el mouse por una sección del catálogo para verla aquí</p>
              </div>
            }
          />
        </div>
      </SmoothCollapse>
    </section>
  )
}

function Encabezado({
  vm,
  abierto,
  onToggle,
  mini,
  compacto,
  onToggleAmpliar,
}: {
  vm: MisCursosViewModel
  abierto: boolean
  onToggle: () => void
  mini: boolean
  compacto: boolean
  onToggleAmpliar: () => void
}) {
  return (
    <div className={`flex flex-wrap items-center gap-x-6 gap-y-2 px-4 transition-[padding] ${SMOOTH} ${mini ? "py-2" : "py-3"}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={abierto}
        className="flex items-center gap-2 text-left"
        title={abierto ? "Ocultar la semana" : "Mostrar la semana"}
      >
        <ChevronDown className={`size-4 text-muted-foreground transition-transform ${abierto ? "" : "-rotate-90"}`} />
        <span>
          <span className="block text-base font-semibold leading-tight">Tu horario</span>
          <SmoothCollapse open={!mini}>
            <span className="block text-xs text-muted-foreground">{vm.periodo?.nombre ?? "…"} · borrador</span>
          </SmoothCollapse>
        </span>
      </button>

      {/* Métricas agrupadas (proximidad): se leen como un solo bloque. */}
      <MetricasHorario resumen={vm.resumen} />

      <div className="ml-auto flex items-center gap-2">
        {compacto && abierto && (
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-muted-foreground"
            onClick={onToggleAmpliar}
            aria-pressed={!mini}
          >
            {mini ? <Maximize2 className="size-3.5" /> : <Minimize2 className="size-3.5" />}
            {mini ? "Ampliar semana" : "Reducir"}
          </Button>
        )}
        <DownloadScheduleButton {...vm.descarga} />
        <ConfirmarMatriculaButton vm={vm} />
      </div>
    </div>
  )
}

/**
 * Chips SOLO de los cursos del borrador (lo que todavía se puede quitar),
 * con el color de área de su tarjeta y su bloque (conexión uniforme).
 * Pasar el mouse por un chip resalta sus bloques; la "x" lo quita.
 *
 * Los matriculados NO llevan chip: ya se ven en la semana y no se pueden
 * quitar desde aquí, así que un chip con candado solo repetía información
 * (carga cognitiva) y ocupaba una o dos filas del panel fijo.
 */
function CursosElegidos({ vm }: { vm: MisCursosViewModel }) {
  const seccionesFijas = useHorarioStore((s) => s.seccionesFijas)
  const removerSeccionManual = useHorarioStore((s) => s.removerSeccionManual)
  const resaltar = useResaltadoStore((s) => s.resaltar)

  // OJO: seccionesFijas es un Map indexado por CÓDIGO DE CURSO (ver
  // cargarSeccionesFijas), no por NRC. Por eso se arma aparte el set de
  // NRCs para separar matriculados de borrador.
  const nrcsFijos = useMemo(() => new Set([...seccionesFijas.values()].map((s) => s.nrc)), [seccionesFijas])
  const secciones = vm.draft.draftSections.filter((s) => !nrcsFijos.has(s.nrc))
  if (secciones.length === 0) return null

  return (
    <ul className="flex flex-wrap gap-1.5 pb-2" aria-label="Cursos en tu horario">
      {secciones.map((s) => {
        const choca = (vm.draft.conflictsByNrc.get(s.nrc) ?? []).length > 0
        const area = resolverArea(s.codigoCurso)
        return (
          <li
            key={s.nrc}
            onPointerEnter={() => resaltar(s.codigoCurso)}
            onPointerLeave={() => resaltar(null)}
            className={`flex h-7 items-center gap-1.5 rounded-full border pl-2.5 pr-1 text-xs font-medium ${choca ? "border-warning bg-warning-bg text-warning" : "border-border bg-background"}`}
          >
            <span aria-hidden className={`size-2 rounded-full ${area.dotClassName}`} />
            <span className="max-w-56 truncate">{s.titulo}</span>
            <button
              type="button"
              aria-label={`Quitar ${s.titulo} del horario`}
              onClick={() => removerSeccionManual(s.nrc)}
              className="flex size-5 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-3" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}
