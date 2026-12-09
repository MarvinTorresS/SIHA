import { LogOut } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatearTitulo, iniciales } from "@/lib/texto"
import { ROTULO_ROL } from "@/lib/permisos"
import { useAuthStore } from "@/store/authStore"

/**
 * Quién está conectado + cerrar sesión. Un solo componente para el
 * sidebar (escritorio) y la fila bajo el header (celular): antes eran dos
 * copias del mismo JSX con el cálculo de iniciales repetido.
 *
 * Muestra a la PERSONA (usuario), no su perfil académico: una cuenta sin
 * perfil de estudiante (profesor, SIHA-ADMIN) también inicia sesión.
 * Debajo del nombre va la identificación y, si no es estudiante, su rol.
 *
 * Región común: avatar, nombre, identificación y la salida viven en un mismo
 * bloque con fondo propio, separado de la navegación — "Cerrar sesión"
 * no se confunde con un destino más.
 */
export function UsuarioActual({ variant }: { variant: "sidebar" | "compact" }) {
  const usuario = useAuthStore((s) => s.usuario)
  const logout = useAuthStore((s) => s.logout)
  if (!usuario) return null

  const nombre = formatearTitulo(usuario.nombre)
  // El rol solo se nombra cuando no es el habitual: la gran mayoría son
  // estudiantes y repetirlo en cada pantalla sería ruido.
  const rol = usuario.rol === "estudiante" ? null : ROTULO_ROL[usuario.rol]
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
        {/* Solo la identificación va en monoespaciada: el rol en la fuente
            normal ocupa bastante menos y ya no se corta ("Prof…"). */}
        <p className="truncate text-xs text-muted-foreground">
          <span className="font-mono">{usuario.identificacion}</span>
          {rol && <span> · {rol}</span>}
        </p>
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
