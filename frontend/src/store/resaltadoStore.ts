import { create } from "zustand"

interface ResaltadoState {
  /** Curso que el estudiante está señalando en este momento (hover sobre
   * su tarjeta o su chip) o que acaba de agregar. La semana resalta sus
   * bloques con el mismo color: así tarjeta, chip y bloque se perciben como
   * UNA misma cosa (conexión uniforme). */
  codigoCurso: string | null
  /** true durante ~1 s justo después de agregar: el bloque "late" una vez
   * para confirmar dónde cayó el curso (momento pico de la tarea). */
  recienAgregado: boolean
  resaltar: (codigoCurso: string | null) => void
  marcarAgregado: (codigoCurso: string) => void
}

let timer: ReturnType<typeof setTimeout> | undefined

/**
 * Estado de UI efímero, separado de useHorarioStore a propósito: el store
 * de horario es el modelo (qué secciones hay); esto es solo "qué se está
 * señalando". Mezclarlos haría que cada hover recalcule los choques.
 */
export const useResaltadoStore = create<ResaltadoState>((set) => ({
  codigoCurso: null,
  recienAgregado: false,
  resaltar: (codigoCurso) => set({ codigoCurso, recienAgregado: false }),
  marcarAgregado: (codigoCurso) => {
    clearTimeout(timer)
    set({ codigoCurso, recienAgregado: true })
    timer = setTimeout(() => set({ codigoCurso: null, recienAgregado: false }), 1200)
  },
}))
