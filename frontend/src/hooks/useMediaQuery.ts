import { useCallback, useSyncExternalStore } from "react"

/**
 * true mientras el media query se cumpla; se actualiza al redimensionar.
 *
 * Por qué no solo clases `xl:hidden` / `hidden xl:block`: con CSS los dos
 * layouts quedarían MONTADOS a la vez (uno oculto), con todas sus tarjetas
 * suscritas al store y sus efectos corriendo dos veces. Con este hook se
 * monta solo el layout que corresponde al ancho actual.
 *
 * useSyncExternalStore es la API de React para leer una fuente externa
 * (acá, window.matchMedia) sin parpadeos ni estados inconsistentes.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query)
      mql.addEventListener("change", onChange)
      return () => mql.removeEventListener("change", onChange)
    },
    [query]
  )
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  )
}

/** Mismo corte que `xl:` de Tailwind (1280px). */
export const DESKTOP_QUERY = "(min-width: 1280px)"
