import { useEffect, useRef, useState } from "react"

/**
 * ¿El elemento `position: sticky` ya quedó pegado bajo el header?
 *
 * CSS no expone ese estado, así que se usa un "centinela": un div vacío
 * colocado JUSTO antes del elemento sticky. Mientras el centinela se ve, el
 * sticky está en su lugar normal; cuando el centinela pasa por debajo del
 * header, el sticky ya está pegado.
 *
 * El centinela queda ARRIBA del sticky a propósito: si el sticky cambia de
 * alto al compactarse, el centinela no se mueve, así que no hay rebote
 * (compacto → crece → deja de estar pegado → compacto…).
 *
 * Histéresis: entra a "pegado" apenas cruza el header, pero solo SALE
 * cuando el centinela volvió a bajar HYSTERESIS_PX. Sin ese margen, un
 * scroll que se queda justo en el borde (o la inercia del touchpad)
 * alterna el estado varias veces por segundo y la animación "tiembla".
 *
 * ⚠ Requisito: el contenedor de la página debe tener
 * `overflow-anchor: none`. El "scroll anchoring" del navegador, al ver que
 * el panel de arriba se encoge, MUEVE el scroll para que la tarjeta que
 * estás mirando no se desplace. Ese ajuste baja el centinela, el panel deja
 * de estar "pegado", crece, el navegador vuelve a ajustar… y queda en un
 * bucle infinito de encoger/crecer. Sin anchoring, el scroll no se toca y
 * el centinela queda quieto.
 */
const HYSTERESIS_PX = 32

/**
 * @param onChange Se llama SINCRÓNICAMENTE en el instante en que cambia el
 * estado, antes de que React vuelva a renderizar. Sirve para leer medidas
 * del DOM "un instante antes" del cambio (ver CompactingSticky).
 */
export function useIsStuck<T extends HTMLElement = HTMLDivElement>(onChange?: (stuck: boolean) => void) {
  const sentinelRef = useRef<T>(null)
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  })
  const [stuck, setStuck] = useState(false)
  // Copia del último valor para leerla dentro del listener sin
  // re-suscribirlo en cada cambio.
  const stuckRef = useRef(false)

  useEffect(() => {
    const el = sentinelRef.current
    if (!el) return
    let frame = 0
    const medir = () => {
      frame = 0
      // Alto real del header (lo publica Header.tsx en --app-header-h).
      const headerH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--app-header-h")) || 0
      const top = el.getBoundingClientRect().top
      const siguiente = stuckRef.current ? top < headerH + HYSTERESIS_PX : top < headerH
      if (siguiente !== stuckRef.current) {
        stuckRef.current = siguiente
        onChangeRef.current?.(siguiente)
        setStuck(siguiente)
      }
    }
    // rAF: como mucho una medición por cuadro, aunque scroll dispare 100.
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(medir)
    }
    medir()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
    }
  }, [])

  return { sentinelRef, stuck }
}
