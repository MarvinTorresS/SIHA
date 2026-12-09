import { useId } from "react"
import { Switch } from "@/components/ui/switch"

/**
 * Controles compartidos por los dos formularios de la planificación
 * (bloque y evaluación). Ley de similitud: el mismo tipo de dato se elige
 * con el mismo control en los dos formularios, así lo aprendido en uno
 * sirve en el otro.
 */

interface OpcionChip<T extends string> {
  id: T
  label: string
  /** Texto para lectores de pantalla si el label es corto ("Lun"). */
  aria?: string
  /** Marca de "recomendado" (ej. días con clase de esa sección). */
  destacado?: boolean
}

/** Grupo de chips de selección única (reconocer en vez de recordar: todas las opciones a la vista). */
export function ChipGroup<T extends string>({
  legend,
  opciones,
  value,
  onChange,
  columnas,
  ayuda,
}: {
  legend: string
  opciones: OpcionChip<T>[]
  value: T
  onChange: (v: T) => void
  /** Si se pasa, cuadrícula de N columnas (días); si no, fila que envuelve. */
  columnas?: number
  ayuda?: string
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{legend}</legend>
      <div
        className={columnas ? "grid gap-1.5" : "flex flex-wrap gap-1.5"}
        style={columnas ? { gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))` } : undefined}
      >
        {opciones.map((o) => {
          const activo = o.id === value
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={activo}
              aria-label={o.aria}
              onClick={() => onChange(o.id)}
              className={`relative h-9 cursor-pointer rounded-full border text-sm whitespace-nowrap transition-colors ${columnas ? "px-1" : "px-3"} focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring max-md:h-10 ${
                activo
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-background text-foreground/80 hover:bg-muted"
              }`}
            >
              {o.label}
              {o.destacado && (
                <span
                  aria-hidden
                  className={`absolute top-1 right-1.5 size-1.5 rounded-full ${activo ? "bg-background" : "bg-foreground/60"}`}
                />
              )}
            </button>
          )
        })}
      </div>
      {ayuda && <p className="text-xs text-muted-foreground">{ayuda}</p>}
    </fieldset>
  )
}

/** "Visible para tus estudiantes" — interruptor con su explicación al lado (proximidad). */
export function VisibleSwitch({
  checked,
  onChange,
  titulo,
  ayudaSi,
  ayudaNo,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  titulo: string
  ayudaSi: string
  ayudaNo: string
}) {
  const id = useId()
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
      <label htmlFor={id} className="flex-1 cursor-pointer">
        <span className="block text-sm font-medium">{titulo}</span>
        <span className="block text-xs text-muted-foreground">{checked ? ayudaSi : ayudaNo}</span>
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}
