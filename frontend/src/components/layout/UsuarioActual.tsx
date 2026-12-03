import { LogOut } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatearTitulo, iniciales } from "@/lib/texto"
import { useAuthStore } from "@/store/authStore"

/**
 * Quién está conectado + cerrar sesión. Un solo componente para el
 * sidebar (escritorio) y la fila bajo el header (celular): antes eran dos
 * copias del mismo JSX con el cálculo de iniciales repetido.
 *
 * Región común: avatar, nombre, carnet y la salida viven en un mismo
 * bloque con fondo propio, separado de la navegación — "Cerrar sesión"
 * no se confunde con un destino más.
 */
export function UsuarioActual({ variant }: { variant: "sidebar" | "compact" }) {
  const estudiante = useAuthStore((s) => s.estudiante)
  const logout = useAuthStore((s) => s.logout)
  if (!estudiante) return null

  const nombre = formatearTitulo(estudiante.nombre)
  const esSidebar = variant === "sidebar"

  return (
    <div className={cn("flex min-w-0 items-center gap-2.5", esSidebar && "rounded-lg bg-sidebar-accent/60 p-2")}>
      <span
        aria-hidden
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full bg-secondary font-semibold text-secondary-foreground ring-1 ring-border",
          esSidebar ? "size-9 text-xs" : "size-7 text-[11px]"
        )}
      >
        {iniciales(nombre)}
      </span>
      <div className={cn("min-w-0 flex-1", !esSidebar && "flex items-baseline gap-2")}>
        <p className="truncate text-sm font-medium leading-tight">{nombre}</p>
        <p className="truncate font-mono text-xs text-muted-foreground">{estudiante.carnet}</p>
      </div>
      <button
        type="button"
        onClick={logout}
        aria-label="Cerrar sesión"
        title="Cerrar sesión"
        className="shrink-0 rounded-md p-2 text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  )
}
