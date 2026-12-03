import { useLayoutEffect, useRef } from "react"
import { Moon, Sun } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useAuthStore } from "@/store/authStore"
import { useThemeStore } from "@/store/themeStore"
import { UsuarioActual } from "./UsuarioActual"

interface HeaderProps {
  title: string
  description?: string
  actions?: React.ReactNode
}

/**
 * Header superior. El título/descripción los define cada página
 * (ej. "Dashboard · Ingeniería en Sistemas de Información · I Ciclo 2026"),
 * consistente con el patrón visto en el diseño de Figma.
 *
 * En mobile (sin sidebar visible -- reemplazado por BottomNav) este
 * componente absorbe dos cosas que antes vivían en el sidebar: la marca
 * "SIHA" (arriba, en vez del botón de hamburguesa que abría el drawer
 * -- ya no existe drawer, BottomNav cubre los 4 destinos) y una fila de
 * usuario + logout (abajo). Se arma solo con datos de useAuthStore, así
 * que ninguna página necesita pasar props nuevas.
 */
export function Header({ title, description, actions }: HeaderProps) {
  const hayUsuario = useAuthStore((s) => s.estudiante !== null)
  const theme = useThemeStore((s) => s.theme)
  const toggleTheme = useThemeStore((s) => s.toggleTheme)

  // Publica el alto real del header en --app-header-h para que otros
  // elementos sticky (ej. la semana compacta de Mis Cursos) se peguen
  // JUSTO debajo. No es un número fijo: el header envuelve en 1 o 2 filas
  // según el ancho y las acciones de cada página (ver comentario de abajo).
  const headerRef = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = headerRef.current
    if (!el) return
    const publish = () =>
      document.documentElement.style.setProperty("--app-header-h", `${el.offsetHeight}px`)
    publish()
    const observer = new ResizeObserver(publish)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <header ref={headerRef} className="sticky top-0 z-30 border-b border-border bg-background">
      {/* flex-wrap, no una fila rígida: cuando una página pasa `actions`
          pesado (ej. Malla: selector de carrera + botón de modo edición),
          ese grupo no entra junto al título en una pantalla angosta.
          Antes el título absorbía todo el apriete (min-w-0 + truncate,
          sin piso) y terminaba cortado a "Ma...". Con min-w en el título
          y el grupo de la derecha como una sola unidad shrink-0, el
          navegador banca todo el trabajo: si no entra en una fila, el
          grupo entero salta a la siguiente -- nunca se parte a la mitad
          entre el selector y el botón. En desktop hay espacio de sobra,
          así que nunca llega a envolver -- no hace falta ningún md:
          explícito para "volver" a una fila. */}
      {/* Simetría entre pantallas: el botón de tema SIEMPRE arriba a la
          derecha, tenga o no la página `actions`. Antes tema y acciones
          eran un solo grupo: en el celular, con acciones (ej. selector de
          carrera en la Malla), el grupo entero bajaba a otra fila y el
          botón cambiaba de lugar. Ahora el orden visual se controla con
          `order` (el HTML queda en orden lógico):
            celular:    [UNA] [título ............] [tema]
                        [acciones a todo el ancho          ]
            escritorio: [título ......] [acciones] [tema]           */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 md:px-6">
        {/* Marca, solo mobile -- en desktop el logo ya vive en el sidebar
            fijo, duplicarlo acá sería ruido. */}
        <div className="order-1 flex shrink-0 items-center gap-2 md:hidden">
          <div className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground font-bold text-[10px]">
            UNA
          </div>
        </div>

        <div className="order-2 min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold leading-tight">
            {title}
          </h1>
          {description && (
            <p className="truncate text-sm text-muted-foreground">
              {description}
            </p>
          )}
        </div>

        {actions && (
          <div className="order-4 flex w-full items-center gap-2 md:w-auto md:shrink-0">{actions}</div>
        )}

        <Button
          variant="ghost"
          size="icon"
          className="order-3 shrink-0 md:order-5"
          onClick={toggleTheme}
          aria-label={theme === "light" ? "Activar modo oscuro" : "Activar modo claro"}
        >
          {theme === "light" ? (
            <Moon className="size-5" />
          ) : (
            <Sun className="size-5" />
          )}
        </Button>
      </div>

      {/* Usuario, solo mobile -- en desktop esto vive en el sidebar fijo
          (SidebarContent), no hay que duplicarlo. */}
      {hayUsuario && (
        <div className="border-t border-border px-4 py-1.5 md:hidden">
          <UsuarioActual variant="compact" />
        </div>
      )}
    </header>
  )
}
