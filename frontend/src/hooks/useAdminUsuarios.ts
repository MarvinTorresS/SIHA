import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { adminService } from "@/services/admin.service"
import { ApiError } from "@/services/api"
import { ROTULO_ROL } from "@/lib/permisos"
import type { Rol } from "@/types/auth"
import type { FiltrosUsuarios, UsuarioAdmin } from "@/types/admin"

/**
 * Datos del panel de usuarios (TanStack Query).
 *
 * Todas las claves cuelgan de ["admin"]: después de cualquier cambio se
 * invalida ese prefijo y se refrescan juntos la tabla, los conteos del
 * resumen, el historial y el catálogo de profesores. Es más simple y más
 * seguro que calcular a mano qué conteo cambió con cada acción.
 */
const CLAVE = {
  usuarios: (filtros: FiltrosUsuarios) => ["admin", "usuarios", filtros] as const,
  historial: (idUsuario: number) => ["admin", "historial", idUsuario] as const,
  profesores: (buscar: string) => ["admin", "profesores", buscar] as const,
}

export function useUsuariosAdmin(filtros: FiltrosUsuarios) {
  return useQuery({
    queryKey: CLAVE.usuarios(filtros),
    queryFn: () => adminService.listarUsuarios(filtros),
    // Mientras llega la página nueva (otra búsqueda, otro filtro) se
    // queda la anterior en pantalla: la tabla no parpadea a vacía.
    placeholderData: keepPreviousData,
  })
}

export function useHistorialRol(idUsuario: number | null) {
  return useQuery({
    queryKey: CLAVE.historial(idUsuario ?? 0),
    queryFn: () => adminService.historial(idUsuario!),
    enabled: idUsuario !== null,
  })
}

export function useProfesoresCatalogo(buscar: string, enabled: boolean) {
  return useQuery({
    queryKey: CLAVE.profesores(buscar),
    queryFn: () => adminService.listarProfesores(buscar),
    enabled,
    placeholderData: keepPreviousData,
  })
}

/** Mensaje legible de un error de la API (409 trae el motivo de negocio). */
function mensajeDe(err: unknown): string {
  return err instanceof ApiError ? err.message : "No se pudo guardar. Intentá de nuevo."
}

/**
 * Las tres escrituras del panel. Comparten el mismo cierre: refrescar
 * todo ["admin"] y avisar con un toast; por eso viven juntas.
 */
export function useAccionesUsuario() {
  const queryClient = useQueryClient()
  const refrescar = () => queryClient.invalidateQueries({ queryKey: ["admin"] })

  const cambiarRol = useMutation({
    mutationFn: ({ idUsuario, rol }: { idUsuario: number; rol: Rol }) =>
      adminService.cambiarRol(idUsuario, rol),
    onSuccess: (usuario: UsuarioAdmin) => {
      toast.success(`${usuario.nombre} ahora es ${ROTULO_ROL[usuario.rol].toLowerCase()}`, {
        description: "Su sesión se cerró: verá el cambio al volver a entrar.",
      })
      return refrescar()
    },
    onError: (err) => toast.error(mensajeDe(err)),
  })

  const vincular = useMutation({
    mutationFn: ({ idUsuario, idProfesor }: { idUsuario: number; idProfesor: number }) =>
      adminService.vincularProfesor(idUsuario, idProfesor),
    onSuccess: () => {
      toast.success("Profesor vinculado")
      return refrescar()
    },
    onError: (err) => toast.error(mensajeDe(err)),
  })

  const desvincular = useMutation({
    mutationFn: (idUsuario: number) => adminService.desvincularProfesor(idUsuario),
    onSuccess: () => {
      toast.success("Vínculo quitado")
      return refrescar()
    },
    onError: (err) => toast.error(mensajeDe(err)),
  })

  return { cambiarRol, vincular, desvincular }
}
