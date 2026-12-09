/**
 * Formato de identificación costarricense, del lado del navegador.
 *
 * ESPEJO de api/src/auth/identification.ts: frontend y API no comparten
 * paquete, así que la regla vive en los dos lados. El backend es la fuente
 * de verdad (valida siempre); aquí solo se usa para decidir CUÁNDO vale la
 * pena consultar el nombre. Si cambia una, cambiar la otra.
 */

export type TipoIdentificacion = "cedula" | "dimex"

/** "6-0495-0989" -> "604950989". Si trae letras, solo recorta. */
export function normalizarIdentificacion(raw: string): string {
  const recortada = raw.trim()
  return /^[\d\s-]+$/.test(recortada) ? recortada.replace(/[\s-]/g, "") : recortada
}

export function tipoIdentificacion(id: string): TipoIdentificacion | null {
  if (/^[1-9]\d{8}$/.test(id)) return "cedula"
  if (/^\d{11,12}$/.test(id)) return "dimex"
  return null
}
