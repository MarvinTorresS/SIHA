/**
 * Visibilidad de una sección de Banner por carrera.
 *
 * El ETL guarda en seccion.metadata a qué carreras de SIHA admite Banner
 * cada sección (getRestrictions). Desde el fix del 3/dic/2026 una sección
 * puede ser de VARIAS carreras (ej. LIX410 sec. 91 admite Administración,
 * Ciencia de Datos y Topografía) y viene en `banner_programs`. Antes solo
 * se guardaba la primera carrera en `banner_program`, y las demás nunca
 * veían la sección.
 */

interface SectionProgramMetadata {
  banner_programs?: unknown;
  banner_program?: unknown;
}

/**
 * true si un estudiante de la carrera `careerSigla` puede ver la sección.
 *
 * - Con `banner_programs` (formato nuevo): la carrera debe estar en la
 *   lista. Una sección sin restricción de programa en Banner trae TODAS
 *   las carreras en la lista (lo resuelve el ETL), así que una lista vacía
 *   significa "ninguna carrera de SIHA": no se muestra.
 * - Sin `banner_programs` (filas escritas antes del fix, hasta que el ETL
 *   las reescriba): se mantiene la regla anterior -- sin carrera = visible
 *   para todas; con carrera = solo para esa.
 */
export function isSectionVisibleToCareer(metadata: unknown, careerSigla: string): boolean {
  const data = (metadata ?? {}) as SectionProgramMetadata;

  if (Array.isArray(data.banner_programs)) {
    return data.banner_programs.includes(careerSigla);
  }
  return !data.banner_program || data.banner_program === careerSigla;
}
