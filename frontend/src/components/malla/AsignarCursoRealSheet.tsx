import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CheckCircle2, Loader2, Plus, X } from "lucide-react"
import { estudianteService } from "@/services/estudiante.service"
import type { SeleccionCursoReal } from "@/types/mallaSlot"
import { ApiError } from "@/services/api"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Alert, AlertDescription } from "@/components/ui/alert"

const OTRO = "__otro__"

/** Misma apariencia para la opción elegida, sea radio o checkbox. */
const OPCION =
  "flex cursor-pointer items-center gap-3 rounded-md border border-border p-3 has-[[data-state=checked]]:border-success has-[[data-state=checked]]:bg-success-bg/40 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50"

interface AsignarCursoRealSheetProps {
  carnet: string
  /**
   * Slots GEN{n}/OPT{n} a llenar, todos del MISMO tipo; [] = cerrado.
   * - 1 slot (click en una tarjeta): elegir uno, o "Otro" por nombre.
   * - N slots ("Marcar ciclo completo"): elegir hasta N de una vez, del
   *   catálogo o escritos a mano ("Otro curso", cada uno ocupa un espacio).
   */
  slots: string[]
  onOpenChange: (open: boolean) => void
}

/**
 * Selector lateral "¿Cuál curso de Generales/Optativas aprobaste?".
 *
 * Un solo componente para 1 o N espacios (en vez de dos casi iguales):
 * lo único que cambia es el control (radio vs. casillas con tope N) y
 * cómo se guarda (una asignación vs. una por slot, en orden).
 */
export function AsignarCursoRealSheet({ carnet, slots, onOpenChange }: AsignarCursoRealSheetProps) {
  const open = slots.length > 0
  const multiple = slots.length > 1
  // Las opciones son las mismas para todos los slots del grupo (mismo
  // tipo): se piden con el primero.
  const slotPrincipal = slots[0] ?? null
  const queryClient = useQueryClient()

  const { data, isLoading, error } = useQuery({
    queryKey: ["malla-slot-opciones", carnet, slotPrincipal],
    queryFn: () => estudianteService.obtenerOpcionesSlot(carnet, slotPrincipal!),
    enabled: open,
  })

  const [seleccion, setSeleccion] = useState<string[]>([])
  const [nombreOtro, setNombreOtro] = useState("")
  // Modo N: cursos que no están en el catálogo, escritos a mano. Cada uno
  // ocupa un espacio igual que una casilla marcada.
  const [otros, setOtros] = useState<string[]>([])

  // Ajuste de estado durante el render (patrón recomendado por React, en
  // vez de un useEffect que dispara un segundo render): cuando cambian los
  // slots o llegan opciones nuevas, se reinicia la selección. Con un solo
  // slot ya asignado, se preselecciona su curso actual (modo "editar").
  const clave = slots.join(",")
  const [clavePrevia, setClavePrevia] = useState(clave)
  const [datosPrevios, setDatosPrevios] = useState(data)
  if (clave !== clavePrevia || data !== datosPrevios) {
    setClavePrevia(clave)
    setDatosPrevios(data)
    setSeleccion(!multiple && data?.estado === "disponible" && data.seleccionActual ? [data.seleccionActual] : [])
    setNombreOtro("")
    setOtros([])
  }

  const invalidar = () => {
    queryClient.invalidateQueries({ queryKey: ["malla-progreso", carnet] })
    queryClient.invalidateQueries({ queryKey: ["malla-slot-opciones", carnet] })
  }

  const asignarMutation = useMutation({
    mutationFn: async () => {
      if (!multiple) {
        const [elegido] = seleccion
        return estudianteService.asignarCursoRealASlot(
          carnet,
          slotPrincipal!,
          elegido === OTRO ? { cursoRealNombre: nombreOtro.trim() } : { cursoRealCodigo: elegido }
        )
      }
      // Catálogo y "otros" se tratan igual: una asignación por espacio.
      const asignaciones: SeleccionCursoReal[] = [
        ...seleccion.map((codigo) => ({ cursoRealCodigo: codigo })),
        ...otros.map((nombre) => ({ cursoRealNombre: nombre.trim() })),
      ]
      // Secuencial, NO Promise.all: el backend revalida el tope de
      // generales/optativas en cada asignación; en paralelo, dos requests
      // podrían leer el mismo conteo y pasarse del máximo.
      for (const [i, asignacion] of asignaciones.entries()) {
        await estudianteService.asignarCursoRealASlot(carnet, slots[i], asignacion)
      }
    },
    // Si una asignación del lote falla, las anteriores ya quedaron: se
    // refresca igual para que la malla muestre lo que sí se guardó.
    onSettled: invalidar,
    onSuccess: () => onOpenChange(false),
  })

  // Espacios usados en modo N: casillas marcadas + cursos escritos a mano.
  const usados = seleccion.length + otros.length
  const lleno = usados >= slots.length

  function alternar(codigo: string, marcado: boolean) {
    if (!marcado) setSeleccion((prev) => prev.filter((c) => c !== codigo))
    else if (!lleno) setSeleccion((prev) => [...prev, codigo])
  }

  const esSeleccionValida = multiple
    ? usados > 0 && otros.every((nombre) => nombre.trim().length > 0)
    : seleccion.length === 1 && (seleccion[0] !== OTRO || nombreOtro.trim().length > 0)

  const tipoLabel = data?.tipo === "OPT" ? "optativo" : "de Estudios Generales"
  const tipoLabelPlural = data?.tipo === "OPT" ? "optativas" : "Estudios Generales"

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex flex-col overflow-y-auto">
        {isLoading && (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        )}

        {error && (
          <div className="p-4">
            <Alert variant="destructive">
              <AlertDescription>
                {error instanceof ApiError
                  ? error.message
                  : "No se pudieron cargar las opciones. Intenta de nuevo."}
              </AlertDescription>
            </Alert>
          </div>
        )}

        {data?.estado === "tope_alcanzado" && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <CheckCircle2 className="size-10 text-success" />
            <SheetTitle>Ya completaste tus {tipoLabelPlural}</SheetTitle>
            <p className="text-sm text-muted-foreground">
              Ya tenés {data.maximo} de {data.maximo} {tipoLabelPlural} registradas.
            </p>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cerrar
            </Button>
          </div>
        )}

        {data?.estado === "disponible" && (
          <>
            <SheetHeader>
              <SheetTitle>
                {multiple ? `¿Cuáles ${tipoLabelPlural} aprobaste?` : `¿Cuál curso ${tipoLabel} aprobaste?`}
              </SheetTitle>
              {multiple && (
                <SheetDescription>
                  Este ciclo tiene {slots.length} espacios. Elegí hasta {slots.length} ({usados} de {slots.length}).
                </SheetDescription>
              )}
            </SheetHeader>

            {asignarMutation.isError && (
              <div className="px-4">
                <Alert variant="destructive">
                  <AlertDescription>
                    {asignarMutation.error instanceof ApiError
                      ? asignarMutation.error.message
                      : "No se pudo guardar. Intenta de nuevo."}
                  </AlertDescription>
                </Alert>
              </div>
            )}

            {multiple ? (
              <div className="flex-1 space-y-2 px-4">
                {data.opciones.map((c) => {
                  const marcado = seleccion.includes(c.codigo)
                  return (
                    <Label key={c.codigo} htmlFor={c.codigo} className={OPCION}>
                      <Checkbox
                        id={c.codigo}
                        checked={marcado}
                        // Con el tope alcanzado, el resto se deshabilita:
                        // se ve el límite en vez de descubrirlo con un error.
                        disabled={!marcado && lleno}
                        onCheckedChange={(v) => alternar(c.codigo, v === true)}
                      />
                      <OpcionTexto nombre={c.nombre} codigo={c.codigo} creditos={c.creditos} />
                    </Label>
                  )
                })}
                {otros.map((nombre, i) => (
                  <div key={i} className="flex items-center gap-2 rounded-md border border-success bg-success-bg/40 p-2">
                    <Input
                      aria-label={`Nombre del otro curso ${i + 1}`}
                      value={nombre}
                      onChange={(e) =>
                        setOtros((prev) => prev.map((n, j) => (j === i ? e.target.value : n)))
                      }
                      placeholder="Nombre del curso, ej. Historia del Arte"
                      autoFocus
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Quitar este curso"
                      onClick={() => setOtros((prev) => prev.filter((_, j) => j !== i))}
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                ))}

                {/* Mismo lugar y forma que en el modo de un espacio: la
                    opción "Otro" vive al final de la lista (consistencia). */}
                <button
                  type="button"
                  disabled={lleno}
                  onClick={() => setOtros((prev) => [...prev, ""])}
                  className="flex w-full items-center gap-3 rounded-md border border-dashed border-border p-3 text-left text-sm hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Plus className="size-4 shrink-0" />
                  Otro curso (no está en la lista)
                </button>
              </div>
            ) : (
              <RadioGroup value={seleccion[0] ?? ""} onValueChange={(v) => setSeleccion([v])} className="flex-1 px-4">
                {data.opciones.map((c) => (
                  <Label key={c.codigo} htmlFor={c.codigo} className={OPCION}>
                    <RadioGroupItem value={c.codigo} id={c.codigo} />
                    <OpcionTexto nombre={c.nombre} codigo={c.codigo} creditos={c.creditos} />
                  </Label>
                ))}

                <Label htmlFor={OTRO} className={OPCION}>
                  <RadioGroupItem value={OTRO} id={OTRO} />
                  <span className="text-sm">Otro curso (no está en la lista)</span>
                </Label>
              </RadioGroup>
            )}

            {!multiple && seleccion[0] === OTRO && (
              <div className="space-y-1.5 px-4">
                <Label htmlFor="nombreOtro">Nombre del curso</Label>
                <Input
                  id="nombreOtro"
                  value={nombreOtro}
                  onChange={(e) => setNombreOtro(e.target.value)}
                  placeholder="Ej. Historia del Arte"
                  autoFocus
                />
              </div>
            )}

            <SheetFooter className="flex-row justify-end gap-2">
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button
                disabled={!esSeleccionValida || asignarMutation.isPending}
                onClick={() => asignarMutation.mutate()}
              >
                {asignarMutation.isPending && <Loader2 className="animate-spin" />}
                {multiple ? `Confirmar ${usados}` : "Confirmar"}
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function OpcionTexto({ nombre, codigo, creditos }: { nombre: string; codigo: string; creditos: string }) {
  return (
    <div className="flex-1">
      <p className="text-sm font-medium">{nombre}</p>
      <p className="font-mono text-xs text-muted-foreground">
        {codigo} · {creditos} créditos
      </p>
    </div>
  )
}
