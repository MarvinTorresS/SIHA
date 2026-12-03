import { Progress } from "@/components/ui/progress"

export interface MetricaAvance {
  valor: number | string
  etiqueta: string
}

/**
 * "Cuánto llevo": porcentaje grande + barra verde + métricas agrupadas.
 * Lo comparten la Malla (AvancePanel) y el Dashboard, así el avance se ve
 * idéntico en las dos pantallas (similitud / conexión uniforme): el mismo
 * verde de "Aprobado", la misma tipografía, el mismo orden.
 *
 * Solo pinta; cada pantalla elige qué métricas mostrar.
 */
export function AvanceResumen({ porcentaje, metricas }: { porcentaje: number; metricas: MetricaAvance[] }) {
  return (
    <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
      <div className="min-w-48 flex-1 space-y-2">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-extrabold tracking-tight tabular-nums md:text-4xl">{porcentaje}%</span>
          <span className="text-sm text-muted-foreground">de la carrera completado</span>
        </div>
        {/* Pista gris (no el rojo UNA del componente base: el rojo es solo
            para marca/navegación y aquí se leería como error) + avance verde,
            el mismo verde de "Aprobado" (conexión uniforme). */}
        <Progress value={porcentaje} className="h-2.5 bg-muted [&>div]:bg-success" />
      </div>

      {/* Métricas agrupadas: se leen como un solo bloque (proximidad).
          Celular: grilla de columnas iguales a todo el ancho, y cada columna
          puede partir su etiqueta en dos líneas — así nunca se sale de la
          tarjeta, aunque la letra del sistema esté agrandada. Desde sm:
          en fila, al lado de la barra, como antes. */}
      <dl
        className="grid w-full divide-x divide-border text-sm sm:flex sm:w-auto sm:items-center"
        style={{ gridTemplateColumns: `repeat(${metricas.length}, minmax(0, 1fr))` }}
      >
        {metricas.map((m) => (
          // flex-col-reverse: en el HTML va <dt> antes que <dd> (lo correcto
          // para lectores de pantalla); visualmente el número queda arriba.
          // justify-end (en columna invertida = arriba): si una etiqueta
          // ocupa 2 líneas y otra 1, los números siguen alineados.
          <div key={m.etiqueta} className="flex min-w-0 flex-col-reverse justify-end px-3 first:pl-0 last:pr-0 sm:px-4">
            <dt className="text-xs break-words text-muted-foreground">{m.etiqueta}</dt>
            <dd className="font-semibold tabular-nums">{m.valor}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
