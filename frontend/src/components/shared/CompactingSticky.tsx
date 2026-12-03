import { useEffect, useRef } from "react"
import { useIsStuck } from "@/hooks/useIsStuck"

/** Un poco más que SMOOTH (300 ms): margen para que la transición termine. */
const TRANSITION_MS = 400

interface CompactingStickyLayoutProps {
  /** Clases del contenedor raíz (espaciado entre secciones, etc.). */
  className?: string
  /** Lo que va ANTES del sticky y se desplaza normal (ej. selector de ciclo). */
  before?: React.ReactNode
  /** Clases del contenedor sticky (fondo, márgenes negativos, padding…). */
  stickyClassName?: string
  /** El contenido sticky; recibe `compacto` (true = pegado bajo el header). */
  sticky: (compacto: boolean) => React.ReactNode
  /** El resto de la página (el catálogo). */
  children: React.ReactNode
}

/**
 * Layout con un bloque sticky que se encoge al quedar pegado, SIN cambiar
 * el alto total de la página.
 *
 * El problema: el sticky ocupa lugar en el flujo. Si se achica 220px, la
 * página se acorta 220px; con poco contenido, el navegador SUBE el scroll
 * para no quedar más allá del final → el panel "se despega" → crece → al
 * seguir con la rueda se pega otra vez… y tiembla.
 *
 * La solución: un espaciador al FINAL de la página que crece exactamente
 * lo que el sticky se encoge. El catálogo sube suave a ocupar el espacio
 * liberado (sin dejar huecos), pero el alto total no cambia → el scroll
 * nunca se mueve solo → no hay bucle.
 *
 * Detalles que hacen que funcione (medidos cuadro a cuadro en Chromium):
 * 1. La altura de referencia se toma en el INSTANTE en que se decide
 *    compactar (onChange de useIsStuck), antes de que React re-renderice.
 * 2. El espaciador se escribe DIRECTO en el DOM dentro de un
 *    ResizeObserver (corre después del layout y antes de pintar). Con
 *    setState iba 1-2 cuadros atrasado y la página "respiraba".
 * 3. `overflow-anchor: none`: el "scroll anchoring" del navegador movería
 *    el scroll al ver que el contenido de arriba cambia de alto.
 */
export function CompactingStickyLayout({
  className,
  before,
  stickyClassName,
  sticky,
  children,
}: CompactingStickyLayoutProps) {
  const stickyRef = useRef<HTMLDivElement>(null)
  const spacerRef = useRef<HTMLDivElement>(null)
  // Alto del sticky antes de compactar; 0 = no hay nada que compensar.
  const baselineRef = useRef(0)
  const clearTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  const applySpacer = () => {
    const stickyEl = stickyRef.current
    const spacer = spacerRef.current
    if (!stickyEl || !spacer) return
    spacer.style.height = `${Math.max(0, baselineRef.current - stickyEl.offsetHeight)}px`
  }

  const { sentinelRef, stuck } = useIsStuck((nowStuck) => {
    clearTimeout(clearTimerRef.current)
    const stickyEl = stickyRef.current
    if (!stickyEl) return
    if (nowStuck) {
      // max: si se vuelve a pegar a mitad de una expansión, se conserva
      // la referencia original (el alto completo), no el intermedio.
      baselineRef.current = Math.max(baselineRef.current, stickyEl.offsetHeight)
    } else {
      // Al despegarse, el espaciador se vacía solo mientras el panel crece;
      // terminada la transición se suelta la referencia para que cambios
      // reales de contenido (quitar un chip) no dejen espacio de más.
      clearTimerRef.current = setTimeout(() => {
        baselineRef.current = 0
        applySpacer()
      }, TRANSITION_MS)
    }
  })

  useEffect(() => {
    const stickyEl = stickyRef.current
    if (!stickyEl) return
    const observer = new ResizeObserver(applySpacer)
    observer.observe(stickyEl)
    return () => {
      observer.disconnect()
      clearTimeout(clearTimerRef.current)
    }
    // applySpacer solo lee refs: no necesita estar en las dependencias.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className={`[overflow-anchor:none] ${className ?? ""}`}>
      {before}
      {/* mb-0: el padre usa space-y (Tailwind v4 lo aplica con :where, de
          especificidad 0), así el centinela no suma un hueco extra. */}
      <div ref={sentinelRef} aria-hidden className="mb-0" />
      <div ref={stickyRef} className={`sticky ${stickyClassName ?? ""}`} style={{ top: "var(--app-header-h, 0px)" }}>
        {sticky(stuck)}
      </div>
      {children}
      <div ref={spacerRef} aria-hidden />
    </div>
  )
}
