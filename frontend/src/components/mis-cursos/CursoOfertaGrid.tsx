import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { CursoOfertaCard } from "@/components/mis-cursos/CursoOfertaCard"
import { ApiError } from "@/services/api"
import type { MisCursosViewModel } from "@/hooks/useMisCursos"
import type { CursoOferta } from "@/types/oferta"

/** Grilla de tarjetas. `className` decide las columnas: cada layout
 * define las suyas (1-2 en móvil, 2 en opción A, 3-4 en opción B). */
export function CursoOfertaGrid({
  cursos,
  vm,
  className = "grid grid-cols-1 gap-3 sm:grid-cols-2",
}: {
  cursos: CursoOferta[]
  vm: MisCursosViewModel
  className?: string
}) {
  return (
    <div className={className}>
      {cursos.map((curso) => (
        <CursoOfertaCard key={curso.codigo} curso={curso} context={vm.cardContext} />
      ))}
    </div>
  )
}

/**
 * Estados "no hay lista que mostrar": cargando, error, ciclo sin oferta, o
 * filtros que no dejan nada. Devuelve null cuando sí hay cursos: así cada
 * layout escribe `<OfertaEstado vm={vm} /> {hayCursos && <Grid/>}` sin
 * repetir estos cuatro casos.
 */
export function OfertaEstado({ vm, skeletonClassName }: { vm: MisCursosViewModel; skeletonClassName?: string }) {
  const { data, isLoading, error } = vm.oferta

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>
          {import.meta.env.DEV
            ? error instanceof ApiError
              ? `${error.status}: ${error.message}`
              : "No se pudo conectar con la API. ¿Está corriendo en localhost:3000?"
            : "No pudimos cargar la oferta de cursos. Intenta de nuevo más tarde."}
        </AlertDescription>
      </Alert>
    )
  }

  if (isLoading) {
    return (
      <div className={skeletonClassName ?? "grid grid-cols-1 gap-3 sm:grid-cols-2"}>
        {[...Array(6)].map((_, i) => (
          <Card key={i}>
            <CardContent className="p-3">
              <Skeleton className="h-28 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  // Dos vacíos distintos: el ciclo no tiene oferta para la carrera vs.
  // los filtros no dejan nada.
  if (data && data.length === 0) {
    return (
      <div className="space-y-1 py-8 text-center">
        <p className="text-sm font-medium">
          Todavía no hay oferta de {vm.carreraNombre} en {vm.periodo?.nombre}
        </p>
        <p className="text-sm text-muted-foreground">
          Banner no publicó secciones de tu carrera para este ciclo. Probá con otro ciclo o volvé más adelante.
        </p>
      </div>
    )
  }

  if (data && vm.filtros.cursosFiltrados.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Ningún curso coincide con la búsqueda o los filtros.
      </p>
    )
  }

  return null
}

/** Alertas de error de las mutaciones (confirmar / quitar). */
export function MatriculaErrores({ vm }: { vm: MisCursosViewModel }) {
  const { errorConfirmar, errorQuitar } = vm.matricula
  return (
    <>
      {errorConfirmar != null && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>
            {errorConfirmar instanceof ApiError
              ? errorConfirmar.message
              : "No se pudo confirmar la matrícula. Intenta de nuevo."}
          </AlertDescription>
        </Alert>
      )}
      {errorQuitar != null && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>
            {errorQuitar instanceof ApiError ? errorQuitar.message : "No se pudo quitar el curso. Intenta de nuevo."}
          </AlertDescription>
        </Alert>
      )}
    </>
  )
}
