import { ChevronRight, Link2Off } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatearTitulo } from "@/lib/texto"
import { RolBadge } from "./RolBadge"
import type { UsuarioAdmin } from "@/types/admin"

interface TablaUsuariosProps {
  usuarios: UsuarioAdmin[]
  /** Fila abierta en el panel lateral (se resalta). */
  idSeleccionado: number | null
  /** Quién está usando el panel: su fila dice "vos". */
  idPropio: number | undefined
  onSeleccionar: (usuario: UsuarioAdmin) => void
}

/**
 * Lo que identifica a cada cuenta según su rol, en una sola columna:
 * la carrera para un estudiante, el profesor de Banner para un profesor.
 * Un profesor sin vincular se marca: todavía no puede ver sus secciones.
 */
function Detalle({ usuario }: { usuario: UsuarioAdmin }) {
  if (usuario.rol === "profesor") {
    return usuario.profesor ? (
      <span className="truncate">{formatearTitulo(usuario.profesor.nombre)}</span>
    ) : (
      <span className="inline-flex items-center gap-1 text-warning">
        <Link2Off className="size-3.5" aria-hidden />
        Sin vincular
      </span>
    )
  }
  if (usuario.carrera) return <span className="truncate">{usuario.carrera.nombre}</span>
  return <span className="text-muted-foreground">—</span>
}

/**
 * Tabla de usuarios. Un solo listado con dos presentaciones: tabla en
 * escritorio (comparar filas de un vistazo) y tarjetas apiladas en el
 * celular, donde 5 columnas no entran.
 *
 * Toda la fila abre el detalle, pero el elemento interactivo real es un
 * <button> en el nombre (teclado y lector de pantalla). Su ::after cubre
 * la fila entera, así el clic funciona en cualquier parte sin poner un
 * onClick en el <tr> (que no es enfocable).
 */
export function TablaUsuarios({ usuarios, idSeleccionado, idPropio, onSeleccionar }: TablaUsuariosProps) {
  return (
    <>
      {/* Escritorio */}
      <div className="hidden overflow-hidden rounded-lg border border-border md:block">
        <table className="w-full table-fixed text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="w-[34%] px-4 py-2.5 font-medium">Persona</th>
              <th scope="col" className="w-[16%] px-4 py-2.5 font-medium">Identificación</th>
              <th scope="col" className="w-[14%] px-4 py-2.5 font-medium">Rol</th>
              <th scope="col" className="px-4 py-2.5 font-medium">Carrera o vínculo</th>
              <th scope="col" className="w-10"><span className="sr-only">Abrir</span></th>
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => (
              <tr
                key={u.idUsuario}
                className={cn(
                  "relative border-t border-border transition-colors hover:bg-muted/40",
                  u.idUsuario === idSeleccionado && "bg-muted/60 hover:bg-muted/60"
                )}
              >
                <td className="px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => onSeleccionar(u)}
                    className="block max-w-full truncate text-left font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                  >
                    {formatearTitulo(u.nombre)}
                    {u.idUsuario === idPropio && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(vos)</span>}
                  </button>
                  <p className="truncate text-xs text-muted-foreground">{u.correo}</p>
                </td>
                <td className="px-4 py-2.5 font-mono text-xs">{u.identificacion}</td>
                <td className="px-4 py-2.5"><RolBadge rol={u.rol} /></td>
                <td className="truncate px-4 py-2.5"><Detalle usuario={u} /></td>
                <td className="pr-3 text-muted-foreground"><ChevronRight className="size-4" aria-hidden /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Celular */}
      <ul className="flex flex-col gap-2 md:hidden">
        {usuarios.map((u) => (
          <li key={u.idUsuario}>
            <button
              type="button"
              onClick={() => onSeleccionar(u)}
              className={cn(
                "flex w-full items-center gap-3 rounded-lg border border-border p-3 text-left transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                u.idUsuario === idSeleccionado && "bg-muted/60"
              )}
            >
              {/* Solo <span> adentro: un <button> admite contenido de frase, no <div>/<p>. */}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium">
                    {formatearTitulo(u.nombre)}
                    {u.idUsuario === idPropio && <span className="ml-1 text-xs font-normal text-muted-foreground">(vos)</span>}
                  </span>
                  <RolBadge rol={u.rol} />
                </span>
                <span className="truncate font-mono text-xs text-muted-foreground">{u.identificacion}</span>
                <span className="truncate text-xs"><Detalle usuario={u} /></span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
