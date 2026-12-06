import { CheckCheck, CheckCircle2, ListChecks } from "lucide-react"
import { AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import { esCicloCatalogo, progresoCiclo } from "@/lib/malla"
import type { SemestreProgreso } from "@/types/estudiante"

interface CicloSectionProps {
  semestre: SemestreProgreso
  onMarcarCiclo: (semestre: SemestreProgreso) => void
  marcandoCiclo: boolean
  children: React.ReactNode
}

/**
 * Un ciclo de la malla: encabezado con su avance + barra de acción + cursos.
 *
 * - Pareto / Tesler: la mayoría de estudiantes terminó ciclos ENTEROS. En
 *   vez de 6 clics, "Marcar ciclo completo" lo hace en uno (incluidas las
 *   generales/optativas que se están cursando) y, si quedan espacios de
 *   Generales/Optativas vacíos, abre el selector para elegirlos de una vez.
 * - Reconocer en vez de recordar: "4/6" y la barrita muestran cuánto falta
 *   sin abrir el ciclo; "Completo ✓" se ve de lejos.
 * - Proximidad: la acción masiva vive DENTRO del ciclo al que afecta.
 */
export function CicloSection({ semestre, onMarcarCiclo, marcandoCiclo, children }: CicloSectionProps) {
  const catalogo = esCicloCatalogo(semestre.cicloId)
  const { aprobados, total, completo, marcables, requierenSelector } = progresoCiclo(semestre)
  const porcentaje = total > 0 ? Math.round((aprobados / total) * 100) : 0
  // Lo que el botón del ciclo resuelve: marcables directo + slots vacíos.
  const cubiertos = marcables.length + requierenSelector
  const creditos = semestre.cursos.reduce((sum, c) => sum + Number(c.creditos), 0)

  return (
    <AccordionItem
      value={semestre.cicloId}
      className={`rounded-xl border bg-card px-4 transition-colors ${completo ? "border-success/40" : "border-border"}`}
    >
      {/* relative z-20 bg-card: debe quedar ENCIMA del <svg> de líneas de
          prerrequisitos (z-10); un elemento no posicionado nunca le gana. */}
      {/* Responsivo en cualquier ancho y tamaño de letra del sistema:
          - min-w-0 (también en el Trigger base de ui/accordion): sin él, el
            botón no se encoge por debajo del ancho de su contenido y el
            encabezado se sale de la tarjeta.
          - El título PUEDE partirse en dos líneas en vez de cortarse con
            "…": cortado, "Segundo Año - I…" y "Segundo Año - II…" se ven
            iguales.
          - flex-wrap: si no cabe, "Completo" baja debajo del título. */}
      <AccordionTrigger className="relative z-20 items-center gap-3 bg-card hover:no-underline">
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-0 font-semibold leading-snug">{semestre.cicloNombre}</span>
          {completo ? (
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-success-bg px-2 py-0.5 text-[11px] font-semibold text-success">
              <CheckCircle2 className="size-3" />
              Completo
            </span>
          ) : (
            <span className="hidden shrink-0 text-xs font-normal text-muted-foreground sm:inline">
              {catalogo ? `${total} cursos` : `${total} cursos · ${creditos} cr`}
            </span>
          )}
        </span>
        {/* Avance del ciclo: en catálogos no aplica (se marca solo lo que se
            aprobó, no "todo"). */}
        {!catalogo && (
          <span className="flex shrink-0 items-center gap-2 text-xs font-normal tabular-nums text-muted-foreground">
            <span className="h-1.5 w-12 overflow-hidden rounded-full bg-muted sm:w-20" aria-hidden>
              <span
                className="block h-full rounded-full bg-success transition-[width] duration-500"
                style={{ width: `${porcentaje}%` }}
              />
            </span>
            {aprobados}/{total}
          </span>
        )}
      </AccordionTrigger>

      <AccordionContent className="space-y-3 pb-4">
        {catalogo ? (
          <p className="text-xs text-muted-foreground">
            {semestre.cicloId === "General"
              ? "Catálogo de Estudios Generales: marcá solo los que aprobaste. Sus créditos se reflejan en el espacio de Generales de tu ciclo."
              : "Catálogo de optativas: marcá solo las que aprobaste."}
          </p>
        ) : (
          !completo &&
          (marcables.length > 0 || requierenSelector > 0) && (
            // Región común: la barra de acción tiene su propio fondo, así se
            // lee como "acciones de este ciclo", no como otra tarjeta.
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2">
              <p className="text-xs text-muted-foreground">
                {total - aprobados} {total - aprobados === 1 ? "curso sin marcar" : "cursos sin marcar"}
                {requierenSelector > 0 && (
                  <>
                    <span aria-hidden> · </span>
                    <span className="inline-flex items-center gap-1">
                    <ListChecks className="size-3" />
                    {requierenSelector} {requierenSelector === 1 ? "pide" : "piden"} elegir cuál aprobaste
                    </span>
                  </>
                )}
              </p>
              {/* Cubre también los espacios vacíos de Generales/Optativas:
                  el botón los resuelve abriendo el selector lateral. */}
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 max-md:h-9"
                disabled={marcandoCiclo}
                onClick={() => onMarcarCiclo(semestre)}
              >
                <CheckCheck className="size-4" />
                {cubiertos === total - aprobados
                  ? "Marcar ciclo completo"
                  : cubiertos === 1
                    ? "Marcar el que falta"
                    : `Marcar los ${cubiertos} que faltan`}
              </Button>
            </div>
          )
        )}
        {children}
      </AccordionContent>
    </AccordionItem>
  )
}
