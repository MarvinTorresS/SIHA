import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { etiquetaBloque, nombreEvaluacion } from "@/lib/docencia"
import { ApiError } from "@/services/api"
import { docenciaService } from "@/services/docencia.service"
import { useAuthStore } from "@/store/authStore"
import type { BloqueInput, BloquePersonal, Evaluacion, EvaluacionInput } from "@/types/docencia"

const TOAST_ID = "docencia-agenda"

function mensajeError(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback
}

/** Lo que el formulario pide guardar: un bloque o una evaluación, nuevo o editado. */
export type Guardado =
  | { kind: "bloque"; id: number | null; datos: BloqueInput }
  | { kind: "evaluacion"; id: number | null; datos: EvaluacionInput }

/**
 * Fachada de la planificación docente (mismo patrón que useMisCursos):
 * la página no sabe de endpoints, claves de caché ni toasts. Expone la
 * agenda del ciclo y cuatro acciones: guardar, eliminar, copiar y deshacer.
 *
 * Regla del pico y el final: cada acción termina con un toast corto y, si
 * borra o crea algo, con "Deshacer" — equivocarse no cuesta nada.
 */
export function useAgendaDocencia(periodo: string | undefined) {
  const idUsuario = useAuthStore((s) => s.usuario?.idUsuario)
  const queryClient = useQueryClient()
  const queryKey = ["docencia", idUsuario, "agenda", periodo]

  const agenda = useQuery({
    queryKey,
    queryFn: () => docenciaService.obtenerAgenda(periodo!),
    enabled: !!periodo,
  })

  const refrescar = () => queryClient.invalidateQueries({ queryKey })

  const guardarMutation = useMutation({
    mutationFn: async (g: Guardado): Promise<BloquePersonal | Evaluacion> => {
      if (g.kind === "bloque") {
        return g.id === null
          ? docenciaService.crearBloque(periodo!, g.datos)
          : docenciaService.actualizarBloque(g.id, g.datos)
      }
      return g.id === null
        ? docenciaService.crearEvaluacion(periodo!, g.datos)
        : docenciaService.actualizarEvaluacion(g.id, g.datos)
    },
    onSettled: refrescar,
  })

  const eliminarMutation = useMutation({
    mutationFn: (g: { kind: "bloque" | "evaluacion"; id: number }) =>
      g.kind === "bloque" ? docenciaService.eliminarBloque(g.id) : docenciaService.eliminarEvaluacion(g.id),
    onSettled: refrescar,
  })

  const copiarMutation = useMutation({
    mutationFn: () => docenciaService.copiarBloquesCicloAnterior(periodo!),
    onSettled: refrescar,
  })

  /** Guarda y avisa. Devuelve true si salió bien (el formulario se cierra). */
  async function guardar(g: Guardado): Promise<boolean> {
    try {
      const guardado = await guardarMutation.mutateAsync(g)
      if (g.id === null) {
        const texto =
          g.kind === "bloque"
            ? g.datos.tipo === "otro"
              ? "Bloque agregado a tu semana"
              : `Bloque de ${etiquetaBloque(g.datos.tipo).toLowerCase()} agregado a tu semana`
            : `«${nombreEvaluacion(g.datos)}» quedó en la semana ${g.datos.semana}`
        toast.success(texto, {
          id: TOAST_ID,
          action: {
            label: "Deshacer",
            onClick: () => void eliminarMutation.mutateAsync({ kind: g.kind, id: guardado.id }),
          },
        })
      } else {
        toast.success("Cambios guardados", { id: TOAST_ID })
      }
      return true
    } catch (err) {
      toast.error(mensajeError(err, "No se pudo guardar. Intentá de nuevo."), { id: TOAST_ID })
      return false
    }
  }

  /** Elimina con "Deshacer" (vuelve a crearlo con los mismos datos). */
  async function eliminar(g: Guardado & { id: number }): Promise<boolean> {
    try {
      await eliminarMutation.mutateAsync({ kind: g.kind, id: g.id })
      toast(g.kind === "bloque" ? "Bloque eliminado" : "Evaluación eliminada", {
        id: TOAST_ID,
        action: {
          label: "Deshacer",
          onClick: () => void guardarMutation.mutateAsync({ ...g, id: null } as Guardado),
        },
      })
      return true
    } catch (err) {
      toast.error(mensajeError(err, "No se pudo eliminar. Intentá de nuevo."), { id: TOAST_ID })
      return false
    }
  }

  async function copiarCicloAnterior() {
    try {
      const { copiados, desde } = await copiarMutation.mutateAsync()
      toast.success(
        copiados === 0
          ? "Esos bloques ya estaban en tu semana"
          : `Listo: ${copiados} ${copiados === 1 ? "bloque copiado" : "bloques copiados"} de ${desde.nombre}`,
        { id: TOAST_ID }
      )
    } catch (err) {
      toast.error(mensajeError(err, "No se pudieron copiar los bloques."), { id: TOAST_ID })
    }
  }

  return {
    agenda: agenda.data,
    isLoading: agenda.isLoading,
    error: agenda.error,
    guardar,
    eliminar,
    copiarCicloAnterior,
    guardando: guardarMutation.isPending || eliminarMutation.isPending,
    copiando: copiarMutation.isPending,
  }
}
