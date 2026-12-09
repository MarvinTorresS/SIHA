import { ClipboardCheck, MapPin } from "lucide-react"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"
import { cuandoEvaluacion, dondeBloque, etiquetaBloque, nombreEvaluacion, ordenarEvaluaciones } from "@/lib/docencia"
import { resolverArea, codigoVisible } from "@/lib/curso-area"
import { formatearTitulo } from "@/lib/texto"
import type { BloquePersonal, CalendarioCiclo, Evaluacion } from "@/types/docencia"
import type { Seccion } from "@/types/seccion"

/**
 * "Cómo lo ven tus estudiantes": vista previa de lo que sale en Mi Horario.
 *
 * Divulgación progresiva: antes era un modo entero de la pantalla (un
 * segundo juego de tarjetas compitiendo con el primero); ahora es una
 * consulta puntual que se abre cuando el profesor la necesita, y se cierra.
 */
export function VistaEstudianteSheet({
  open,
  onOpenChange,
  secciones,
  bloques,
  evaluaciones,
  calendario,
  semanaDesde,
  profesor,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  secciones: Seccion[]
  bloques: BloquePersonal[]
  evaluaciones: Evaluacion[]
  calendario: CalendarioCiclo
  /** Solo se muestran las evaluaciones desde esta semana (las próximas). */
  semanaDesde: number
  profesor: string
}) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  // Cada grupo ve sus consultas y las que son para todos los grupos.
  const visiblesPara = (nrc: string) => bloques.filter((b) => b.visible && (b.nrc === nrc || b.nrc === null))

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={isDesktop ? "right" : "bottom"}
        className={`flex flex-col gap-0 overflow-y-auto ${isDesktop ? "w-full sm:max-w-md" : "max-h-[92dvh] rounded-t-2xl"}`}
      >
        <SheetHeader className="border-b border-border">
          <SheetTitle>Cómo lo ven tus estudiantes</SheetTitle>
          <SheetDescription>
            En Mi Horario, cada estudiante ve tus evaluaciones visibles de SU sección en el día que tocan, y en la
            tarjeta de tu curso, la próxima evaluación y tu horario visible. Lo privado no sale.
          </SheetDescription>
        </SheetHeader>
        <ul className="space-y-3 p-4">
          {secciones.map((s) => {
            const area = resolverArea(s.codigoCurso)
            const visibles = visiblesPara(s.nrc)
            const evals = evaluaciones
              .filter((e) => e.nrc === s.nrc && e.visible && e.semana >= semanaDesde)
              .sort(ordenarEvaluaciones)
              .slice(0, 3)
            return (
              <li key={s.nrc} className={`space-y-2.5 rounded-xl border border-t-4 border-border p-3.5 ${area.borderClassName}`}>
                <div>
                  <p className="font-mono text-[11px] text-muted-foreground">{codigoVisible(s.codigoCurso)}</p>
                  <p className="text-[15px] font-semibold leading-snug">{formatearTitulo(s.titulo)}</p>
                  <p className="text-xs text-muted-foreground">{profesor}</p>
                </div>
                <Grupo icono={<ClipboardCheck className="size-3.5" />} titulo="Próximas evaluaciones">
                  {evals.length === 0 ? (
                    <li className="text-muted-foreground">Ninguna publicada.</li>
                  ) : (
                    evals.map((e) => (
                      <li key={e.id}>
                        <span className="font-medium">{nombreEvaluacion(e)}</span>{" "}
                        <span className="text-muted-foreground">· {cuandoEvaluacion(calendario, e)}</span>
                      </li>
                    ))
                  )}
                </Grupo>
                <Grupo icono={<MapPin className="size-3.5" />} titulo="Horario del profesor">
                  {visibles.length === 0 ? (
                    <li className="text-muted-foreground">Sin horario publicado.</li>
                  ) : (
                    visibles.map((b) => (
                      <li key={b.id}>
                        <span className="font-medium">{etiquetaBloque(b.tipo)}</span>{" "}
                        <span className="text-muted-foreground">
                          · {b.dia} {b.horaInicio}–{b.horaFin} · {dondeBloque(b)}
                        </span>
                      </li>
                    ))
                  )}
                </Grupo>
              </li>
            )
          })}
        </ul>
      </SheetContent>
    </Sheet>
  )
}

function Grupo({ icono, titulo, children }: { icono: React.ReactNode; titulo: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-muted/50 p-2.5">
      <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold">
        {icono}
        {titulo}
      </p>
      <ul className="space-y-0.5 text-xs">{children}</ul>
    </div>
  )
}
