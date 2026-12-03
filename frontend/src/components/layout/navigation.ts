import { BookOpen, CalendarDays, LayoutDashboard, ListChecks, type LucideIcon } from "lucide-react"

export interface NavItem {
  to: string
  /** Nombre completo (sidebar). */
  label: string
  /** Nombre corto (barra inferior del celular, ~8 caracteres). */
  shortLabel: string
  /** Qué hacés ahí, en verbo — no qué "es" la pantalla. */
  description: string
  icon: LucideIcon
}

/**
 * Fuente ÚNICA de la navegación: la usan el sidebar (escritorio) y la
 * barra inferior (celular). Antes cada uno tenía su propia lista copiada
 * y podían desincronizarse (conexión uniforme: mismo destino = mismo
 * ícono y mismo nombre en las dos).
 *
 * Orden = el flujo real de un ciclo (efecto de posición serial):
 *   Dashboard (portada) → Malla (marcar lo aprobado) → Mis Cursos (armar
 *   y confirmar) → Mi Horario (consultar la semana, lo más usado durante
 *   el ciclo). Primero y último son los lugares que mejor se recuerdan:
 *   ahí van la portada y lo que se abre a diario.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: "/", label: "Dashboard", shortLabel: "Dashboard", description: "Tu resumen", icon: LayoutDashboard },
  { to: "/malla", label: "Malla Curricular", shortLabel: "Malla", description: "Marcá lo aprobado", icon: BookOpen },
  { to: "/mis-cursos", label: "Mis Cursos", shortLabel: "Cursos", description: "Armá tu horario", icon: ListChecks },
  { to: "/horario", label: "Mi Horario", shortLabel: "Horario", description: "Tu semana", icon: CalendarDays },
]

/** Ruta que muestra el aviso de borrador sin confirmar. */
export const RUTA_BORRADOR = "/mis-cursos"
