/**
 * Asignación de "carriles" para bloques que se solapan en el tiempo, para
 * dibujarlos lado a lado en vez de uno encima del otro. Algoritmo greedy
 * clásico (mínimo de salas de reunión): cada bloque va al primer carril
 * cuyo último bloque ya terminó.
 *
 * Genérico sobre {start, end} (en cualquier unidad, ej. minutos) para que
 * lo reusen tanto la semana compacta (DOM) como la exportación a PNG
 * (canvas), que dibujan con geometrías distintas.
 */
export interface LaneItem {
  start: number
  end: number
}

export function assignLanes<T extends LaneItem>(
  items: T[]
): { placed: Array<T & { lane: number }>; laneCount: number } {
  const sorted = [...items].sort((a, b) => a.start - b.start)
  const laneEnds: number[] = []
  const placed = sorted.map((item) => {
    let lane = laneEnds.findIndex((end) => end <= item.start)
    if (lane === -1) {
      lane = laneEnds.length
      laneEnds.push(item.end)
    } else {
      laneEnds[lane] = item.end
    }
    return { ...item, lane }
  })
  return { placed, laneCount: Math.max(laneEnds.length, 1) }
}
