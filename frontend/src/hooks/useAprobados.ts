import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { estudianteService } from "@/services/estudiante.service"
import { ApiError } from "@/services/api"
import { accionAprobado, progresoCiclo } from "@/lib/malla"
import type { CursoConProgreso, MallaProgresoResponse, SemestreProgreso } from "@/types/estudiante"

/** Un solo toast a la vez para estas acciones: si el estudiante marca 10
 * cursos seguidos, ve el último, no una pila de 10 (carga cognitiva). */
const TOAST_ID = "malla-aprobados"

function mensajeError(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback
}

/**
 * Todo lo de "marcar aprobado" en la Malla, en un solo hook:
 * - toggle de un curso (o abrir el selector / desasignar si es un slot),
 * - "Marcar ciclo completo" (varios a la vez),
 * - Deshacer en el toast, y un mensaje especial al completar un ciclo.
 *
 * Reemplaza al "modo edición" (botón "Marcar cursos aprobados" + banner +
 * Esc/click-afuera + deshacer de sesión): ya no hace falta entrar a un
 * modo para marcar, cada tarjeta tiene su acción visible. Cada cambio se
 * guarda al instante, como antes; el Deshacer pasa al toast, junto a la
 * acción que se quiere revertir.
 */
export function useAprobados(carnet: string | undefined, progreso: MallaProgresoResponse | undefined) {
  const queryClient = useQueryClient()
  const [pendientes, setPendientes] = useState<Set<string>>(new Set())
  // Sheet de "¿cuál curso aprobaste?" para slots GEN{n}/OPT{n}; null = cerrado.
  const [slotAbierto, setSlotAbierto] = useState<string | null>(null)

  const invalidar = () => queryClient.invalidateQueries({ queryKey: ["malla-progreso", carnet] })

  const marcarPendiente = (codigos: string[], activo: boolean) =>
    setPendientes((prev) => {
      const next = new Set(prev)
      for (const c of codigos) {
        if (activo) next.add(c)
        else next.delete(c)
      }
      return next
    })

  /** Ejecuta una tanda de llamadas mostrando spinner en esas tarjetas. */
  async function ejecutar(codigos: string[], tarea: () => Promise<unknown>) {
    marcarPendiente(codigos, true)
    try {
      await tarea()
      return true
    } finally {
      marcarPendiente(codigos, false)
      await invalidar()
    }
  }

  const marcar = (codigos: string[]) => Promise.all(codigos.map((c) => estudianteService.marcarAprobado(carnet!, c)))
  const desmarcar = (codigos: string[]) =>
    Promise.all(codigos.map((c) => estudianteService.desmarcarAprobado(carnet!, c)))

  /** ¿Con este curso aprobado, su ciclo queda completo? (antes de refetch) */
  function completaSuCiclo(curso: CursoConProgreso): SemestreProgreso | null {
    const semestre = progreso?.semestres.find((s) => s.cicloId === curso.cicloId)
    if (!semestre) return null
    const { completo, total, aprobados } = progresoCiclo(semestre)
    return !completo && total > 0 && aprobados === total - 1 ? semestre : null
  }

  async function toggle(curso: CursoConProgreso) {
    if (!carnet || pendientes.has(curso.codigo)) return
    const accion = accionAprobado(curso)

    if (accion === "abrir-selector") {
      setSlotAbierto(curso.codigo)
      return
    }

    if (accion === "desasignar-slot") {
      try {
        await ejecutar([curso.codigo], () => estudianteService.desasignarSlotMalla(carnet, curso.codigo))
        toast(`Quitaste ${curso.cursoRealCodigo ?? curso.nombre} de tus aprobados`, { id: TOAST_ID })
      } catch (err) {
        toast.error(mensajeError(err, "No se pudo quitar el curso. Intenta de nuevo."), { id: TOAST_ID })
      }
      return
    }

    const estabaAprobado = curso.estado === "aprobado"
    const cicloCompletado = estabaAprobado ? null : completaSuCiclo(curso)
    try {
      await ejecutar([curso.codigo], () => (estabaAprobado ? desmarcar([curso.codigo]) : marcar([curso.codigo])))
      const deshacer = {
        label: "Deshacer",
        onClick: () =>
          void ejecutar([curso.codigo], () => (estabaAprobado ? marcar([curso.codigo]) : desmarcar([curso.codigo]))),
      }
      if (cicloCompletado) {
        // Regla del pico y el final: completar un ciclo es un logro; se
        // celebra distinto a un check más.
        toast.success(`¡Completaste ${cicloCompletado.cicloNombre}!`, {
          id: TOAST_ID,
          description: `${curso.nombre} era el último que faltaba.`,
          action: deshacer,
        })
      } else {
        toast(estabaAprobado ? `${curso.nombre} ya no está aprobado` : `${curso.nombre} marcado como aprobado`, {
          id: TOAST_ID,
          action: deshacer,
        })
      }
    } catch (err) {
      toast.error(
        mensajeError(err, estabaAprobado ? "No se pudo desmarcar el curso." : "No se pudo marcar el curso como aprobado."),
        { id: TOAST_ID }
      )
    }
  }

  /** "Marcar ciclo completo": todos los marcables del ciclo de un golpe. */
  async function marcarCiclo(semestre: SemestreProgreso) {
    if (!carnet) return
    const { marcables, requierenSelector, nombresSelector } = progresoCiclo(semestre)
    const codigos = marcables.map((c) => c.codigo)
    if (codigos.length === 0) return
    const cantidad = `${codigos.length} ${codigos.length === 1 ? "curso aprobado" : "cursos aprobados"}`
    try {
      await ejecutar(codigos, () => marcar(codigos))
      // Solo se celebra "completo" si de verdad quedó completo: si faltan
      // espacios de Generales/Optativas, se dice qué falta (y dónde).
      const mensaje =
        requierenSelector === 0
          ? { titulo: `¡${semestre.cicloNombre} completo!`, detalle: `${cantidad}.` }
          : {
              titulo: `${cantidad} en ${semestre.cicloNombre}`,
              detalle: `Falta elegir qué curso aprobaste en: ${nombresSelector.join(", ")}.`,
            }
      toast.success(mensaje.titulo, {
        id: TOAST_ID,
        description: mensaje.detalle,
        action: { label: "Deshacer", onClick: () => void ejecutar(codigos, () => desmarcar(codigos)) },
      })
    } catch (err) {
      toast.error(mensajeError(err, "No se pudo marcar el ciclo. Intenta de nuevo."), { id: TOAST_ID })
    }
  }

  return {
    toggle,
    marcarCiclo,
    estaPendiente: (codigo: string) => pendientes.has(codigo),
    slotAbierto,
    setSlotAbierto,
  }
}
