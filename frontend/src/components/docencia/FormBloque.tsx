import { useId, useState } from "react"
import { AlertTriangle, Plus } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ChipGroup, VisibleSwitch } from "@/components/docencia/controles"
import { DIAS, DIA_CORTO, HORAS_SELECT, TIPOS_BLOQUE } from "@/lib/docencia"
import { toMinutes } from "@/lib/schedule/conflicts"
import { formatearTitulo } from "@/lib/texto"
import type { BloqueInput, DiaSemana, Modalidad, TipoBloque } from "@/types/docencia"
import type { Seccion } from "@/types/seccion"

interface FormBloqueProps {
  value: BloqueInput
  onChange: (v: BloqueInput) => void
  /** Con qué choca (clases u otros bloques): se avisa, no se bloquea. */
  choques: string[]
  /** Sus secciones del ciclo: para elegir de qué grupo es el bloque. */
  secciones: Seccion[]
}

/**
 * Formulario de un bloque propio. Orden por posición serial: lo que más
 * se decide (qué y cuándo) arriba; lo opcional (nota) al final y plegado.
 *
 * - Carga cognitiva: 4 decisiones visibles (tipo, día, horas, dónde); la
 *   nota aparece solo si se pide (divulgación progresiva).
 * - Efecto por defecto: llega con día/hora del espacio tocado, 1 h,
 *   presencial y la visibilidad que corresponde al tipo.
 * - Ley de Tesler: "se repite todas las semanas" lo resuelve SIHA; el
 *   profesor no elige fechas ni repeticiones.
 */
export function FormBloque({ value, onChange, choques, secciones }: FormBloqueProps) {
  const set = (cambios: Partial<BloqueInput>) => onChange({ ...value, ...cambios })
  const [verNota, setVerNota] = useState(value.nota !== "")
  const idLugar = useId()
  const idNota = useId()
  const finInvalido = toMinutes(value.horaFin) <= toMinutes(value.horaInicio)

  // Al cambiar el tipo, la visibilidad sigue al tipo (consulta = visible).
  function cambiarTipo(tipo: TipoBloque) {
    set({ tipo, visible: TIPOS_BLOQUE.find((t) => t.id === tipo)?.visible ?? false })
  }

  // Si "desde" pasa a "hasta", se corre "hasta" manteniendo la duración.
  function cambiarInicio(horaInicio: string) {
    const duracion = toMinutes(value.horaFin) - toMinutes(value.horaInicio)
    const fin = Math.min(toMinutes(horaInicio) + Math.max(duracion, 30), 22 * 60)
    const horaFin = HORAS_SELECT.find((h) => toMinutes(h) >= fin) ?? "22:00"
    set({ horaInicio, horaFin })
  }

  return (
    <div className="space-y-5">
      <ChipGroup
        legend="Tipo"
        opciones={TIPOS_BLOQUE.map((t) => ({ id: t.id, label: t.label }))}
        value={value.tipo}
        onChange={cambiarTipo}
      />

      <ChipGroup
        legend="Día"
        columnas={6}
        opciones={DIAS.map((d) => ({ id: d, label: DIA_CORTO[d], aria: d }))}
        value={value.dia}
        onChange={(dia: DiaSemana) => set({ dia })}
        ayuda="Se repite ese día todas las semanas del ciclo."
      />

      <div className="grid grid-cols-2 gap-3">
        <HoraSelect label="Desde" value={value.horaInicio} onChange={cambiarInicio} opciones={HORAS_SELECT.slice(0, -1)} />
        <HoraSelect
          label="Hasta"
          value={value.horaFin}
          onChange={(horaFin) => set({ horaFin })}
          opciones={HORAS_SELECT.filter((h) => toMinutes(h) > toMinutes(value.horaInicio))}
        />
      </div>

      {finInvalido && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          La hora de fin tiene que ser después de la de inicio.
        </p>
      )}
      {choques.length > 0 && (
        <p role="status" className="flex gap-2 rounded-md bg-warning-bg px-3 py-2 text-sm text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            Se cruza con {choques.join(" y ")}. Podés guardarlo igual si es a propósito.
          </span>
        </p>
      )}

      <ChipGroup
        legend="Modalidad"
        opciones={[
          { id: "presencial", label: "Presencial" },
          { id: "virtual", label: "Virtual" },
        ]}
        value={value.modalidad}
        onChange={(modalidad: Modalidad) => set({ modalidad })}
      />

      {value.modalidad === "presencial" ? (
        <div className="space-y-2">
          <Label htmlFor={idLugar}>Lugar</Label>
          <Input
            id={idLugar}
            value={value.lugar}
            maxLength={120}
            onChange={(e) => set({ lugar: e.target.value })}
            placeholder="Ej. Oficina 21, edificio de Informática"
          />
        </div>
      ) : (
        <div className="space-y-2">
          <Label htmlFor={idLugar}>Enlace de la reunión</Label>
          <Input
            id={idLugar}
            type="url"
            inputMode="url"
            value={value.enlace}
            maxLength={500}
            onChange={(e) => set({ enlace: e.target.value })}
            placeholder="https://…"
          />
        </div>
      )}

      <VisibleSwitch
        checked={value.visible}
        onChange={(visible) =>
          // Al volverlo visible sin grupo, se propone el primero (la consulta es de un grupo).
          set({ visible, nrc: visible && value.nrc === null ? (secciones[0]?.nrc ?? null) : value.nrc })
        }
        titulo="Visible para tus estudiantes"
        ayudaSi="Lo ven en Mi Horario los estudiantes del grupo que elijas."
        ayudaNo="Solo vos lo ves."
      />

      {/* Divulgación progresiva: el grupo solo importa si alguien más lo va a ver.
          Mismo control que "Sección" en el formulario de evaluación (similitud). */}
      {value.visible && secciones.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">¿Para qué grupo?</legend>
          <div className="space-y-1.5">
            {[
              ...secciones.map((s) => ({ nrc: s.nrc as string | null, titulo: formatearTitulo(s.titulo), detalle: `Grupo ${s.seccion}` })),
              { nrc: null, titulo: "Todos mis grupos", detalle: `${secciones.length} ${secciones.length === 1 ? "grupo" : "grupos"}` },
            ].map((g) => {
              const activo = g.nrc === value.nrc
              return (
                <button
                  key={g.nrc ?? "todos"}
                  type="button"
                  aria-pressed={activo}
                  onClick={() => set({ nrc: g.nrc })}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                    activo ? "border-foreground bg-foreground text-background" : "border-border hover:bg-muted"
                  }`}
                >
                  <span className="min-w-0 truncate font-medium">{g.titulo}</span>
                  <span className={`shrink-0 text-xs ${activo ? "text-background/80" : "text-muted-foreground"}`}>{g.detalle}</span>
                </button>
              )
            })}
          </div>
        </fieldset>
      )}

      {verNota ? (
        <div className="space-y-2">
          <Label htmlFor={idNota}>
            Nota <span className="font-normal text-muted-foreground">(opcional)</span>
          </Label>
          <Input
            id={idNota}
            autoFocus
            value={value.nota}
            maxLength={200}
            onChange={(e) => set({ nota: e.target.value })}
            placeholder="Ej. Traer los avances del proyecto"
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setVerNota(true)}
          className="flex cursor-pointer items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <Plus className="size-4" />
          Agregar una nota
        </button>
      )}
    </div>
  )
}

function HoraSelect({
  label,
  value,
  onChange,
  opciones,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  opciones: string[]
}) {
  const id = useId()
  // Si el valor actual no está en la lista (ej. 10:15 de un bloque viejo), se agrega para no perderlo.
  const lista = opciones.includes(value) ? opciones : [...opciones, value].sort()
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full tabular-nums">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-64">
          {lista.map((h) => (
            <SelectItem key={h} value={h} className="tabular-nums">
              {h}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
