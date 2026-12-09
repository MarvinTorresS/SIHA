import {
  BookOpen,
  CalendarDays,
  LayoutDashboard,
  ListChecks,
  Presentation,
  UsersRound,
  type LucideIcon,
} from "lucide-react"
import { puedeAcceder, type Acceso } from "@/lib/permisos"
import type { Rol } from "@/types/auth"

/** Grupos del menú: el sidebar rotula los que no son de planificación. */
export type GrupoNav = "planificacion" | "docencia" | "administracion"

export interface NavItem {
  to: string
  /** Nombre completo (sidebar). */
  label: string
  /** Nombre corto (barra inferior del celular, ~8 caracteres). */
  shortLabel: string
  /** Qué hacés ahí, en verbo — no qué "es" la pantalla. */
  description: string
  icon: LucideIcon
  /** Qué hace falta para verlo (la misma regla protege la ruta en App.tsx). */
  acceso: Acceso
  grupo: GrupoNav
}

/**
 * Accesos con nombre: los usan el menú (aquí abajo) y las guardas de ruta
 * (App.tsx). Una sola definición, así el menú nunca ofrece una pantalla
 * que la guarda después rechaza.
 */
export const ACCESO = {
  planificar: { permiso: "plan:own", requiereEstudiante: true },
  docencia: { permiso: "schedule:teaching" },
  administrar: { permiso: "users:manage" },
} as const satisfies Record<string, Acceso>

/**
 * Fuente ÚNICA de la navegación: la usan el sidebar (escritorio), la
 * barra inferior (celular) y las guardas de ruta. Antes cada uno tenía su
 * propia lista copiada y podían desincronizarse (conexión uniforme: mismo
 * destino = mismo ícono y mismo nombre en las dos).
 *
 * Orden = el flujo real de un ciclo (efecto de posición serial):
 *   Dashboard (portada) → Malla (marcar lo aprobado) → Mis Cursos (armar
 *   y confirmar) → Mi Horario (consultar la semana, lo más usado durante
 *   el ciclo). Primero y último son los lugares que mejor se recuerdan:
 *   ahí van la portada y lo que se abre a diario.
 * Después, lo que depende del rol: docencia y administración. Cada
 * persona ve solo los destinos a los que tiene acceso (useNavegacion).
 */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: "/", label: "Dashboard", shortLabel: "Dashboard", description: "Tu resumen", icon: LayoutDashboard, acceso: ACCESO.planificar, grupo: "planificacion" },
  { to: "/malla", label: "Malla Curricular", shortLabel: "Malla", description: "Marcá lo aprobado", icon: BookOpen, acceso: ACCESO.planificar, grupo: "planificacion" },
  { to: "/mis-cursos", label: "Mis Cursos", shortLabel: "Cursos", description: "Armá tu horario", icon: ListChecks, acceso: ACCESO.planificar, grupo: "planificacion" },
  { to: "/horario", label: "Mi Horario", shortLabel: "Horario", description: "Tu semana", icon: CalendarDays, acceso: ACCESO.planificar, grupo: "planificacion" },
  { to: "/docencia", label: "Mis secciones", shortLabel: "Secciones", description: "Lo que impartís", icon: Presentation, acceso: ACCESO.docencia, grupo: "docencia" },
  { to: "/admin/usuarios", label: "Usuarios", shortLabel: "Usuarios", description: "Roles y accesos", icon: UsersRound, acceso: ACCESO.administrar, grupo: "administracion" },
]

/** Ruta que muestra el aviso de borrador sin confirmar. */
export const RUTA_BORRADOR = "/mis-cursos"

/** Los destinos que esta persona puede ver, en el orden del menú. */
export function navegacionPara(rol: Rol | undefined, tieneEstudiante: boolean): NavItem[] {
  return NAV_ITEMS.filter((item) => puedeAcceder(item.acceso, rol, tieneEstudiante))
}

/**
 * A dónde va alguien al entrar, o al pedir una pantalla que no le
 * corresponde: su primer destino del menú. Un estudiante cae en el
 * Dashboard; la cuenta SIHA-ADMIN, en Usuarios; un profesor, en sus
 * secciones. Sin destinos (no debería pasar), al login.
 */
export function rutaInicial(rol: Rol | undefined, tieneEstudiante: boolean): string {
  return navegacionPara(rol, tieneEstudiante)[0]?.to ?? "/login"
}
