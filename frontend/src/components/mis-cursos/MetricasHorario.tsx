import { AlertTriangle, CheckCircle2 } from "lucide-react"
import type { ResumenSemana } from "@/hooks/useMisCursos"

/**
 * "5 cursos | 18 créditos | ✓ 0 choques": las tres métricas del borrador
 * como UN bloque (proximidad). Mismo componente en escritorio ("lg") y en
 * el celular ("sm"): mismas palabras, mismo orden, mismos íconos.
 */
export function MetricasHorario({ resumen, size = "lg" }: { resumen: ResumenSemana; size?: "sm" | "lg" }) {
  const { cursos, creditos, choques } = resumen
  const numero = size === "lg" ? "text-xl" : "text-sm"
  const pad = size === "lg" ? "px-4" : "px-2"
  const icono = size === "lg" ? "size-3.5" : "size-3"

  return (
    <dl className="flex items-center divide-x divide-border">
      <Metrica valor={cursos} etiqueta={cursos === 1 ? "curso" : "cursos"} numero={numero} pad={pad} />
      <Metrica valor={creditos} etiqueta="cr" etiquetaLarga="créditos" size={size} numero={numero} pad={pad} />
      <Metrica
        valor={choques}
        etiqueta={choques === 1 ? "choque" : "choques"}
        numero={`${numero} ${choques > 0 ? "text-warning" : ""}`}
        pad={pad}
        icono={
          choques > 0 ? (
            <AlertTriangle className={`${icono} text-warning`} />
          ) : (
            <CheckCircle2 className={`${icono} text-success`} />
          )
        }
      />
    </dl>
  )
}

/** Una métrica "valor + etiqueta". Exportada para otros resúmenes (ej. el del profesor). */
export function Metrica({
  valor,
  etiqueta,
  etiquetaLarga,
  size,
  numero,
  pad,
  icono,
}: {
  /** Número o texto ya formateado (ej. "7,5"). */
  valor: number | string
  etiqueta: string
  etiquetaLarga?: string
  size?: "sm" | "lg"
  numero: string
  pad: string
  icono?: React.ReactNode
}) {
  return (
    <div className={`flex items-baseline gap-1 ${pad} first:pl-0`}>
      <dd className={`flex items-center gap-1 font-semibold tabular-nums ${numero}`}>
        {icono}
        {valor}
      </dd>
      <dt className="text-xs text-muted-foreground">{size === "lg" && etiquetaLarga ? etiquetaLarga : etiqueta}</dt>
    </div>
  )
}
