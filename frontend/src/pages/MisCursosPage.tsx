import { Header } from "@/components/layout/Header"
import { MatriculaErrores } from "@/components/mis-cursos/CursoOfertaGrid"
import { DesktopLayout } from "@/components/mis-cursos/layouts/DesktopLayout"
import { MobileLayout } from "@/components/mis-cursos/layouts/MobileLayout"
import { useMisCursos } from "@/hooks/useMisCursos"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"

/**
 * Mis Cursos — componente CONTENEDOR.
 *
 * No calcula nada: obtiene el view model (useMisCursos) y elige el layout
 * según el ancho. Toda la lógica (período, oferta, borrador, filtros,
 * matrícula) vive en hooks; toda la presentación, en los layouts.
 *
 * "Confirmar matrícula" ya no va en el header: en escritorio vive al final
 * del panel del horario y en el celular en una barra al pie (el último
 * paso, en la última posición).
 */
export function MisCursosPage() {
  const vm = useMisCursos()
  const isDesktop = useMediaQuery(DESKTOP_QUERY)

  return (
    <>
      <Header
        title="Mis Cursos"
        description={vm.carreraNombre ? `${vm.carreraNombre} · oferta de ${vm.periodo?.nombre ?? "…"}` : undefined}
      />
      <main className="flex-1 p-4 md:p-6">
        <MatriculaErrores vm={vm} />
        {isDesktop ? <DesktopLayout vm={vm} /> : <MobileLayout vm={vm} />}
      </main>
    </>
  )
}
