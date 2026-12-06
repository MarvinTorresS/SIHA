import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { estudianteService } from "@/services/estudiante.service"
import { ApiError } from "@/services/api"
import { accionAprobado, codigoParaAprobar, desmarcarVuelveACursando, progresoCiclo } from "@/lib/malla"
import type { CursoConProgreso, MallaProgresoResponse, SemestreProgreso } from "@/types/estudiante"

/** Un solo toast a la vez para estas acciones: si el estudiante marca 10
 * cursos seguidos, ve el último, no una pila de 10 (carga cognitiva). */
const TOAST_ID = "malla-aprobados"

function mensajeError(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback
}

/** Nombre que el estudiante reconoce: el del curso real si llena un slot
 * (ej. "LA MUSICA EN EL CINE"), si no el de la tarjeta. */
function nombreVisible(curso: CursoConProgreso) {
  return curso.cursoRealNombre ?? curso.nombre
}

/**
 * Todo lo de "marcar aprobado" en la Malla, en un solo hook:
 * - toggle de un curso (o abrir el selector si es un slot vacío),
 * - panel "Marcar los N que faltan" de un ciclo (revisar y confirmar),
 * - Deshacer en el toast, y un mensaje especial al completar un ciclo.
 *
 * Regla central: el inverso de cada acción depende de cómo estaba el
 * curso ANTES. Aprobar algo pendiente se deshace borrando la fila;
 * aprobar algo que se estaba cursando se deshace volviendo a "cursando"
 * (si no, Deshacer daría de baja la matrícula sin que nadie lo pidiera).
 */
export function useAprobados(carnet: string | undefined, progreso: MallaProgresoResponse | undefined) {
  const queryClient = useQueryClient()
  const [pendientes, setPendientes] = useState<Set<string>>(new Set())
  // Sheet de "¿cuál curso aprobaste?" para slots GEN{n}/OPT{n}; null = cerrado.
  const [slotAbierto, setSlotAbierto] = useState<string | null>(null)
  // Panel "Marcar los N que faltan": se guarda solo el id del ciclo y el
  // semestre se deriva de `progreso`, así el panel nunca muestra datos
  // viejos después de un refetch.
  const [cicloPanelId, setCicloPanelId] = useState<string | null>(null)
  const cicloPanel = progreso?.semestres.find((s) => s.cicloId === cicloPanelId) ?? null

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

  /** Ejecuta una tanda de llamadas mostrando spinner en esas tarjetas
   * (`codigos` = código de la TARJETA, que en un slot es GEN1_ADM). */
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

  // --- Operaciones atómicas sobre un curso (la API, sin UI) -------------

  /** Aprueba el curso: el real si es un slot ocupado (EGA118, no GEN1_ADM). */
  const aprobar = (curso: CursoConProgreso) => estudianteService.marcarAprobado(carnet!, codigoParaAprobar(curso))

  /** Inverso de `aprobar`, según el estado que tenía ANTES de aprobarlo. */
  const revertirAprobar = (curso: CursoConProgreso) =>
    curso.estado === "cursando"
      ? estudianteService.volverACursando(carnet!, codigoParaAprobar(curso))
      : estudianteService.desmarcarAprobado(carnet!, codigoParaAprobar(curso))

  /** Quita un "aprobado": vuelve a cursando si conserva su matrícula; si
   * no, desvincula el slot o borra la fila según el tipo de tarjeta. */
  const quitarAprobado = (curso: CursoConProgreso) => {
    if (desmarcarVuelveACursando(curso)) {
      return estudianteService.volverACursando(carnet!, curso.cursoRealCodigo ?? curso.codigo)
    }
    if (accionAprobado(curso) === "desasignar-slot") {
      return estudianteService.desasignarSlotMalla(carnet!, curso.codigo)
    }
    return estudianteService.desmarcarAprobado(carnet!, curso.codigo)
  }

  // --- Acciones de la UI -------------------------------------------------

  /** ¿Con este curso aprobado, su ciclo queda completo? (antes de refetch) */
  function completaSuCiclo(curso: CursoConProgreso): SemestreProgreso | null {
    const semestre = progreso?.semestres.find((s) => s.cicloId === curso.cicloId)
    if (!semestre) return null
    const { completo, total, aprobados } = progresoCiclo(semestre)
    return !completo && total > 0 && aprobados === total - 1 ? semestre : null
  }

  async function quitar(curso: CursoConProgreso) {
    const vuelveACursando = desmarcarVuelveACursando(curso)
    // Desvincular un slot no tiene Deshacer: re-asignarlo es elegir de
    // nuevo en el Sheet (mismo comportamiento de antes).
    const conDeshacer = vuelveACursando || accionAprobado(curso) !== "desasignar-slot"
    try {
      await ejecutar([curso.codigo], () => quitarAprobado(curso))
      toast(
        vuelveACursando ? `${nombreVisible(curso)} volvió a Cursando` : `${nombreVisible(curso)} ya no está aprobado`,
        {
          id: TOAST_ID,
          action: conDeshacer
            ? {
                label: "Deshacer",
                onClick: () =>
                  void ejecutar([curso.codigo], () =>
                    estudianteService.marcarAprobado(carnet!, curso.cursoRealCodigo ?? curso.codigo)
                  ),
              }
            : undefined,
        }
      )
    } catch (err) {
      toast.error(mensajeError(err, "No se pudo desmarcar el curso."), { id: TOAST_ID })
    }
  }

  async function marcarUno(curso: CursoConProgreso) {
    const cicloCompletado = completaSuCiclo(curso)
    try {
      await ejecutar([curso.codigo], () => aprobar(curso))
      const deshacer = {
        label: "Deshacer",
        onClick: () => void ejecutar([curso.codigo], () => revertirAprobar(curso)),
      }
      if (cicloCompletado) {
        // Regla del pico y el final: completar un ciclo es un logro; se
        // celebra distinto a un check más.
        toast.success(`¡Completaste ${cicloCompletado.cicloNombre}!`, {
          id: TOAST_ID,
          description: `${nombreVisible(curso)} era el último que faltaba.`,
          action: deshacer,
        })
      } else {
        toast(`${nombreVisible(curso)} marcado como aprobado`, { id: TOAST_ID, action: deshacer })
      }
    } catch (err) {
      toast.error(mensajeError(err, "No se pudo marcar el curso como aprobado."), { id: TOAST_ID })
    }
  }

  async function toggle(curso: CursoConProgreso) {
    if (!carnet || pendientes.has(curso.codigo)) return
    if (accionAprobado(curso) === "abrir-selector") {
      setSlotAbierto(curso.codigo)
      return
    }
    if (curso.estado === "aprobado") await quitar(curso)
    else await marcarUno(curso)
  }

  /**
   * Confirma el panel del ciclo: aprueba de un golpe los cursos que el
   * estudiante dejó seleccionados (los cursando vienen preseleccionados).
   */
  async function marcarCursos(semestre: SemestreProgreso, cursos: CursoConProgreso[]) {
    if (!carnet || cursos.length === 0) return
    const { aprobados, total, requierenSelector, nombresSelector } = progresoCiclo(semestre)
    const codigos = cursos.map((c) => c.codigo)
    const cantidad = `${cursos.length} ${cursos.length === 1 ? "curso aprobado" : "cursos aprobados"}`
    const quedaCompleto = aprobados + cursos.length === total
    const sinMarcar = total - aprobados - cursos.length - requierenSelector

    try {
      await ejecutar(codigos, () => Promise.all(cursos.map(aprobar)))
      setCicloPanelId(null)
      // Solo se celebra "completo" si de verdad quedó completo; si no, se
      // dice qué falta (y dónde).
      const detalle = quedaCompleto
        ? `${cantidad}.`
        : requierenSelector > 0
          ? `Falta elegir qué curso aprobaste en: ${nombresSelector.join(", ")}.`
          : `${sinMarcar} ${sinMarcar === 1 ? "queda" : "quedan"} sin marcar.`
      toast.success(quedaCompleto ? `¡${semestre.cicloNombre} completo!` : `${cantidad} en ${semestre.cicloNombre}`, {
        id: TOAST_ID,
        description: detalle,
        action: {
          label: "Deshacer",
          onClick: () => void ejecutar(codigos, () => Promise.all(cursos.map(revertirAprobar))),
        },
      })
    } catch (err) {
      toast.error(mensajeError(err, "No se pudo marcar el ciclo. Intenta de nuevo."), { id: TOAST_ID })
    }
  }

  return {
    toggle,
    marcarCursos,
    estaPendiente: (codigo: string) => pendientes.has(codigo),
    slotAbierto,
    setSlotAbierto,
    cicloPanel,
    abrirPanelCiclo: (semestre: SemestreProgreso) => setCicloPanelId(semestre.cicloId),
    cerrarPanelCiclo: () => setCicloPanelId(null),
    /** Desde el panel del ciclo: cierra el panel y abre el selector del slot. */
    elegirCursoDeSlot: (slotCodigo: string) => {
      setCicloPanelId(null)
      setSlotAbierto(slotCodigo)
    },
  }
}
