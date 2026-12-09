/**
 * Política de roles y permisos de SIHA: el ÚNICO lugar donde se decide
 * qué puede hacer cada rol.
 *
 * Por qué en código y no en tablas (rol, permiso, rol_permiso):
 * - Con 3 roles fijos, las tablas agregan joins y pantallas de
 *   administración sin aportar nada (YAGNI).
 * - Un permiso nuevo casi siempre llega junto con código nuevo que lo usa:
 *   tenerlo aquí deja ambos en el mismo commit y bajo revisión.
 * - Si algún día hacen falta roles configurables, solo cambia la
 *   implementación de hasPermission; quien la usa no se entera.
 *
 * Las rutas preguntan por PERMISOS, nunca por roles ("¿puede gestionar
 * usuarios?", no "¿es superadmin?"): así, darle un permiso a otro rol es
 * cambiar una línea aquí y no buscar ifs por toda la API.
 */

/** Valores de usuario.rol (ver ck_usuario_rol en V12). */
export const ROLES = ["estudiante", "profesor", "superadmin"] as const;
export type Role = (typeof ROLES)[number];

export type Permission =
  /** Malla, oferta, matrícula e historial PROPIOS (exige además perfil de estudiante). */
  | "plan:own"
  /** Ver las secciones que imparte en cada ciclo. */
  | "schedule:teaching"
  /** Listar usuarios, cambiar roles, vincular profesores. */
  | "users:manage";

const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = {
  estudiante: ["plan:own"],
  profesor: ["schedule:teaching"],
  // El superadmin también planifica su propia carrera si tiene perfil de
  // estudiante (caso real: el administrador de SIHA es estudiante).
  superadmin: ["plan:own", "users:manage"],
};

/** Guarda de tipo: valida un rol que llega de afuera (JWT, body, BD). */
export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
