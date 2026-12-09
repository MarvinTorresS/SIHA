import { CircleDashed, MapPin } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { SeccionInfo } from "@/components/mis-cursos/SeccionOpcion"
import { resolverArea, codigoVisible } from "@/lib/curso-area"
import { formatearTitulo } from "@/lib/texto"
import { useResaltadoStore } from "@/store/resaltadoStore"
import type { CursoMatriculadoItem } from "@/types/seccion"

/**
 * Tarjetas de cursos matriculados — compartidas por Mi Horario (debajo de
 * la semana) y el Dashboard (cursos del ciclo): la misma información se ve
 * igual en todas las pantallas (similitud).
 *
 * La semana responde "¿cuándo?"; esta lista responde "¿qué, con quién y
 * dónde?" (profesor, aula, NRC). Antes todo eso iba apretado DENTRO de cada
 * bloque del calendario (7 filas con íconos en 11px), lo que obligaba a
 * bloques de alto mínimo fijo y a deslizar de lado en el celular.
 * Separarlo es divulgación progresiva: la semana queda limpia y el detalle
 * está a un vistazo hacia abajo.
 *
 * Conexión uniforme: pasar el mouse por una tarjeta resalta sus bloques
 * en la semana (el mismo patrón que Mis Cursos).
 *
 * También la usa "Mis secciones" (profesor), sin la línea del profesor y
 * con grupo e inscritos en `nota`: abierta a ese uso sin copiarla.
 *
 * `renderExtra` agrega contenido al pie de cada tarjeta sin que la
 * tarjeta sepa qué es (principio abierto/cerrado): Mi Horario lo usa para
 * la próxima evaluación y la consulta del profesor.
 */
export function CursosMatriculadosGrid({
  cursos,
  mostrarProfesor = true,
  etiqueta = "Tus cursos",
  renderExtra,
}: {
  cursos: CursoMatriculadoItem[]
  mostrarProfesor?: boolean
  etiqueta?: string
  renderExtra?: (curso: CursoMatriculadoItem) => React.ReactNode
}) {
  const resaltar = useResaltadoStore((s) => s.resaltar)

  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label={etiqueta}>
      {cursos.map((s) => {
        const area = resolverArea(s.codigoCurso)
        const aulas = [...new Set(s.horarios.map((h) => h.aula).filter(Boolean))].join(", ")
        return (
          <li
            key={`${s.codigoCurso}-${s.nrc}`}
            onPointerEnter={(e) => e.pointerType === "mouse" && resaltar(s.codigoCurso)}
            onPointerLeave={(e) => e.pointerType === "mouse" && resaltar(null)}
          >
            <Card className={`h-full gap-0 border-t-4 py-0 transition-shadow hover:shadow-md ${area.borderClassName}`}>
              <CardContent className="space-y-2 p-3.5">
                <div className="space-y-1">
                  <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="font-mono font-medium text-foreground/80">{codigoVisible(s.codigoCurso)}</span>
                    <span aria-hidden className={`size-1.5 rounded-full ${area.dotClassName}`} />
                    <span>{area.label}</span>
                    <span>· {s.creditos} cr</span>
                  </p>
                  <h3 className="line-clamp-2 min-h-[2lh] text-[15px] font-semibold leading-snug" title={s.titulo}>
                    {formatearTitulo(s.titulo)}
                  </h3>
                </div>
                {s.nota && <p className="text-xs text-muted-foreground">{s.nota}</p>}
                {s.sinSeccion ? (
                  <p className="flex items-center gap-1.5 rounded-lg border border-dashed border-border p-2.5 text-xs text-muted-foreground">
                    <CircleDashed className="size-3.5 shrink-0" />
                    Sin sección asignada este ciclo
                  </p>
                ) : (
                  <div className="rounded-lg bg-muted/50 p-2.5">
                    <SeccionInfo profesor={s.profesor} horarios={s.horarios} mostrarProfesor={mostrarProfesor} />
                    <p className="mt-1.5 flex items-center gap-x-3 text-[11px] text-muted-foreground">
                      {aulas && (
                        <span className="flex items-center gap-1">
                          <MapPin className="size-3" />
                          Aula {aulas}
                        </span>
                      )}
                      {s.nrc && (
                        <span>
                          NRC <span className="font-mono">{s.nrc}</span>
                        </span>
                      )}
                    </p>
                  </div>
                )}
                {renderExtra?.(s)}
              </CardContent>
            </Card>
          </li>
        )
      })}
    </ul>
  )
}
