import { NavLink } from "react-router-dom"
import { cn } from "@/lib/utils"
import { useHorarioStore } from "@/store/horarioStore"
import { useNavegacion } from "@/hooks/useNavegacion"
import { RUTA_BORRADOR, type GrupoNav } from "./navigation"
import { UsuarioActual } from "./UsuarioActual"

/** Rótulo sobre cada grupo del menú; planificación (lo principal) no lleva. */
const ROTULO_GRUPO: Record<GrupoNav, string | null> = {
  planificacion: null,
  docencia: "Docencia",
  administracion: "Administración",
}

/**
 * Contenido del sidebar, sin el contenedor de posicionamiento (eso lo
 * define quien lo use: fijo en escritorio dentro de AppShell).
 *
 * Tres regiones, de arriba abajo: marca · navegación · usuario.
 * - Ley de Tesler: la complejidad (qué pantalla sirve para qué) la carga
 *   el sistema con una descripción en verbo bajo cada destino.
 * - Estabilidad: el ítem activo conserva su descripción y el mismo tamaño
 *   de ícono. Antes la ocultaba y agrandaba el ícono, así que el ítem
 *   cambiaba de alto y la lista "saltaba" al navegar.
 * - Reconocer en vez de recordar: si hay secciones en el borrador sin
 *   confirmar, Mis Cursos lo dice con un número.
 * - Cada persona ve solo sus destinos (useNavegacion); los de docencia y
 *   administración llevan un rótulo de grupo encima (región común).
 */
export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const borrador = useHorarioStore((s) => s.seccionesManuales.length)
  const items = useNavegacion()

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Marca institucional: el único logo de la app. */}
      <div className="flex items-center gap-2.5 px-4 py-4">
        <div className="flex size-10 items-center justify-center rounded-md bg-primary text-xs font-bold tracking-wide text-primary-foreground">
          UNA
        </div>
        <div>
          <p className="text-base leading-none font-bold tracking-tight">SIHA</p>
          <p className="text-xs text-muted-foreground">Campus Coto</p>
        </div>
      </div>

      <div className="mx-4 mb-2 border-t border-sidebar-border" />

      <nav aria-label="Navegación principal" className="flex flex-1 flex-col gap-1 px-2">
        {items.map((item, i) => {
          const contador = item.to === RUTA_BORRADOR ? borrador : 0
          // El rótulo va solo donde EMPIEZA un grupo con nombre.
          const rotulo = item.grupo !== items[i - 1]?.grupo ? ROTULO_GRUPO[item.grupo] : null
          return (
            <div key={item.to} className="flex flex-col">
            {rotulo && (
              <p className="mt-3 mb-1 px-3 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                {rotulo}
              </p>
            )}
            <NavLink
              to={item.to}
              end={item.to === "/"}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  "group flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  isActive
                    ? "bg-sidebar-primary font-semibold text-sidebar-primary-foreground shadow-sm"
                    : "text-sidebar-foreground hover:bg-sidebar-accent"
                )
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon className="size-4 shrink-0" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="leading-none">{item.label}</span>
                    <span
                      className={cn(
                        "truncate text-xs font-normal",
                        isActive ? "text-sidebar-primary-foreground/80" : "text-muted-foreground"
                      )}
                    >
                      {item.description}
                    </span>
                  </span>
                  {contador > 0 && (
                    <span
                      className={cn(
                        "min-w-5 shrink-0 rounded-full px-1.5 text-center text-[11px] leading-5 font-semibold tabular-nums",
                        isActive ? "bg-sidebar-primary-foreground text-sidebar-primary" : "bg-primary text-primary-foreground"
                      )}
                      title={`${contador} en tu borrador sin confirmar`}
                    >
                      {contador}
                    </span>
                  )}
                </>
              )}
            </NavLink>
            </div>
          )
        })}
      </nav>

      <div className="border-t border-sidebar-border p-3">
        <UsuarioActual variant="sidebar" />
      </div>
    </div>
  )
}
