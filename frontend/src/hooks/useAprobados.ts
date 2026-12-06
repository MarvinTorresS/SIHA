import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { estudianteService } from "@/services/estudiante.service"
import { ApiError } from "@/services/api"
import {
  accionAprobado,
  agruparSlotsPorTipo,
  codigoParaAprobar,
  desmarcarVuelveACursando,
  progresoCiclo,
} from "@/lib/malla"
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
 * - "Marcar ciclo completo" (y abrir el selector con los espacios vacíos),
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
  // Selector de Generales/Optativas como COLA de grupos de slots: el
  // primero es el que está abierto. Tocar una tarjeta encola [ese slot];
  // "Marcar ciclo completo" encola los vacíos del ciclo agrupados por tipo
  // ([GEN1, GEN2], luego [OPT1]) y al cerrar uno se abre el siguiente.
  const [colaSelector, setColaSelector] = useState<string[][]>([])
  const slotsAbiertos = colaSelector[0] ?? []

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
      setColaSelector([[curso.codigo]])
      return
    }
    if (curso.estado === "aprobado") await quitar(curso)
    else await marcarUno(curso)
  }

  /**
   * "Marcar ciclo completo", en dos partes:
   * 1. Aprueba de un golpe lo marcable directo: cursos normales y las
   *    generales/optativas que se están cursando (slot ya ocupado).
   * 2. Si quedan espacios de Generales/Optativas VACÍOS (aprobados en otro
   *    ciclo, sin curso asignado), abre el selector lateral con todos ellos
   *    para elegir de una vez cuáles se aprobaron -- no se pueden marcar a
   *    ciegas porque hay que saber CUÁL curso real fue.
   */
  async function marcarCiclo(semestre: SemestreProgreso) {
    if (!carnet) return
    const { marcables, slotsVacios } = progresoCiclo(semestre)
    const grupos = agruparSlotsPorTipo(slotsVacios)

    if (marcables.length > 0) {
      const codigos = marcables.map((c) => c.codigo)
      const cantidad = `${marcables.length} ${marcables.length === 1 ? "curso aprobado" : "cursos aprobados"}`
      try {
        await ejecutar(codigos, () => Promise.all(marcables.map(aprobar)))
        // Solo se celebra "completo" si de verdad quedó completo; si no, se
        // dice qué falta (el selector ya se está abriendo al lado).
        toast.success(grupos.length === 0 ? `¡${semestre.cicloNombre} completo!` : `${cantidad} en ${semestre.cicloNombre}`, {
          id: TOAST_ID,
          description: grupos.length === 0 ? `${cantidad}.` : "Ahora elegí cuáles Generales u Optativas aprobaste.",
          action: {
            label: "Deshacer",
            onClick: () => void ejecutar(codigos, () => Promise.all(marcables.map(revertirAprobar))),
          },
        })
      } catch (err) {
        toast.error(mensajeError(err, "No se pudo marcar el ciclo. Intenta de nuevo."), { id: TOAST_ID })
        return
      }
    }

    if (grupos.length > 0) setColaSelector(grupos)
  }

  return {
    toggle,
    marcarCiclo,
    estaPendiente: (codigo: string) => pendientes.has(codigo),
    /** Slots del selector abierto ([] = cerrado). */
    slotsAbiertos,
    /** Cierra el grupo actual; si hay otro en cola (ej. OPT tras GEN), se abre. */
    cerrarSelector: () => setColaSelector((cola) => cola.slice(1)),
  }
}
