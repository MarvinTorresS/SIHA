import { useState } from "react"
import { ChevronLeft, ChevronRight, Link2Off, Search } from "lucide-react"
import { Header } from "@/components/layout/Header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { TablaUsuarios } from "@/components/admin/TablaUsuarios"
import { DetalleUsuario } from "@/components/admin/DetalleUsuario"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useUsuariosAdmin } from "@/hooks/useAdminUsuarios"
import { cn } from "@/lib/utils"
import { useAuthStore } from "@/store/authStore"
import type { Rol } from "@/types/auth"
import type { UsuarioAdmin } from "@/types/admin"

const FILTROS: readonly (Rol | null)[] = [null, "estudiante", "profesor", "superadmin"]

/** Plural de cada rol para los filtros ("Profesor" + "s" no sirve). */
const PLURAL: Record<Rol, string> = {
  estudiante: "Estudiantes",
  profesor: "Profesores",
  superadmin: "Superadmins",
}

/**
 * Panel de usuarios del superadmin (opción A: tabla + panel lateral).
 *
 * La página solo orquesta: guarda los filtros y qué fila está abierta.
 * Los datos los trae useUsuariosAdmin, la tabla los dibuja y el panel
 * lateral (DetalleUsuario) hace los cambios. Cada pieza tiene una sola
 * razón para cambiar (SRP).
 */
export function UsuariosPage() {
  const idPropio = useAuthStore((s) => s.usuario?.idUsuario)
  const [buscar, setBuscar] = useState("")
  const [rol, setRol] = useState<Rol | null>(null)
  const [pagina, setPagina] = useState(1)
  const [seleccionado, setSeleccionado] = useState<UsuarioAdmin | null>(null)

  // Se consulta recién cuando la persona deja de escribir (no por tecla).
  const buscarDebounced = useDebouncedValue(buscar, 300)
  const { data, isLoading, isFetching, error } = useUsuariosAdmin({ buscar: buscarDebounced, rol, pagina })

  // El panel muestra la versión MÁS RECIENTE de la fila: después de un
  // cambio la tabla se refresca y el panel la toma de ahí. Si la persona
  // ya no está en la página visible (cambió el filtro), queda la copia
  // que se abrió.
  const abierto = seleccionado
    ? (data?.usuarios.find((u) => u.idUsuario === seleccionado.idUsuario) ?? seleccionado)
    : null

  const resumen = data?.resumen
  const totalPaginas = data ? Math.max(1, Math.ceil(data.total / data.tamanoPagina)) : 1
  const desde = data && data.total > 0 ? (data.pagina - 1) * data.tamanoPagina + 1 : 0
  const hasta = data ? Math.min(data.pagina * data.tamanoPagina, data.total) : 0

  // Cambiar la búsqueda o el filtro vuelve a la página 1: la página 3 de
  // "todos" no tiene sentido en "profesores".
  function cambiarBusqueda(valor: string) {
    setBuscar(valor)
    setPagina(1)
  }
  function cambiarRol(valor: Rol | null) {
    setRol(valor)
    setPagina(1)
  }

  function conteo(filtro: Rol | null): number | undefined {
    if (!resumen) return undefined
    if (filtro) return resumen.porRol[filtro]
    return Object.values(resumen.porRol).reduce((a, b) => a + b, 0)
  }

  return (
    <>
      <Header title="Usuarios" description="Roles y accesos" />
      <main className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        {resumen && resumen.profesoresSinVincular > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning">
            <Link2Off className="size-4 shrink-0" aria-hidden />
            <p className="flex-1">
              {resumen.profesoresSinVincular === 1
                ? "1 profesor no está vinculado a Banner y todavía no ve sus secciones."
                : `${resumen.profesoresSinVincular} profesores no están vinculados a Banner y todavía no ven sus secciones.`}
            </p>
            {rol !== "profesor" && (
              <button type="button" onClick={() => cambiarRol("profesor")} className="font-medium underline underline-offset-2">
                Ver profesores
              </button>
            )}
          </div>
        )}

        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative md:w-80">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              value={buscar}
              onChange={(e) => cambiarBusqueda(e.target.value)}
              placeholder="Nombre, correo o identificación"
              aria-label="Buscar usuarios"
              className="pl-9"
            />
          </div>

          {/* Filtros como botones de alternancia (aria-pressed): uno activo a la vez. */}
          <div role="group" aria-label="Filtrar por rol" className="flex flex-wrap gap-1.5">
            {FILTROS.map((f) => {
              const activo = rol === f
              const n = conteo(f)
              return (
                <button
                  key={f ?? "todos"}
                  type="button"
                  aria-pressed={activo}
                  onClick={() => cambiarRol(f)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    activo
                      ? "border-foreground bg-foreground text-background"
                      : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {f ? PLURAL[f] : "Todos"}
                  {n !== undefined && <span className="tabular-nums opacity-70">{n}</span>}
                </button>
              )
            })}
          </div>
        </div>

        {error ? (
          <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
            No se pudo cargar la lista de usuarios. Revisá que la API esté corriendo y recargá.
          </p>
        ) : isLoading ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : data && data.usuarios.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {buscarDebounced ? `Nadie coincide con «${buscarDebounced}».` : "No hay cuentas con este rol."}
          </p>
        ) : data ? (
          // Atenuado mientras llega otra página: se nota que algo cambia
          // sin borrar lo que ya se veía.
          <div className={cn("transition-opacity", isFetching && "opacity-60")}>
            <TablaUsuarios
              usuarios={data.usuarios}
              idSeleccionado={abierto?.idUsuario ?? null}
              idPropio={idPropio}
              onSeleccionar={setSeleccionado}
            />
          </div>
        ) : null}

        {data && data.total > 0 && (
          <nav aria-label="Paginación" className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
            <p className="tabular-nums">
              {desde}–{hasta} de {data.total}
            </p>
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="sm"
                disabled={pagina <= 1}
                onClick={() => setPagina((p) => p - 1)}
                aria-label="Página anterior"
              >
                <ChevronLeft aria-hidden />
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={pagina >= totalPaginas}
                onClick={() => setPagina((p) => p + 1)}
                aria-label="Página siguiente"
              >
                <ChevronRight aria-hidden />
              </Button>
            </div>
          </nav>
        )}
      </main>

      <DetalleUsuario
        usuario={abierto}
        idPropio={idPropio}
        onOpenChange={(open) => !open && setSeleccionado(null)}
      />
    </>
  )
}
