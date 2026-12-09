import { useEffect, useState } from "react"
import { CalendarClock, ClipboardCheck, Loader2, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { FormBloque } from "@/components/docencia/FormBloque"
import { FormEvaluacion } from "@/components/docencia/FormEvaluacion"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"
import type { Guardado } from "@/hooks/useAgendaDocencia"
import { bloqueNuevo, choquesDeBloque, evaluacionNueva, normalizarBloque } from "@/lib/docencia"
import { toMinutes } from "@/lib/schedule/conflicts"
import type { BloquePersonal, CalendarioCiclo, DiaSemana } from "@/types/docencia"
import type { Seccion } from "@/types/seccion"

/** Qué se está editando; null = cerrado. `id` null = nuevo. */
export type EdicionAbierta = Guardado | null

interface EditorPlanificacionProps {
  edicion: EdicionAbierta
  onClose: () => void
  onGuardar: (g: Guardado) => Promise<boolean>
  onEliminar: (g: Guardado & { id: number }) => Promise<boolean>
  guardando: boolean
  secciones: Seccion[]
  bloques: BloquePersonal[]
  calendario: CalendarioCiclo
  /** Semana que se está mirando: la evaluación nueva arranca ahí. */
  semana: number
  /** Día de hoy si se mira la semana actual (para no proponer un día que ya pasó). */
  desdeDia: DiaSemana | null
}

/**
 * UN solo panel para agregar o editar cualquier cosa de la semana
 * (antes: dos botones y dos formularios distintos).
 *
 * - Ley de Tesler / carga cognitiva: una sola puerta ("Agregar"); adentro,
 *   un selector de dos opciones decide qué formulario se ve.
 * - Paradoja del usuario activo: nadie lee instrucciones; el panel llega
 *   lleno con valores razonables y el botón Guardar habilitado desde el
 *   primer segundo. Ley de Parkinson: la tarea dura lo que dura revisar.
 * - En el celular sube desde abajo (alcance del pulgar); en escritorio
 *   entra por la derecha sin tapar la semana.
 */
export function EditorPlanificacion({
  edicion,
  onClose,
  onGuardar,
  onEliminar,
  guardando,
  secciones,
  bloques,
  calendario,
  semana,
  desdeDia,
}: EditorPlanificacionProps) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  // Copia local editable: no se guarda nada hasta tocar "Guardar".
  const [borrador, setBorrador] = useState<Guardado | null>(edicion)
  useEffect(() => setBorrador(edicion), [edicion])

  const abierto = edicion !== null
  const esNuevo = borrador?.id === null
  const puedeCambiarTipo = esNuevo && secciones.length > 0

  // Al cambiar de "Horario propio" a "Evaluación" se arranca con los
  // valores por defecto de la otra pestaña (no se arrastran campos que no
  // aplican); al volver, se recupera lo que traía el panel al abrirse
  // (ej. el día y la hora del espacio tocado en la grilla).
  function cambiarKind(kind: Guardado["kind"]) {
    if (!borrador || borrador.kind === kind) return
    if (edicion?.kind === kind) return setBorrador(edicion)
    setBorrador(
      kind === "bloque"
        ? { kind, id: null, datos: bloqueNuevo(desdeDia ?? "Lunes", "10:00", secciones[0]?.nrc ?? null) }
        : { kind, id: null, datos: evaluacionNueva(secciones, semana, undefined, desdeDia) }
    )
  }

  const invalido =
    !borrador ||
    (borrador.kind === "bloque" && toMinutes(borrador.datos.horaFin) <= toMinutes(borrador.datos.horaInicio)) ||
    (borrador.kind === "evaluacion" && borrador.datos.nrc === "")

  async function guardar() {
    if (!borrador || invalido) return
    const aGuardar = borrador.kind === "bloque" ? { ...borrador, datos: normalizarBloque(borrador.datos) } : borrador
    if (await onGuardar(aGuardar)) onClose()
  }

  async function eliminar() {
    if (!borrador || borrador.id === null) return
    if (await onEliminar(borrador as Guardado & { id: number })) onClose()
  }

  const titulo = !borrador
    ? ""
    : esNuevo
      ? "Agregar a tu semana"
      : borrador.kind === "bloque"
        ? "Editar horario propio"
        : "Editar evaluación"

  return (
    <Sheet open={abierto} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side={isDesktop ? "right" : "bottom"}
        className={`flex flex-col gap-0 overflow-y-auto ${isDesktop ? "w-full sm:max-w-md" : "max-h-[92dvh] rounded-t-2xl"}`}
      >
        <SheetHeader className="border-b border-border">
          <SheetTitle>{titulo}</SheetTitle>
          <SheetDescription>
            {borrador?.kind === "evaluacion"
              ? "Queda marcada en la semana y el día que elijas."
              : "Se repite todas las semanas del ciclo."}
          </SheetDescription>
          {puedeCambiarTipo && borrador && (
            <div role="tablist" aria-label="Qué querés agregar" className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
              <TabTipo
                activo={borrador.kind === "bloque"}
                onClick={() => cambiarKind("bloque")}
                icono={<CalendarClock className="size-4" />}
                texto="Horario propio"
              />
              <TabTipo
                activo={borrador.kind === "evaluacion"}
                onClick={() => cambiarKind("evaluacion")}
                icono={<ClipboardCheck className="size-4" />}
                texto="Evaluación"
              />
            </div>
          )}
        </SheetHeader>

        <div className="flex-1 p-4">
          {borrador?.kind === "bloque" && (
            <FormBloque
              value={borrador.datos}
              onChange={(datos) => setBorrador({ ...borrador, datos })}
              choques={choquesDeBloque({ ...borrador.datos, id: borrador.id ?? undefined }, secciones, bloques)}
              secciones={secciones}
            />
          )}
          {borrador?.kind === "evaluacion" && (
            <FormEvaluacion
              value={borrador.datos}
              onChange={(datos) => setBorrador({ ...borrador, datos })}
              secciones={secciones}
              calendario={calendario}
            />
          )}
        </div>

        {/* Posición serial: la acción principal va al final, donde termina la lectura. */}
        <SheetFooter className="sticky bottom-0 flex-row items-center border-t border-border bg-background">
          {!esNuevo && (
            <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={eliminar} disabled={guardando}>
              <Trash2 />
              Eliminar
            </Button>
          )}
          <Button variant="outline" className="ml-auto" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={guardar} disabled={invalido || guardando}>
            {guardando && <Loader2 className="animate-spin" />}
            {esNuevo ? "Guardar" : "Guardar cambios"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

function TabTipo({
  activo,
  onClick,
  icono,
  texto,
}: {
  activo: boolean
  onClick: () => void
  icono: React.ReactNode
  texto: string
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={activo}
      onClick={onClick}
      className={`flex h-9 cursor-pointer items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
        activo ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {icono}
      {texto}
    </button>
  )
}
