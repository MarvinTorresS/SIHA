import type { CarreraSigla, Estudiante } from "./academico"

export interface RegistroRequest {
  carnet: string
  nombre: string
  correo: string
  password: string
  carreraSigla: CarreraSigla
}

export interface LoginRequest {
  carnet: string
  password: string
}

/** Respuesta de POST /api/auth/registro y POST /api/auth/login. */
export interface SesionResponse {
  token: string
  estudiante: Estudiante
}

/** Respuesta de GET /api/auth/me. */
export interface MeResponse {
  estudiante: Estudiante
}

/** Body de POST /api/auth/password/forgot. */
export interface ForgotPasswordRequest {
  correo: string
}

/** Body de POST /api/auth/password/reset. El token viene del enlace del correo. */
export interface ResetPasswordRequest {
  token: string
  password: string
}

/** Respuesta con solo un mensaje para mostrar (forgot: 202, reset: 200). */
export interface MessageResponse {
  message: string
}
