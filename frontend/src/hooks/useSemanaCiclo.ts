import { useEffect, useMemo, useState } from "react"
import { semanaDeHoy, semanaInicial } from "@/lib/docencia"
import type { CalendarioCiclo } from "@/types/docencia"

/**
 * Qué semana del ciclo se está mirando. Lo comparten Mis secciones
 * (profesor) y Mi Horario (estudiante): la misma navegación en las dos
 * pantallas (similitud) y una sola implementación (DRY).
 *
 * - Efecto por defecto: arranca en la semana de hoy (o la primera/última
 *   si el ciclo no empezó o ya terminó).
 * - `reiniciarCon`: al cambiar de ciclo se vuelve a "hoy"; si no, quedaría
 *   la semana 12 del ciclo anterior aplicada al nuevo.
 */
export function useSemanaCiclo(calendario: CalendarioCiclo, reiniciarCon: unknown) {
  const hoy = useMemo(() => semanaDeHoy(calendario), [calendario])
  // null = "la de por defecto"; un número = la que eligió la persona.
  const [elegida, setElegida] = useState<number | null>(null)
  useEffect(() => setElegida(null), [reiniciarCon])

  const semana = Math.min(Math.max(elegida ?? semanaInicial(calendario), 1), calendario.semanas)
  return { semana, setSemana: setElegida, hoy, esSemanaDeHoy: hoy.semana === semana }
}
