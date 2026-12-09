import type { Rol } from "@/types/auth"

/**
 * Permisos de cada rol, del lado del navegador.
 *
 * ESPEJO de api/src/auth/permissions.ts. La seguridad la hace SIEMPRE el
 * backend (requirePermission en cada ruta): aquí solo se decide qué
 * MOSTRAR -- qué destinos del menú y qué pantallas -- para no ofrecerle a
 * nadie algo que la API le va a negar. Si cambia uno, cambiar el otro.
 */
export type Permiso = "plan:own" | "schedule:teaching" | "users:manage"

const PERMISOS_POR_ROL: Readonly<Record<Rol, readonly Permiso[]>> = {
  estudiante: ["plan:own"],
  profesor: ["schedule:teaching"],
  superadmin: ["plan:own", "users:manage"],
}

export function tienePermiso(rol: Rol | undefined, permiso: Permiso): boolean {
  return rol ? PERMISOS_POR_ROL[rol].includes(permiso) : false
}

/**
 * Lo que una pantalla exige para mostrarse. Planificar exige además el
 * perfil de estudiante: un superadmin sin perfil (la cuenta SIHA-ADMIN)
 * tiene el permiso, pero no tiene malla que planificar.
 */
export interface Acceso {
  permiso: Permiso
  requiereEstudiante?: boolean
}

export function puedeAcceder(acceso: Acceso, rol: Rol | undefined, tieneEstudiante: boolean): boolean {
  return tienePermiso(rol, acceso.permiso) && (!acceso.requiereEstudiante || tieneEstudiante)
}

/** Nombre de cada rol para mostrar (badges, filtros, menú de usuario). */
export const ROTULO_ROL: Readonly<Record<Rol, string>> = {
  estudiante: "Estudiante",
  profesor: "Profesor",
  superadmin: "Superadmin",
}
