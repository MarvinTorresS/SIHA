/**
 * Formato de textos que vienen de Banner. Banner guarda muchos nombres de
 * curso TODO EN MAYÚSCULAS ("INGENIERÍA DE SISTEMAS II") y otros en formato
 * normal ("Liderazgo y organización"): mezclados en una misma imagen se
 * ven desordenados y las mayúsculas "gritan" más que el resto.
 */

/** Palabras que en español van en minúscula dentro de un título. */
const PALABRAS_MENORES = new Set([
  "a", "al", "con", "de", "del", "e", "el", "en", "la", "las", "lo", "los",
  "o", "para", "por", "sin", "su", "sus", "u", "un", "una", "y",
])

/** Números romanos de cursos (I a X): se quedan en mayúscula. A propósito
 * no es el patrón romano completo: ese también reconoce palabras reales
 * como "mi" (M+I) o "di" (D+I) y las pondría en mayúscula. */
const ROMANO = /^(i{1,3}|iv|vi{0,3}|ix|x)$/i

/**
 * "INGENIERÍA DE SISTEMAS II" → "Ingeniería de Sistemas II".
 * Solo transforma textos que vienen COMPLETOS en mayúscula; si ya tienen
 * minúsculas, alguien los escribió a mano y se respetan tal cual.
 */
export function formatearTitulo(texto: string): string {
  if (texto !== texto.toLocaleUpperCase("es")) return texto
  return texto
    .toLocaleLowerCase("es")
    .split(/(\s+)/)
    .map((palabra, i) => {
      if (/^\s+$/.test(palabra) || palabra === "") return palabra
      if (ROMANO.test(palabra)) return palabra.toLocaleUpperCase("es")
      // La primera palabra siempre con mayúscula, aunque sea "de".
      if (i > 0 && PALABRAS_MENORES.has(palabra)) return palabra
      return palabra.charAt(0).toLocaleUpperCase("es") + palabra.slice(1)
    })
    .join("")
}

/** "MARVIN TORRES" → "MT". Iniciales para el avatar (máximo 2). */
export function iniciales(nombre: string): string {
  return nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n.charAt(0).toLocaleUpperCase("es"))
    .join("")
}
