import { api } from "./api"
import type { Rol } from "@/types/auth"
import type {
  CambioDeRol,
  FiltrosUsuarios,
  PaginaUsuarios,
  ProfesorCatalogo,
  UsuarioAdmin,
} from "@/types/admin"

/**
 * Llamadas HTTP del panel de administración (todo /api/admin exige el
 * permiso users:manage en el backend). Solo transporte: ni caché ni
 * estado; de eso se encarga useAdminUsuarios con TanStack Query.
 */
export const adminService = {
  listarUsuarios: ({ buscar, rol, pagina }: FiltrosUsuarios) => {
    // URLSearchParams codifica tildes y espacios de la búsqueda; los
    // filtros vacíos no se mandan (el backend los toma como "todos").
    const params = new URLSearchParams({ pagina: String(pagina) })
    if (buscar.trim()) params.set("buscar", buscar.trim())
    if (rol) params.set("rol", rol)
    return api.get<PaginaUsuarios>(`/admin/usuarios?${params}`)
  },

  cambiarRol: (idUsuario: number, rol: Rol) =>
    api.patch<UsuarioAdmin>(`/admin/usuarios/${idUsuario}/rol`, { rol }),

  historial: (idUsuario: number) =>
    api.get<CambioDeRol[]>(`/admin/usuarios/${idUsuario}/historial`),

  listarProfesores: (buscar: string) => {
    const params = new URLSearchParams()
    if (buscar.trim()) params.set("buscar", buscar.trim())
    return api.get<ProfesorCatalogo[]>(`/admin/profesores?${params}`)
  },

  vincularProfesor: (idUsuario: number, idProfesor: number) =>
    api.put<UsuarioAdmin>(`/admin/usuarios/${idUsuario}/profesor`, { idProfesor }),

  desvincularProfesor: (idUsuario: number) =>
    api.delete<void>(`/admin/usuarios/${idUsuario}/profesor`),
}
