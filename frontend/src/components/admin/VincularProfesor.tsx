import { useState } from "react"
import { Link2, Loader2, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useAccionesUsuario, useProfesoresCatalogo } from "@/hooks/useAdminUsuarios"
import { formatearTitulo } from "@/lib/texto"
import type { UsuarioAdmin } from "@/types/admin"

/**
 * Vínculo cuenta ↔ profesor de Banner. Es lo que permitirá mostrarle a un
 * profesor SUS secciones: el rol dice qué puede ver, el vínculo dice
 * cuáles son las suyas (seccion.id_profesor).
 *
 * Solo se muestra cuando la cuenta YA tiene rol profesor (el backend lo
 * exige igual: 409 si no). La búsqueda arranca con el nombre de la cuenta,
 * que casi siempre coincide con el de Banner: en el caso común basta un clic.
 */
export function VincularProfesor({ usuario }: { usuario: UsuarioAdmin }) {
  const [buscar, setBuscar] = useState(usuario.nombre)
  const buscarDebounced = useDebouncedValue(buscar, 350)
  const { data: profesores, isFetching } = useProfesoresCatalogo(buscarDebounced, true)
  const { vincular, desvincular } = useAccionesUsuario()
  const ocupado = vincular.isPending || desvincular.isPending

  return (
    <section aria-labelledby="titulo-vinculo" className="flex flex-col gap-3">
      <div>
        <h3 id="titulo-vinculo" className="text-sm font-semibold">Profesor en Banner</h3>
        <p className="text-xs text-muted-foreground">Define qué secciones ve como suyas.</p>
      </div>

      {usuario.profesor ? (
        <div className="flex items-center gap-3 rounded-md border border-border p-3">
          <Link2 className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <p className="min-w-0 flex-1 truncate text-sm">{formatearTitulo(usuario.profesor.nombre)}</p>
          <Button
            variant="ghost"
            size="sm"
            disabled={ocupado}
            onClick={() => desvincular.mutate(usuario.idUsuario)}
          >
            Quitar
          </Button>
        </div>
      ) : (
        <p className="rounded-md bg-warning-bg px-3 py-2 text-xs text-warning">
          Sin vincular: todavía no puede ver sus secciones.
        </p>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          value={buscar}
          onChange={(e) => setBuscar(e.target.value)}
          placeholder="Buscar por nombre o correo"
          aria-label="Buscar profesor en Banner"
          className="pl-9"
        />
        {isFetching && (
          <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden />
        )}
      </div>

      <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto">
        {profesores?.length === 0 && (
          <li className="px-1 py-2 text-xs text-muted-foreground">Ningún profesor coincide con «{buscarDebounced}».</li>
        )}
        {profesores?.map((p) => {
          const esElActual = p.idProfesor === usuario.profesor?.idProfesor
          // Ya pertenece a OTRA cuenta: el backend respondería 409, mejor
          // decirlo antes del clic y nombrar a quién.
          const deOtraCuenta = p.usuario !== null && p.usuario.idUsuario !== usuario.idUsuario
          return (
            <li key={p.idProfesor} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted/50">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{formatearTitulo(p.nombre)}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {deOtraCuenta ? `Vinculado a ${formatearTitulo(p.usuario!.nombre)}` : (p.correo ?? "Sin correo en Banner")}
                </p>
              </div>
              {esElActual ? (
                <span className="text-xs text-muted-foreground">Actual</span>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={ocupado || deOtraCuenta}
                  onClick={() => vincular.mutate({ idUsuario: usuario.idUsuario, idProfesor: p.idProfesor })}
                >
                  Vincular
                </Button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
