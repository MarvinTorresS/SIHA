import { SMOOTH } from "@/lib/motion"

/**
 * Muestra/oculta contenido animando su ALTO de forma fluida.
 *
 * Por qué no `{open && <X/>}`: desmontar es instantáneo (un salto). Y
 * animar `height` a `auto` no funciona en CSS. El truco: un grid de una
 * fila que pasa de `1fr` a `0fr`; esa fila sí se puede interpolar, y el
 * contenido (min-h-0 + overflow-hidden) se recorta mientras se encoge.
 */
export function SmoothCollapse({
  open,
  children,
  className = "",
}: {
  open: boolean
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      // inert: mientras está oculto, sus botones no reciben foco ni clics.
      inert={!open}
      className={`grid transition-[grid-template-rows,opacity] ${SMOOTH} ${
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      } ${className}`}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  )
}
