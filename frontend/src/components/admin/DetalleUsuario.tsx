import { useState } from "react"
import { History, Loader2, LogOut } from "lucide-react"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Skeleton } from "@/components/ui/skeleton"
import { navegacionPara } from "@/components/layout/navigation"
import { useAccionesUsuario, useHistorialRol } from "@/hooks/useAdminUsuarios"
import { ROTULO_ROL } from "@/lib/permisos"
import { formatearTitulo } from "@/lib/texto"
import { RolBadge } from "./RolBadge"
import { VincularProfesor } from "./VincularProfesor"
import type { Rol } from "@/types/auth"
import type { UsuarioAdmin } from "@/types/admin"

const ROLES: readonly Rol[] = ["estudiante", "profesor", "superadmin"]

const OPCION =
  "flex cursor-pointer items-start gap-3 rounded-md border border-border p-3 has-[[data-state=checked]]:border-foreground has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60"

const FECHA = new Intl.DateTimeFormat("es-CR", { dateStyle: "medium", timeStyle: "short" })

/**
 * Qué vería esta persona con cada rol, sacado del MISMO menú que usa la
 * app (navegacionPara). Si mañana se agrega una pantalla, la descripción
 * se actualiza sola: no hay un texto aparte que mantener.
 */
function queVe(rol: Rol, usuario: UsuarioAdmin): string {
  const destinos = navegacionPara(rol, usuario.carrera !== null).map((d) => d.label)
  return destinos.length > 0 ? destinos.join(", ") : "Nada todavía"
}

interface DetalleUsuarioProps {
  /** Cuenta abierta; null = panel cerrado. */
  usuario: UsuarioAdmin | null
  idPropio: number | undefined
  onOpenChange: (open: boolean) => void
}

/**
 * Panel lateral de una cuenta (opción A): rol, vínculo con Banner e
 * historial. Cambiar el rol se hace en DOS pasos (elegir → confirmar)
 * porque tiene un efecto que no se ve en esta pantalla: cierra la sesión
 * de esa persona. El paso de confirmación existe para decirlo antes.
 */
export function DetalleUsuario({ usuario, idPropio, onOpenChange }: DetalleUsuarioProps) {
  return (
    <Sheet open={usuario !== null} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-md">
        {/* key: al abrir otra cuenta se monta de cero (sin restos del rol
            elegido o la búsqueda de la anterior). */}
        {usuario && <Contenido key={usuario.idUsuario} usuario={usuario} esPropio={usuario.idUsuario === idPropio} />}
      </SheetContent>
    </Sheet>
  )
}

function Contenido({ usuario, esPropio }: { usuario: UsuarioAdmin; esPropio: boolean }) {
  const [rolElegido, setRolElegido] = useState<Rol>(usuario.rol)
  const { cambiarRol } = useAccionesUsuario()
  const historial = useHistorialRol(usuario.idUsuario)

  // Ajuste durante el render: cuando el rol GUARDADO cambia (la tabla se
  // refrescó tras confirmar), la elección vuelve a coincidir con él y el
  // bloque de confirmación desaparece solo.
  const [rolPrevio, setRolPrevio] = useState(usuario.rol)
  if (usuario.rol !== rolPrevio) {
    setRolPrevio(usuario.rol)
    setRolElegido(usuario.rol)
  }

  const hayCambio = rolElegido !== usuario.rol
  const pierdeVinculo = hayCambio && usuario.rol === "profesor" && usuario.profesor !== null

  return (
    <>
      <SheetHeader className="border-b border-border">
        <div className="flex items-center gap-2">
          <SheetTitle className="truncate">{formatearTitulo(usuario.nombre)}</SheetTitle>
          <RolBadge rol={usuario.rol} />
        </div>
        <SheetDescription className="flex flex-col">
          <span className="truncate">{usuario.correo}</span>
          <span className="font-mono text-xs">
            {usuario.identificacion}
            {usuario.carrera && ` · ${usuario.carrera.sigla}`}
          </span>
        </SheetDescription>
      </SheetHeader>

      <div className="flex flex-col gap-6 p-4">
        <section aria-labelledby="titulo-rol" className="flex flex-col gap-3">
          <div>
            <h3 id="titulo-rol" className="text-sm font-semibold">Rol</h3>
            <p className="text-xs text-muted-foreground">
              {esPropio
                ? "No podés cambiar tu propio rol: así nunca se queda el sistema sin administración."
                : "Decide qué pantallas ve al entrar."}
            </p>
          </div>

          <RadioGroup
            value={rolElegido}
            onValueChange={(v) => setRolElegido(v as Rol)}
            disabled={esPropio || cambiarRol.isPending}
            aria-labelledby="titulo-rol"
          >
            {ROLES.map((rol) => (
              <label key={rol} className={OPCION}>
                <RadioGroupItem value={rol} className="mt-0.5" />
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm font-medium">
                    {ROTULO_ROL[rol]}
                    {rol === usuario.rol && <span className="ml-1.5 text-xs font-normal text-muted-foreground">actual</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">Ve: {queVe(rol, usuario)}</span>
                </span>
              </label>
            ))}
          </RadioGroup>

          {hayCambio && (
            <div role="status" className="flex flex-col gap-3 rounded-md border border-border bg-muted/40 p-3">
              <p className="flex gap-2 text-sm">
                <LogOut className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span>
                  Pasará de <strong>{ROTULO_ROL[usuario.rol].toLowerCase()}</strong> a{" "}
                  <strong>{ROTULO_ROL[rolElegido].toLowerCase()}</strong>. Se cerrará su sesión en todos sus
                  dispositivos.
                  {pierdeVinculo && " También se quitará su vínculo con Banner."}
                </span>
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" disabled={cambiarRol.isPending} onClick={() => setRolElegido(usuario.rol)}>
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  disabled={cambiarRol.isPending}
                  onClick={() => cambiarRol.mutate({ idUsuario: usuario.idUsuario, rol: rolElegido })}
                >
                  {cambiarRol.isPending && <Loader2 className="animate-spin" aria-hidden />}
                  Confirmar cambio
                </Button>
              </div>
            </div>
          )}
        </section>

        {/* Con el rol GUARDADO, no el elegido: vincular exige que la cuenta ya sea profesor. */}
        {usuario.rol === "profesor" && <VincularProfesor usuario={usuario} />}

        <section aria-labelledby="titulo-historial" className="flex flex-col gap-2">
          <h3 id="titulo-historial" className="flex items-center gap-1.5 text-sm font-semibold">
            <History className="size-4 text-muted-foreground" aria-hidden />
            Historial de rol
          </h3>
          {historial.isLoading ? (
            <Skeleton className="h-10 w-full" />
          ) : historial.data && historial.data.length > 0 ? (
            <ol className="flex flex-col gap-2 border-l border-border pl-3">
              {historial.data.map((c, i) => (
                <li key={`${c.fecha}-${i}`} className="text-xs">
                  <p>
                    {ROTULO_ROL[c.rolAnterior]} → <span className="font-medium">{ROTULO_ROL[c.rolNuevo]}</span>
                  </p>
                  <p className="text-muted-foreground">
                    {FECHA.format(new Date(c.fecha))} · {c.actor ? formatearTitulo(c.actor) : "cuenta eliminada"}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-muted-foreground">Nunca se le cambió el rol.</p>
          )}
        </section>
      </div>
    </>
  )
}
