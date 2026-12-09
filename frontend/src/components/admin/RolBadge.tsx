import { cn } from "@/lib/utils"
import { ROTULO_ROL } from "@/lib/permisos"
import type { Rol } from "@/types/auth"

/**
 * Colores por rol, a propósito FUERA de la paleta de estados (éxito,
 * advertencia, cursando...): un rol no es un estado bueno ni malo, y
 * reusar esos colores haría leer "superadmin" como alerta o "estudiante"
 * como aprobado. Tres niveles de peso visual, de menos a más poder:
 * gris (estudiante), azul UNA tenue (profesor), sólido (superadmin).
 * El rojo UNA queda reservado para la acción principal de la pantalla.
 */
const ESTILO: Record<Rol, string> = {
  estudiante: "bg-muted text-muted-foreground",
  profesor: "bg-una-azul/10 text-una-azul dark:bg-una-azul/40 dark:text-blue-200",
  superadmin: "bg-foreground text-background",
}

export function RolBadge({ rol, className }: { rol: Rol; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        ESTILO[rol],
        className
      )}
    >
      {ROTULO_ROL[rol]}
    </span>
  )
}
