import { Metrica } from "@/components/mis-cursos/MetricasHorario"
import type { ResumenDocencia } from "@/lib/docencia"

/**
 * "3 secciones | 74 inscritos | 9 h/semana": el mismo bloque visual que
 * las métricas de Mi Horario (reusa Metrica), con lo que le importa a un
 * profesor. Créditos y choques son preguntas de estudiante.
 */
export function MetricasDocencia({ resumen, size = "lg" }: { resumen: ResumenDocencia; size?: "sm" | "lg" }) {
  const numero = size === "lg" ? "text-xl" : "text-sm"
  const pad = size === "lg" ? "px-4" : "px-2"
  // "0 h/semana" se leería como "no tenés clases"; si NINGUNA sección
  // tiene horario publicado, lo honesto es "todavía no se sabe" (—).
  const sinNingunHorario = resumen.secciones > 0 && resumen.sinHorario === resumen.secciones
  const horas = sinNingunHorario ? "—" : resumen.horasSemana.toLocaleString("es-CR")

  return (
    <dl className="flex items-center divide-x divide-border">
      <Metrica
        valor={resumen.secciones}
        etiqueta={resumen.secciones === 1 ? "sección" : "secciones"}
        numero={numero}
        pad={pad}
      />
      <Metrica valor={resumen.inscritos} etiqueta="inscritos" numero={numero} pad={pad} />
      <Metrica valor={horas} etiqueta="h" etiquetaLarga="h/semana" size={size} numero={numero} pad={pad} />
    </dl>
  )
}
