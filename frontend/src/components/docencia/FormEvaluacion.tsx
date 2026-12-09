import { useId } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ChipGroup, VisibleSwitch } from "@/components/docencia/controles"
import { DIAS, DIA_CORTO, TIPOS_EVALUACION, fechaCorta, fechasDeSemana, primerDiaDeClase, rangoDeSemana } from "@/lib/docencia"
import { formatearTitulo } from "@/lib/texto"
import type { CalendarioCiclo, DiaSemana, EvaluacionInput, TipoEvaluacion } from "@/types/docencia"
import type { Seccion } from "@/types/seccion"

interface FormEvaluacionProps {
  value: EvaluacionInput
  onChange: (v: EvaluacionInput) => void
  secciones: Seccion[]
  calendario: CalendarioCiclo
}

/**
 * Formulario de una evaluación.
 *
 * - Reconocer en vez de recordar: la sección se elige por NOMBRE del curso
 *   y grupo (no por NRC); cada semana muestra sus fechas; los días en que
 *   esa sección tiene clase llevan un punto.
 * - Efecto por defecto: semana = la que se está mirando, día = el primer
 *   día de clase de la sección. Al cambiar de sección, el día la sigue.
 */
export function FormEvaluacion({ value, onChange, secciones, calendario }: FormEvaluacionProps) {
  const set = (cambios: Partial<EvaluacionInput>) => onChange({ ...value, ...cambios })
  const idSemana = useId()
  const idTitulo = useId()
  const seccion = secciones.find((s) => s.nrc === value.nrc)
  const diasDeClase = new Set(seccion?.horarios.map((h) => h.dia) ?? [])
  const fechas = fechasDeSemana(calendario, value.semana)

  function cambiarSeccion(nrc: string) {
    const nueva = secciones.find((s) => s.nrc === nrc)
    // Si el día elegido no es de clase de la nueva sección, se mueve al primero que sí.
    const tieneClase = nueva?.horarios.some((h) => h.dia === value.dia)
    set({ nrc, dia: tieneClase ? value.dia : primerDiaDeClase(nueva) })
  }

  return (
    <div className="space-y-5">
      <ChipGroup
        legend="Tipo"
        opciones={TIPOS_EVALUACION.map((t) => ({ id: t.id, label: t.label }))}
        value={value.tipo}
        onChange={(tipo: TipoEvaluacion) => set({ tipo })}
      />

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Sección</legend>
        <div className="space-y-1.5">
          {secciones.map((s) => {
            const activo = s.nrc === value.nrc
            return (
              <button
                key={s.nrc}
                type="button"
                aria-pressed={activo}
                onClick={() => cambiarSeccion(s.nrc)}
                className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                  activo ? "border-foreground bg-foreground text-background" : "border-border hover:bg-muted"
                }`}
              >
                <span className="min-w-0 truncate font-medium">{formatearTitulo(s.titulo)}</span>
                <span className={`shrink-0 text-xs ${activo ? "text-background/80" : "text-muted-foreground"}`}>
                  Grupo {s.seccion}
                </span>
              </button>
            )
          })}
        </div>
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor={idSemana}>Semana</Label>
        <Select value={String(value.semana)} onValueChange={(v) => set({ semana: Number(v) })}>
          <SelectTrigger id={idSemana} className="w-full tabular-nums">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {Array.from({ length: calendario.semanas }, (_, i) => i + 1).map((n) => {
              const rango = rangoDeSemana(calendario, n)
              return (
                <SelectItem key={n} value={String(n)} className="tabular-nums">
                  Semana {n}
                  {rango ? ` · ${rango}` : ""}
                </SelectItem>
              )
            })}
          </SelectContent>
        </Select>
      </div>

      <ChipGroup
        legend="Día"
        columnas={6}
        opciones={DIAS.map((d) => ({
          id: d,
          label: fechas ? `${DIA_CORTO[d]} ${fechas[d].getUTCDate()}` : DIA_CORTO[d],
          aria: `${d}${fechas ? ` ${fechaCorta(fechas[d])}` : ""}${diasDeClase.has(d) ? ", tiene clase" : ""}`,
          destacado: diasDeClase.has(d),
        }))}
        value={value.dia}
        onChange={(dia: DiaSemana) => set({ dia })}
        ayuda={diasDeClase.size > 0 ? "El punto marca los días con clase de esa sección." : undefined}
      />

      <div className="space-y-2">
        <Label htmlFor={idTitulo}>
          Título <span className="font-normal text-muted-foreground">(opcional)</span>
        </Label>
        <Input
          id={idTitulo}
          value={value.titulo}
          maxLength={120}
          onChange={(e) => set({ titulo: e.target.value })}
          placeholder="Ej. Quiz 1 · recursión"
        />
      </div>

      <VisibleSwitch
        checked={value.visible}
        onChange={(visible) => set({ visible })}
        titulo="Visible para estudiantes"
        ayudaSi="La ven solo quienes están en esa sección."
        ayudaNo="Queda como recordatorio tuyo."
      />
    </div>
  )
}
