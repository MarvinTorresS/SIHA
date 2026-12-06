import { useState } from "react"
import { CheckCheck, ListChecks, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { EstadoBadge } from "@/components/shared/EstadoBadge"
import { codigoVisible } from "@/lib/curso-area"
import { accionAprobado, progresoCiclo } from "@/lib/malla"
import type { CursoConProgreso, SemestreProgreso } from "@/types/estudiante"

interface MarcarCicloSheetProps {
  /** null = cerrado. */
  semestre: SemestreProgreso | null
  /** Hay una tanda guardándose (spinner en el botón, sin doble envío). */
  guardando: boolean
  onOpenChange: (open: boolean) => void
  onConfirmar: (semestre: SemestreProgreso, cursos: CursoConProgreso[]) => void
  /** Slot vacío del ciclo: cerrar este panel y abrir el selector. */
  onElegirSlot: (slotCodigo: string) => void
}

/** Lo que estás cursando va primero: es lo más probable de haber
 * aprobado y lo que el estudiante viene a confirmar (posición serial). */
function ordenar(cursos: CursoConProgreso[]) {
  return [...cursos].sort((a, b) => Number(b.estado === "cursando") - Number(a.estado === "cursando"))
}

/**
 * Panel lateral de "Marcar los N que faltan" de un ciclo.
 *
 * Antes ese botón marcaba todo de un golpe, sin mostrar qué. Ahora abre
 * esta lista con todo PRESELECCIONADO (efecto por defecto: confirmar es
 * un toque si el ciclo entero se aprobó) y deja desmarcar lo que no:
 * - Divulgación progresiva: el detalle aparece solo al pedir la acción.
 * - Reconocer en vez de recordar: se ve cada curso, con "Cursando" en los
 *   que se matricularon, en vez de adivinar qué incluye "los N".
 * - Los espacios de Generales/Optativas vacíos no se pueden aprobar sin
 *   saber CUÁL curso fue: se listan aparte con su atajo al selector.
 */
export function MarcarCicloSheet({ semestre, guardando, onOpenChange, onConfirmar, onElegirSlot }: MarcarCicloSheetProps) {
  // Se recuerda el último ciclo abierto para que el contenido no
  // desaparezca de golpe durante la animación de cierre.
  const [ultimo, setUltimo] = useState<SemestreProgreso | null>(semestre)
  const [abiertoPara, setAbiertoPara] = useState<string | null>(null)
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set())

  // Ajuste de estado durante el render (patrón recomendado por React en
  // vez de un useEffect): al ABRIR un ciclo, todo queda preseleccionado.
  const cicloId = semestre?.cicloId ?? null
  if (cicloId !== abiertoPara) {
    setAbiertoPara(cicloId)
    if (semestre) setSeleccion(new Set(progresoCiclo(semestre).marcables.map((c) => c.codigo)))
  }
  if (semestre && semestre !== ultimo) setUltimo(semestre)

  const visible = semestre ?? ultimo
  const marcables = visible ? ordenar(progresoCiclo(visible).marcables) : []
  const slotsVacios = visible?.cursos.filter((c) => accionAprobado(c) === "abrir-selector") ?? []
  const elegidos = marcables.filter((c) => seleccion.has(c.codigo))
  const todos = elegidos.length === marcables.length

  function alternar(codigo: string, marcado: boolean) {
    setSeleccion((prev) => {
      const next = new Set(prev)
      if (marcado) next.add(codigo)
      else next.delete(codigo)
      return next
    })
  }

  return (
    <Sheet open={semestre !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex flex-col overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Marcar aprobados</SheetTitle>
          <SheetDescription>
            {visible?.cicloNombre}. Desmarcá lo que todavía no aprobaste.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 px-4">
          {marcables.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {elegidos.length} de {marcables.length} seleccionados
                </span>
                <button
                  type="button"
                  className="font-medium text-foreground underline-offset-2 hover:underline"
                  onClick={() => setSeleccion(todos ? new Set() : new Set(marcables.map((c) => c.codigo)))}
                >
                  {todos ? "Quitar todos" : "Seleccionar todos"}
                </button>
              </div>

              <ul className="space-y-2">
                {marcables.map((curso) => {
                  const id = `marcar-${curso.codigo}`
                  return (
                    <li key={curso.codigo}>
                      {/* Toda la fila es el blanco del clic (ley de Fitts). */}
                      <Label
                        htmlFor={id}
                        className="flex cursor-pointer items-center gap-3 rounded-md border border-border p-3 has-[[data-state=checked]]:border-success has-[[data-state=checked]]:bg-success-bg/40"
                      >
                        <Checkbox
                          id={id}
                          checked={seleccion.has(curso.codigo)}
                          onCheckedChange={(v) => alternar(curso.codigo, v === true)}
                        />
                        <span className="min-w-0 flex-1 space-y-0.5">
                          <span className="block truncate text-sm font-medium">
                            {curso.cursoRealNombre ?? curso.nombre}
                          </span>
                          <span className="block font-mono text-xs text-muted-foreground">
                            {curso.cursoRealCodigo ?? codigoVisible(curso.codigo)} · {curso.creditos} cr
                          </span>
                        </span>
                        {curso.estado === "cursando" && <EstadoBadge estado="cursando" />}
                      </Label>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          {slotsVacios.length > 0 && (
            <section className="space-y-2">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <ListChecks className="size-3.5" />
                Para estos hay que elegir cuál curso aprobaste:
              </p>
              <ul className="space-y-2">
                {slotsVacios.map((slot) => (
                  <li
                    key={slot.codigo}
                    className="flex items-center justify-between gap-3 rounded-md border border-dashed border-border p-3"
                  >
                    <span className="truncate text-sm">{slot.nombre}</span>
                    <Button size="sm" variant="outline" onClick={() => onElegirSlot(slot.codigo)}>
                      Elegir
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <SheetFooter className="flex-row justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            disabled={elegidos.length === 0 || guardando || !visible}
            onClick={() => visible && onConfirmar(visible, elegidos)}
          >
            {guardando ? <Loader2 className="animate-spin" /> : <CheckCheck />}
            {elegidos.length === 1 ? "Marcar 1 aprobado" : `Marcar ${elegidos.length} aprobados`}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
