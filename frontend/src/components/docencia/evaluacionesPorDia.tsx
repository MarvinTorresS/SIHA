import { EvaluacionChip, type EvaluacionEnGrilla } from "@/components/docencia/EvaluacionChip"
import { DIAS } from "@/lib/docencia"

/**
 * Arma el contenido de la fila de la fecha (WeekGrid.dayExtras) a partir
 * de las evaluaciones de UNA semana. `cursoDe` traduce el NRC al nombre
 * del curso; `onEditar` es lo que pasa al tocar un chip (editar en Mis
 * secciones, ver el detalle en Mi Horario); se omite en un ciclo finalizado.
 */
export function evaluacionesPorDia<T extends EvaluacionEnGrilla>(
  evaluaciones: T[],
  cursoDe: (nrc: string) => string,
  onEditar?: (e: T) => void,
  accion?: string
): Partial<Record<string, React.ReactNode>> {
  return Object.fromEntries(
    DIAS.map((dia) => {
      const delDia = evaluaciones.filter((e) => e.dia === dia)
      if (delDia.length === 0) return [dia, null]
      return [
        dia,
        <div key={dia} className="flex flex-col gap-0.5">
          {delDia.map((e) => (
            <EvaluacionChip
              key={e.id}
              evaluacion={e}
              curso={cursoDe(e.nrc)}
              onClick={onEditar ? () => onEditar(e) : undefined}
              accion={accion}
            />
          ))}
        </div>,
      ]
    })
  )
}
