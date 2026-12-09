import { NavLink } from "react-router-dom"
import { cn } from "@/lib/utils"
import { useHorarioStore } from "@/store/horarioStore"
import { useNavegacion } from "@/hooks/useNavegacion"
import { RUTA_BORRADOR } from "./navigation"

/**
 * Navegación inferior fija, solo celular. Mismos destinos, íconos y orden
 * que el sidebar (vienen de navigation.ts), filtrados por rol.
 *
 * El activo se marca con una "píldora" detrás del ícono además del color:
 * antes solo cambiaba el color del texto, poco visible con el pulgar
 * encima y nada para quien no distingue bien el rojo. La píldora ocupa
 * su lugar siempre (transparente si no está activa) para que nada se
 * mueva al cambiar de pantalla.
 *
 * z-40, por encima del Header (z-30): es chrome global persistente.
 */
export function BottomNav() {
  const borrador = useHorarioStore((s) => s.seccionesManuales.length)
  const items = useNavegacion()

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-sidebar-border bg-sidebar/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      aria-label="Navegación principal"
    >
      {items.map((item) => {
        const conBorrador = item.to === RUTA_BORRADOR && borrador > 0
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            className={({ isActive }) =>
              cn(
                "flex flex-1 flex-col items-center justify-center gap-1 pt-2 pb-1.5 text-[11px] transition-colors focus-visible:outline-none",
                isActive ? "font-semibold text-primary" : "text-muted-foreground"
              )
            }
            aria-label={conBorrador ? `${item.label}, ${borrador} en borrador` : item.label}
          >
            {({ isActive }) => (
              <>
                <span
                  className={cn(
                    "relative flex h-7 w-14 items-center justify-center rounded-full transition-colors",
                    isActive && "bg-primary/10"
                  )}
                >
                  <item.icon className="size-5" />
                  {conBorrador && (
                    <span className="absolute top-0 right-2.5 size-2 rounded-full bg-primary ring-2 ring-sidebar" />
                  )}
                </span>
                <span>{item.shortLabel}</span>
              </>
            )}
          </NavLink>
        )
      })}
    </nav>
  )
}
