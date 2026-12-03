import { Link } from "react-router-dom"
import { CalendarCheck, ChevronRight, CircleDashed, ClipboardList, type LucideIcon } from "lucide-react"
import type { TareaPendiente } from "@/lib/dashboard"

interface TareaVista {
  icono: LucideIcon
  texto: string
  accion: string
  to: string
}

/** Texto + destino de cada tipo de tarea. Un solo lugar para los textos:
 * agregar un tipo nuevo = un caso aquí (abierto/cerrado). */
function vistaDe(tarea: TareaPendiente): TareaVista {
  switch (tarea.tipo) {
    case "ciclo-terminado":
      return {
        icono: CalendarCheck,
        texto: `Tu ${tarea.periodo.nombre} terminó: marcá los cursos que aprobaste.`,
        accion: "Ir a la Malla",
        to: "/malla",
      }
    case "sin-aprobados":
      return {
        icono: CircleDashed,
        texto: "Marcá los cursos que ya aprobaste para saber qué podés matricular.",
        accion: "Ir a la Malla",
        to: "/malla",
      }
    case "borrador":
      return {
        icono: ClipboardList,
        texto: `Tenés ${tarea.secciones} ${tarea.secciones === 1 ? "sección" : "secciones"} en tu borrador sin confirmar.`,
        accion: "Seguir en Mis Cursos",
        to: "/mis-cursos",
      }
  }
}

/**
 * "Para hacer": lo que el estudiante tiene pendiente, con el botón para
 * resolverlo en la misma fila (reconocer en vez de recordar: no tiene que
 * acordarse a qué pantalla ir).
 *
 * Antes cada aviso era un Alert suelto; ahora es UNA región con una fila
 * por tarea (región común + similitud). Si no hay nada pendiente, la
 * región no existe: nada de "No tenés tareas" ocupando espacio.
 */
export function ParaHacer({ tareas }: { tareas: TareaPendiente[] }) {
  if (tareas.length === 0) return null
  return (
    <section aria-label="Para hacer" className="rounded-xl border border-border bg-card shadow-sm">
      <h2 className="flex items-center gap-2 px-4 pt-3 text-sm font-semibold">
        Para hacer
        <span className="rounded-full bg-muted px-1.5 text-xs font-medium tabular-nums text-muted-foreground">
          {tareas.length}
        </span>
      </h2>
      <ul className="divide-y divide-border/60 px-4 pb-1">
        {tareas.map((tarea) => {
          const vista = vistaDe(tarea)
          return (
            <li key={tarea.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-2.5">
              <p className="flex min-w-0 items-start gap-2.5 text-sm">
                <vista.icono className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span>{vista.texto}</span>
              </p>
              {/* -my-2 py-2: área táctil de ~40px sin agrandar la fila. */}
              <Link
                to={vista.to}
                className="-my-2 ml-6.5 flex shrink-0 items-center gap-0.5 py-2 text-sm font-medium text-primary hover:underline sm:ml-0"
              >
                {vista.accion}
                <ChevronRight className="size-4" />
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
