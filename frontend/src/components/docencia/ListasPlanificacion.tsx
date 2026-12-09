import { useState } from "react"
import { ChevronDown, ClipboardCheck, Copy, EyeOff, Loader2, MapPin, Plus, Video } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  cuandoEvaluacion,
  dondeBloque,
  etiquetaBloque,
  etiquetaEvaluacion,
  grupoDeBloque,
  type MomentoCiclo,
  separarEvaluaciones,
} from "@/lib/docencia"
import { formatearTitulo } from "@/lib/texto"
import type { AgendaDocencia, BloquePersonal, CalendarioCiclo, Evaluacion } from "@/types/docencia"
import type { Seccion } from "@/types/seccion"

/**
 * Listas de detalle bajo la semana (una por pestaña). Ley de similitud:
 * las dos usan la MISMA fila — "cuándo · qué · dónde/curso · privado" —
 * y la fila entera es el botón de editar (un blanco grande, sin botones
 * "Editar" repetidos que compiten con el contenido).
 */

function Fila({
  onClick,
  cuando,
  chip,
  titulo,
  detalle,
  privado,
  disabled,
}: {
  onClick?: () => void
  cuando: string
  chip: string
  titulo: string
  detalle: React.ReactNode
  privado: boolean
  disabled?: boolean
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled || !onClick}
        className="grid w-full cursor-pointer grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-0.5 rounded-lg border border-border bg-card px-3 py-2.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default disabled:hover:bg-card sm:grid-cols-[11.5rem_auto_1fr_auto]"
      >
        <span className="col-span-3 text-xs font-medium whitespace-nowrap tabular-nums text-muted-foreground sm:col-span-1 sm:text-sm sm:text-foreground">
          {cuando}
        </span>
        <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium">{chip}</span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{titulo}</span>
          <span className="block truncate text-xs text-muted-foreground">{detalle}</span>
        </span>
        {privado ? (
          <span className="flex items-center gap-1 text-xs text-muted-foreground" title="Solo vos lo ves">
            <EyeOff className="size-3.5" />
            <span className="max-sm:sr-only">Privado</span>
          </span>
        ) : (
          <span />
        )}
      </button>
    </li>
  )
}

function Vacio({ icono, titulo, texto, children }: { icono: React.ReactNode; titulo: string; texto: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-8 text-center">
      {icono}
      <div className="space-y-1">
        <p className="text-sm font-semibold">{titulo}</p>
        <p className="text-sm text-muted-foreground">{texto}</p>
      </div>
      {children && <div className="flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  )
}

// ---------------------------------------------------------------------------

export function ListaEvaluaciones({
  evaluaciones,
  secciones,
  calendario,
  hoy,
  soloLectura,
  onEditar,
  onAgregar,
}: {
  evaluaciones: Evaluacion[]
  secciones: Seccion[]
  calendario: CalendarioCiclo
  hoy: { semana: number | null; momento: MomentoCiclo }
  soloLectura: boolean
  onEditar: (e: Evaluacion) => void
  onAgregar: () => void
}) {
  // Divulgación progresiva: lo que viene arriba; lo que ya pasó, plegado.
  const [verPasadas, setVerPasadas] = useState(false)
  const { proximas, pasadas } = separarEvaluaciones(evaluaciones, hoy)
  const fila = (e: Evaluacion) => {
    const s = secciones.find((x) => x.nrc === e.nrc)
    const curso = s ? formatearTitulo(s.titulo) : `NRC ${e.nrc}`
    const grupo = s ? `Grupo ${s.seccion}` : ""
    // Sin título, el chip ya dice el tipo: el título pasa a ser el curso
    // (no repetir "Parcial / Parcial").
    return (
      <Fila
        key={e.id}
        onClick={soloLectura ? undefined : () => onEditar(e)}
        cuando={cuandoEvaluacion(calendario, e)}
        chip={etiquetaEvaluacion(e.tipo)}
        titulo={e.titulo || curso}
        detalle={e.titulo ? [curso, grupo].filter(Boolean).join(" · ") : grupo}
        privado={!e.visible}
      />
    )
  }

  if (evaluaciones.length === 0) {
    return (
      <Vacio
        icono={<ClipboardCheck className="size-8 text-muted-foreground" />}
        titulo="Todavía no hay evaluaciones"
        texto="Marcá quices, parciales y entregas: tus estudiantes los ven en su horario y vos no los perdés de vista."
      >
        {!soloLectura && (
          <Button onClick={onAgregar}>
            <Plus />
            Agregar evaluación
          </Button>
        )}
      </Vacio>
    )
  }

  return (
    <div className="space-y-3">
      {proximas.length > 0 ? (
        <ul className="space-y-1.5" aria-label="Próximas evaluaciones">
          {proximas.map(fila)}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No quedan evaluaciones por delante en este ciclo.</p>
      )}
      {pasadas.length > 0 && (
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setVerPasadas((v) => !v)}
            aria-expanded={verPasadas}
            className="flex cursor-pointer items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ChevronDown className={`size-4 transition-transform ${verPasadas ? "rotate-180" : ""}`} />
            {verPasadas ? "Ocultar" : "Ver"}{" "}
            {pasadas.length === 1 ? "la que ya pasó" : `las ${pasadas.length} que ya pasaron`}
          </button>
          {verPasadas && (
            <ul className="space-y-1.5 opacity-75" aria-label="Evaluaciones pasadas">
              {pasadas.map(fila)}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------

export function ListaBloques({
  bloques,
  secciones,
  cicloAnterior,
  soloLectura,
  copiando,
  onEditar,
  onAgregar,
  onCopiar,
}: {
  bloques: BloquePersonal[]
  secciones: Seccion[]
  cicloAnterior: AgendaDocencia["cicloAnterior"]
  soloLectura: boolean
  copiando: boolean
  onEditar: (b: BloquePersonal) => void
  onAgregar: () => void
  onCopiar: () => void
}) {
  if (bloques.length === 0) {
    // Pico y final + efecto por defecto: si el ciclo pasado ya tenía sus
    // horas de consulta, traerlas es UN clic (no volver a escribirlas).
    return (
      <Vacio
        icono={<MapPin className="size-8 text-muted-foreground" />}
        titulo="Sin horario propio este ciclo"
        texto={
          cicloAnterior && !soloLectura
            ? cicloAnterior.bloques === 1
              ? `En ${cicloAnterior.nombre} tenías 1 bloque. Podés traerlo tal cual y ajustar lo que cambie.`
              : `En ${cicloAnterior.nombre} tenías ${cicloAnterior.bloques} bloques. Podés traerlos tal cual y ajustar lo que cambie.`
            : "Agregá tus horas de consulta, reuniones o investigación. Se repiten todas las semanas."
        }
      >
        {!soloLectura && cicloAnterior && (
          <Button onClick={onCopiar} disabled={copiando}>
            {copiando ? <Loader2 className="animate-spin" /> : <Copy />}
            Copiar de {cicloAnterior.nombre}
          </Button>
        )}
        {!soloLectura && (
          <Button variant={cicloAnterior ? "outline" : "default"} onClick={onAgregar}>
            <Plus />
            Agregar horario
          </Button>
        )}
      </Vacio>
    )
  }

  return (
    <ul className="space-y-1.5" aria-label="Tu horario propio">
      {bloques.map((b) => (
        <Fila
          key={b.id}
          onClick={soloLectura ? undefined : () => onEditar(b)}
          cuando={`${b.dia} ${b.horaInicio}–${b.horaFin}`}
          chip={etiquetaBloque(b.tipo)}
          titulo={dondeBloque(b)}
          detalle={
            // Para quién es: el dato que distingue dos consultas iguales de grupos distintos.
            <span className="inline-flex items-center gap-1">
              {b.modalidad === "virtual" && <Video className="size-3" />}
              {b.visible ? grupoDeBloque(b.nrc, secciones) : "Solo vos"}
              {b.nota && ` · ${b.nota}`}
            </span>
          }
          privado={!b.visible}
        />
      ))}
    </ul>
  )
}
