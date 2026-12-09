import type { CarreraSigla, Estudiante } from "./academico"

/** Valores de usuario.rol (ver api/src/auth/permissions.ts). */
export type Rol = "estudiante" | "profesor" | "superadmin"

/** Identidad de quien inició sesión (tabla usuario, desde V12). */
export interface Usuario {
  idUsuario: number
  /** Cédula o DIMEX (cuentas heredadas pueden tener otro formato). */
  identificacion: string
  nombre: string
  correo: string
  rol: Rol
}

export interface RegistroRequest {
  identificacion: string
  nombre: string
  correo: string
  password: string
  carreraSigla: CarreraSigla
}

export interface LoginRequest {
  identificacion: string
  password: string
}

/**
 * Sesión = quién es (usuario) + su perfil académico, si lo tiene.
 * estudiante es null para cuentas sin perfil de estudiante (ej. un
 * profesor): la vista de cada rol llega en las fases siguientes.
 */
export interface Sesion {
  usuario: Usuario
  estudiante: Estudiante | null
}

/** Respuesta de POST /api/auth/registro y POST /api/auth/login. */
export interface SesionResponse extends Sesion {
  token: string
}

/** Respuesta de GET /api/auth/me. */
export type MeResponse = Sesion

/** Persona encontrada por GET /api/identidad/:identificacion (solo el nombre). */
export interface IdentidadEncontrada {
  encontrado: true
  identificacion: string
  tipo: "cedula" | "dimex"
  nombre: string
  nombres: string
  apellidos: string
}

/**
 * Respuesta 200 de GET /api/identidad/:identificacion. "No encontrada" es
 * una respuesta válida, no un error: cualquier 404 significa que la ruta
 * no existe (problema del servidor), nunca que la persona no existe.
 */
export type IdentidadResponse =
  | IdentidadEncontrada
  | { encontrado: false; identificacion: string; tipo: "cedula" | "dimex" }
