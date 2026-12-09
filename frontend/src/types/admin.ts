import type { Rol } from "./auth"

/**
 * Tipos del panel de administración. ESPEJO de las respuestas de
 * api/src/services/usuarios.service.ts (UsuarioAdmin, PaginaUsuarios...).
 */

/** Una fila de la tabla de usuarios. */
export interface UsuarioAdmin {
  idUsuario: number
  identificacion: string
  nombre: string
  correo: string
  rol: Rol
  /** Carrera del perfil de estudiante, si lo tiene. */
  carrera: { sigla: string; nombre: string } | null
  /** Profesor de Banner vinculado, si es profesor y ya se vinculó. */
  profesor: { idProfesor: number; nombre: string } | null
  creadoEn: string
}

/** Conteos de toda la base (no de la página): alimentan los filtros y el aviso. */
export interface ResumenUsuarios {
  porRol: Record<Rol, number>
  profesoresSinVincular: number
}

/** Respuesta de GET /api/admin/usuarios. */
export interface PaginaUsuarios {
  usuarios: UsuarioAdmin[]
  total: number
  pagina: number
  tamanoPagina: number
  resumen: ResumenUsuarios
}

export interface FiltrosUsuarios {
  buscar: string
  /** null = todos los roles. */
  rol: Rol | null
  pagina: number
}

/** Un cambio de rol registrado (GET /api/admin/usuarios/:id/historial). */
export interface CambioDeRol {
  fecha: string
  rolAnterior: Rol
  rolNuevo: Rol
  /** Nombre de quien hizo el cambio; null si esa cuenta ya no existe. */
  actor: string | null
}

/** Profesor del catálogo de Banner (GET /api/admin/profesores). */
export interface ProfesorCatalogo {
  idProfesor: number
  nombre: string
  correo: string | null
  /** Cuenta a la que ya está vinculado, si alguna. */
  usuario: { idUsuario: number; nombre: string } | null
}
